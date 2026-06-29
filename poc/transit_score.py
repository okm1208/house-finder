"""0-D. 교통 점수 결합.

가격 필터를 통과한 동네 각각에 대해:
  1) 카카오 로컬 '키워드 검색'으로 동 중심 좌표를 얻고
  2) 카카오 로컬 '카테고리 검색(SW8=지하철역, 거리순)'으로 최근접역까지 거리(m)를 직접 얻은 뒤
  3) 거리를 0~100 백분위 점수로 변환(가까울수록 높음)한다.

별도 지하철역 마스터 데이터셋 없이 카카오 API 하나로 완결 → PoC 재현성 ↑.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv

try:
    from tqdm import tqdm
except ImportError:
    def tqdm(x, **kw):
        return x

DATA_DIR = Path(__file__).parent / "data"
KEYWORD_URL = "https://dapi.kakao.com/v2/local/search/keyword.json"
CATEGORY_URL = "https://dapi.kakao.com/v2/local/search/category.json"


def geocode_dong(sigungu: str, umd: str, headers: dict, session: requests.Session):
    """'시군구 동' → 대표 좌표 (x=lng, y=lat). 실패 시 None.

    일반구가 있는 시(화성시 남양구 등)는 읍/면/리에서 '구+읍+리'가 겹쳐 검색이 실패하므로
    구를 뺀 '시 + 동' 형태를 폴백으로 시도한다.
    """
    base = sigungu.replace("서울 ", "서울특별시 ").replace("인천 ", "인천광역시 ")
    parts = base.split(" ")
    si_only = parts[0] if len(parts) > 1 and parts[-1].endswith("구") else base
    candidates = [f"{base} {umd}"]
    if si_only != base:
        candidates.append(f"{si_only} {umd}")  # 구 제거 폴백

    for q in candidates:
        r = session.get(KEYWORD_URL, headers=headers, params={"query": q, "size": 1}, timeout=15)
        r.raise_for_status()
        docs = r.json().get("documents", [])
        if docs:
            return float(docs[0]["x"]), float(docs[0]["y"])
    return None


def nearest_subway_m(x: float, y: float, headers: dict, session: requests.Session):
    """좌표 기준 최근접 지하철역까지 거리(m). 반경 내 없으면 None."""
    params = {
        "category_group_code": "SW8",
        "x": x,
        "y": y,
        "radius": 20000,
        "sort": "distance",
        "size": 1,
    }
    r = session.get(CATEGORY_URL, headers=headers, params=params, timeout=15)
    r.raise_for_status()
    docs = r.json().get("documents", [])
    if not docs:
        return None
    return int(docs[0]["distance"])  # 카카오가 m 단위 거리 제공


def score_from_distance(dist: pd.Series) -> pd.Series:
    """거리(m) → 0~100 점수. 가까울수록 높음 (백분위 기반)."""
    pct = dist.rank(pct=True)  # 가장 가까움→0 근처, 가장 멂→1
    return ((1 - pct) * 100).round(1)


def main() -> int:
    ap = argparse.ArgumentParser(description="교통(지하철 접근성) 점수 결합")
    ap.add_argument("--budget", type=int, required=True, help="매매 예산(만원)")
    ap.add_argument("--in", dest="inp", default=str(DATA_DIR / "prices_by_dong.csv"))
    ap.add_argument("--out", default=str(DATA_DIR / "ranked.csv"))
    ap.add_argument("--sleep", type=float, default=0.05)
    args = ap.parse_args()

    load_dotenv()
    key = os.getenv("KAKAO_REST_KEY")
    if not key:
        print("✋ KAKAO_REST_KEY 가 .env 에 없습니다.", file=sys.stderr)
        return 1
    headers = {"Authorization": f"KakaoAK {key}"}

    g = pd.read_csv(args.inp)
    g = g[g["median_price"] <= args.budget].reset_index(drop=True)
    if g.empty:
        print("예산 내 동네 없음.", file=sys.stderr)
        return 2
    print(f"교통 점수 대상: {len(g)}개 동")

    session = requests.Session()
    dists = []
    for _, row in tqdm(list(g.iterrows()), desc="geocode+역거리"):
        d = None
        try:
            coord = geocode_dong(row["sigungu"], row["umd"], headers, session)
            if coord:
                d = nearest_subway_m(coord[0], coord[1], headers, session)
        except Exception as e:  # noqa: BLE001
            print(f"  ⚠️ {row['sigungu']} {row['umd']}: {e}", file=sys.stderr)
        dists.append(d)
        time.sleep(args.sleep)

    g["subway_dist_m"] = dists
    scored = g.dropna(subset=["subway_dist_m"]).copy()
    scored["transit_score"] = score_from_distance(scored["subway_dist_m"])
    scored = scored.sort_values("transit_score", ascending=False).reset_index(drop=True)
    scored.to_csv(args.out, index=False, encoding="utf-8-sig")

    eok = args.budget / 10000
    print(f"\n🚇 예산 {eok:g}억 진입 가능 동네 — 교통 점수 줄세우기 (상위 30)")
    cols = ["sigungu", "umd", "median_price", "median_per_m2", "subway_dist_m", "transit_score"]
    with pd.option_context("display.max_rows", 30, "display.width", 140):
        print(scored[cols].head(30).to_string(index=False))
    print(f"\n✅ 저장 → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
