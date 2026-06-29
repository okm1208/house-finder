"""실데이터 → 웹 스냅샷 익스포터 (목업 대체).

`aggregate_prices.py` 산출물(prices_by_dong.csv, 수도권 전체 동)을 입력으로,
카카오 로컬 API로 동별 중심좌표·최근접역·인프라 POI를 보강한 뒤
`contract/neighborhoods.schema.json` 과 동일한 모양의 스냅샷을 출력한다.

  data/prices_by_dong.csv  →  web/public/data/neighborhoods.json  (source="molit+kakao")

핵심: 출력 스키마가 gen_mock.py 와 동일하므로 웹 코드는 한 줄도 바뀌지 않는다.
예산 필터는 프론트가 하므로 여기서는 '전체 동'을 내보낸다.

카카오 호출이 동당 6콜(좌표1 + 역1 + 인프라4)이라 수백 동이면 수천 콜 →
`data/_enrich_cache.csv` 에 동별 결과를 캐시해 재실행 시 건너뛴다.

사용:
  python export_snapshot.py                 # 전체 동 보강 + 스냅샷 생성
  python export_snapshot.py --limit 30      # 앞 30개 동만 (빠른 점검)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv

try:
    from tqdm import tqdm
except ImportError:
    def tqdm(x, **kw):
        return x

import region_codes
from transit_score import geocode_dong, nearest_subway_m, CATEGORY_URL, KEYWORD_URL
from aggregate_prices import load_clean

DATA_DIR = Path(__file__).parent / "data"
OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "data" / "neighborhoods.json"
CACHE = DATA_DIR / "_enrich_cache.csv"

# 시군구명 → 법정동코드 (aggregate 단계에서 코드가 빠져 역매핑으로 복구)
NAME_TO_LAWD = {name: code for code, name in region_codes.SUDOGWON.items()}

# 인프라 POI: 카카오 카테고리 그룹코드 (공원은 코드가 없어 키워드 검색)
INFRA_CATEGORIES = {"hospital": "HP8", "mart": "MT1", "cafe": "CE7"}
# 학군 POI: 학교(SC4)·학원(AC5). 학원 밀집이 학군의 강한 신호(대치·목동·중계).
EDU_CATEGORIES = {"school": "SC4", "academy": "AC5"}
INFRA_RADIUS = 1000  # m


def _line_sort_key(line: str):
    """노선 정렬: 숫자호선(1·2·…) 먼저, 그다음 이름노선(신분당선 등)."""
    if line.endswith("호선") and line[:-2].isdigit():
        return (0, int(line[:-2]))
    return (1, line)


def subway_detail(x: float, y: float, headers: dict, session: requests.Session):
    """최근접역(이름·거리) + 1km 내 지나는 호선 목록.

    카카오 SW8 결과의 place_name='강남역 2호선', distance(m) 활용.
    """
    params = {"category_group_code": "SW8", "x": x, "y": y, "radius": 20000,
              "sort": "distance", "size": 15}
    r = session.get(CATEGORY_URL, headers=headers, params=params, timeout=15)
    r.raise_for_status()
    docs = r.json().get("documents", [])
    if not docs:
        return {"nearest_m": "", "nearest_station": "", "lines": []}
    nearest = docs[0]
    nearest_m = int(nearest["distance"])
    nearest_station = nearest["place_name"].rsplit(" ", 1)[0]
    lines, seen = [], set()
    for d in docs:
        if int(d["distance"]) <= 1000:
            parts = d["place_name"].rsplit(" ", 1)
            line = parts[1] if len(parts) == 2 else ""
            if line and line not in seen:
                seen.add(line)
                lines.append(line)
    lines.sort(key=_line_sort_key)
    return {"nearest_m": nearest_m, "nearest_station": nearest_station, "lines": lines}


def category_total(x: float, y: float, code: str, headers: dict, session: requests.Session,
                   radius: int = INFRA_RADIUS) -> int:
    """좌표 반경 내 특정 카테고리 POI 총 개수 (meta.total_count)."""
    params = {"category_group_code": code, "x": x, "y": y, "radius": radius, "size": 1}
    r = session.get(CATEGORY_URL, headers=headers, params=params, timeout=15)
    r.raise_for_status()
    return int(r.json().get("meta", {}).get("total_count", 0))


def keyword_total(x: float, y: float, query: str, headers: dict, session: requests.Session,
                  radius: int = INFRA_RADIUS) -> int:
    """좌표 반경 내 키워드 검색 결과 총 개수 (공원 등 카테고리코드 없는 항목)."""
    params = {"query": query, "x": x, "y": y, "radius": radius, "size": 1}
    r = session.get(KEYWORD_URL, headers=headers, params=params, timeout=15)
    r.raise_for_status()
    return int(r.json().get("meta", {}).get("total_count", 0))


def enrich_one(sigungu: str, umd: str, headers: dict, session: requests.Session,
               sleep: float) -> dict | None:
    """한 동네의 좌표·역거리·인프라 보강. 좌표 실패 시 None."""
    coord = geocode_dong(sigungu, umd, headers, session)
    time.sleep(sleep)
    if not coord:
        return None
    x, y = coord
    out = {"sigungu": sigungu, "umd": umd, "lng": x, "lat": y}
    det = subway_detail(x, y, headers, session)
    out["subway_m"] = det["nearest_m"]
    out["nearest_station"] = det["nearest_station"]
    out["lines"] = "|".join(det["lines"])  # CSV 캐시용 직렬화
    time.sleep(sleep)
    for key, code in {**INFRA_CATEGORIES, **EDU_CATEGORIES}.items():
        out[key] = category_total(x, y, code, headers, session)
        time.sleep(sleep)
    out["park"] = keyword_total(x, y, "공원", headers, session)
    time.sleep(sleep)
    return out


def percentile_rank(values: list[float]) -> list[float]:
    """값 리스트 → 0~100 백분위(클수록 큼). 동률은 평균순위. (gen_mock 과 동일 규약)"""
    n = len(values)
    if n <= 1:
        return [50.0] * n
    order = sorted(range(n), key=lambda i: values[i])
    ranks = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and values[order[j + 1]] == values[order[i]]:
            j += 1
        avg_rank = (i + j) / 2
        for k in range(i, j + 1):
            ranks[order[k]] = round(avg_rank / (n - 1) * 100, 1)
        i = j + 1
    return ranks


def stable_id(lawd: str, dong: str) -> str:
    h = hashlib.md5(dong.encode("utf-8")).hexdigest()[:5]
    return f"{lawd}-{h}"


def build_complexes(
    trades_path: Path,
    area_min: float,
    area_max: float,
    top_n: int = 10,
    recent_n: int = 4,
) -> dict[tuple[str, str], list[dict]]:
    """원본 실거래(trades_raw)에서 동별 단지 목록 + 최근 거래를 뽑는다.

    반환: {(sigungu, umd): [{name, n_deals, median_manwon, recent:[{ym,area_m2,price_manwon,floor}]}]}
    동당 거래건수 상위 top_n 단지, 단지당 최근 recent_n 건.
    """
    if not trades_path.exists():
        print(f"  ⚠️ {trades_path} 없음 — 단지 정보 생략", file=sys.stderr)
        return {}
    df = load_clean(trades_path, area_min, area_max, drop_direct=True)
    for c in ("deal_year", "deal_month", "deal_day", "floor"):
        df[c] = pd.to_numeric(df[c], errors="coerce")

    out: dict[tuple[str, str], list[dict]] = {}
    for (sg, umd, apt), g in df.groupby(["sigungu", "umd", "apt_name"]):
        recent_df = g.sort_values(
            ["deal_year", "deal_month", "deal_day"], ascending=False
        ).head(recent_n)
        recent = [
            {
                "ym": f"{int(r.deal_year)}-{int(r.deal_month):02d}",
                "area_m2": round(float(r.area_m2), 1),
                "price_manwon": int(r.price_manwon),
                "floor": int(r.floor) if pd.notna(r.floor) else None,
            }
            for r in recent_df.itertuples()
        ]
        out.setdefault((sg, umd), []).append(
            {
                "name": str(apt),
                "n_deals": int(len(g)),
                "median_manwon": int(g["price_manwon"].median()),
                "recent": recent,
            }
        )
    for key in out:
        out[key].sort(key=lambda c: (-c["n_deals"], -c["median_manwon"]))
        out[key] = out[key][:top_n]
    total = sum(len(v) for v in out.values())
    print(f"  단지 집계: {len(out)}개 동 × 평균 {total / max(1, len(out)):.1f}개 단지")
    return out


def _si_fallback(region: str) -> str:
    """'수원시 영통구'→'수원시', '화성시 동탄구'→'화성시' (시 단위 공급 매칭용). 그 외는 그대로."""
    parts = region.split(" ")
    if len(parts) == 2 and parts[0].endswith(("시", "군")) and parts[1].endswith("구"):
        return parts[0]
    return region


def sido_of(region: str) -> str:
    if region.startswith("서울"):
        return "서울특별시"
    if region.startswith("인천"):
        return "인천광역시"
    return "경기도"


def load_cache() -> dict[tuple[str, str], dict]:
    if not CACHE.exists():
        return {}
    df = pd.read_csv(CACHE, dtype={"subway_m": "Int64"})
    cache = {}
    for _, r in df.iterrows():
        cache[(r["sigungu"], r["umd"])] = r.to_dict()
    return cache


def save_cache(rows: list[dict]) -> None:
    pd.DataFrame(rows).to_csv(CACHE, index=False, encoding="utf-8-sig")


def main() -> int:
    ap = argparse.ArgumentParser(description="실데이터 → 웹 스냅샷 익스포터")
    ap.add_argument("--in", dest="inp", default=str(DATA_DIR / "prices_by_dong.csv"))
    ap.add_argument("--trades", default=str(DATA_DIR / "trades_raw.csv"))
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--sleep", type=float, default=0.03)
    ap.add_argument("--limit", type=int, default=0, help="앞 N개 동만 (0=전체)")
    args = ap.parse_args()

    load_dotenv()
    key = os.getenv("KAKAO_REST_KEY")
    if not key:
        print("✋ KAKAO_REST_KEY 가 .env 에 없습니다.", file=sys.stderr)
        return 1
    headers = {"Authorization": f"KakaoAK {key}"}

    g = pd.read_csv(args.inp)
    if args.limit:
        g = g.head(args.limit)
    print(f"대상: {len(g)}개 동 (전체 분포 → 예산 필터는 프론트가 수행)")

    cache = load_cache()
    print(f"  캐시 보유: {len(cache)}개 동 (재사용)")

    # 동별 단지 목록 + 최근 실거래 (원본 trades_raw 에서)
    # 단지 목록은 59~84㎡대(55~90)로 넓혀 더 많은 단지 노출, 동 헤드라인 가격은 84㎡ 유지.
    complexes_by_dong = build_complexes(Path(args.trades), 55.0, 90.0, top_n=20)

    # 동별 시세 추이(상승률) — value_trend.py 가 만든 JSON (있으면)
    trend_path = DATA_DIR / "value_trend.json"
    if trend_path.exists():
        trend_by_dong = json.loads(trend_path.read_text(encoding="utf-8"))
        print(f"  시세추이: {len(trend_by_dong)}개 동")
    else:
        trend_by_dong = {}
        print("  시세추이: value_trend.json 없음 — trend 생략")

    # 시군구별 미래 공급(입주예정물량) — supply.py 가 만든 JSON (있으면)
    supply_path = DATA_DIR / "supply.json"
    if supply_path.exists():
        supply = json.loads(supply_path.read_text(encoding="utf-8"))
        print(f"  공급: by_region {len(supply.get('by_region', {}))}개")
    else:
        supply = {"by_region": {}, "by_si": {}}
        print("  공급: supply.json 없음 — supply 생략")

    # 시군구별 대기질(미세먼지) — air.py 가 만든 JSON (있으면)
    air_path = DATA_DIR / "air.json"
    if air_path.exists():
        air = json.loads(air_path.read_text(encoding="utf-8"))
        print(f"  대기질: by_region {len(air.get('by_region', {}))}개")
    else:
        air = {"by_region": {}, "by_si": {}}
        print("  대기질: air.json 없음 — air 생략")

    # 시군구별 인구 — population.py(SGIS) 가 만든 JSON (있으면)
    pop_path = DATA_DIR / "population.json"
    if pop_path.exists():
        population = json.loads(pop_path.read_text(encoding="utf-8")).get("by_region", {})
        print(f"  인구: {len(population)}개 시군구")
    else:
        population = {}
        print("  인구: population.json 없음 — population 생략")

    session = requests.Session()
    enriched: list[dict] = []
    cache_rows: list[dict] = list(cache.values())
    n_fail = 0
    for _, row in tqdm(list(g.iterrows()), desc="보강(좌표+역+인프라)"):
        kkey = (row["sigungu"], row["umd"])
        if kkey in cache:
            e = cache[kkey]
        else:
            try:
                e = enrich_one(row["sigungu"], row["umd"], headers, session, args.sleep)
            except Exception as ex:  # noqa: BLE001 — 한 동 실패가 전체를 막지 않도록
                print(f"  ⚠️ {row['sigungu']} {row['umd']}: {ex}", file=sys.stderr)
                e = None
            if e is None:
                n_fail += 1
                continue
            cache[kkey] = e
            cache_rows.append(e)
        # 가격 정보 부착
        e = {**e,
             "median_price": int(row["median_price"]),
             "median_per_m2": float(row["median_per_m2"]),
             "n_deals": int(row["n_deals"])}
        enriched.append(e)

    save_cache(cache_rows)
    if not enriched:
        print("보강 결과 0건.", file=sys.stderr)
        return 2
    print(f"✅ 보강 완료: {len(enriched)}개 동 (좌표 실패 {n_fail}개 제외)")

    # ── 백분위 사전계산 (수도권 전체 분포 기준) ───────────────────────────
    per_m2 = [e["median_per_m2"] for e in enriched]
    subway = [float(e["subway_m"]) if str(e["subway_m"]).strip() != "" else 99999.0
              for e in enriched]
    hospital = [float(e.get("hospital", 0)) for e in enriched]
    mart = [float(e.get("mart", 0)) for e in enriched]
    cafe = [float(e.get("cafe", 0)) for e in enriched]
    park = [float(e.get("park", 0)) for e in enriched]

    value_pct = percentile_rank([-p for p in per_m2])    # 쌀수록 ↑
    transit_pct = percentile_rank([-d for d in subway])  # 가까울수록 ↑
    # 인프라: 4개 카테고리 백분위 평균 → 다시 백분위화 (단위 다른 카운트 합산 왜곡 방지)
    h_pct = percentile_rank(hospital)
    m_pct = percentile_rank(mart)
    c_pct = percentile_rank(cafe)
    p_pct = percentile_rank(park)
    infra_composite = [(h_pct[i] + m_pct[i] + c_pct[i] + p_pct[i]) / 4 for i in range(len(enriched))]
    infra_pct = percentile_rank(infra_composite)

    # 학군: 학원(0.6)·학교(0.4) 백분위 가중 → 재백분위화 (학원 밀집을 더 반영)
    school = [float(e.get("school", 0)) for e in enriched]
    academy = [float(e.get("academy", 0)) for e in enriched]
    sc_pct = percentile_rank(school)
    ac_pct = percentile_rank(academy)
    edu_composite = [0.6 * ac_pct[i] + 0.4 * sc_pct[i] for i in range(len(enriched))]
    edu_pct = percentile_rank(edu_composite)

    neighborhoods = []
    for i, e in enumerate(enriched):
        region = e["sigungu"]
        lawd = NAME_TO_LAWD.get(region, "")
        sigungu = region.replace("서울 ", "").replace("인천 ", "")
        nearest_m = int(e["subway_m"]) if str(e["subway_m"]).strip() not in ("", "nan") else None
        station = "" if pd.isna(e.get("nearest_station")) else str(e.get("nearest_station"))
        lines_raw = e.get("lines")
        lines_raw = "" if pd.isna(lines_raw) else str(lines_raw)
        lines_list = [ln for ln in lines_raw.split("|") if ln]
        neighborhoods.append({
            "id": stable_id(lawd, e["umd"]),
            "sido": sido_of(region),
            "sigungu": sigungu,
            "region": region,
            "dong": e["umd"],
            "lawd_cd": lawd,
            "centroid": {"lat": round(float(e["lat"]), 5), "lng": round(float(e["lng"]), 5)},
            "price": {
                "median_total_manwon": int(e["median_price"]),
                "median_per_m2_manwon": int(round(e["median_per_m2"])),
                "n_deals": int(e["n_deals"]),
            },
            "axes": {
                "value": {"percentile": value_pct[i],
                          "raw": {"per_m2_manwon": int(round(e["median_per_m2"]))}},
                "transit": {"percentile": transit_pct[i],
                            "raw": {"nearest_subway_m": nearest_m,
                                    "nearest_station": station,
                                    "lines": lines_list,
                                    "lines_within_1km": len(lines_list)}},
                "infra": {"percentile": infra_pct[i],
                          "raw": {"hospital": int(e.get("hospital", 0)),
                                  "mart": int(e.get("mart", 0)),
                                  "cafe": int(e.get("cafe", 0)),
                                  "park": int(e.get("park", 0))}},
                "edu": {"percentile": edu_pct[i],
                        "raw": {"school": int(e.get("school", 0)),
                                "academy": int(e.get("academy", 0))}},
            },
            "complexes": complexes_by_dong.get((region, e["umd"]), []),
            "trend": trend_by_dong.get(f"{region}|{e['umd']}"),
            "supply": supply["by_region"].get(region) or supply["by_si"].get(_si_fallback(region)),
            "air": air["by_region"].get(region) or air["by_si"].get(_si_fallback(region)),
            "population": population.get(region) or population.get(_si_fallback(region)),
        })

    snap = {
        "schema_version": "1.0.0",
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "source": "molit+kakao",
        "area_band_m2": [80, 90],
        "axes": ["value", "transit", "infra", "edu"],
        "neighborhoods": neighborhoods,
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(snap, ensure_ascii=False, indent=2), encoding="utf-8")
    lo = min(n["price"]["median_total_manwon"] for n in neighborhoods)
    hi = max(n["price"]["median_total_manwon"] for n in neighborhoods)
    print(f"✅ {len(neighborhoods)}개 동네 → {out_path}")
    print(f"   시세 범위: {lo/10000:.0f}억 ~ {hi/10000:.0f}억 (84㎡ 중앙값)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
