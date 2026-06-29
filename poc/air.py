"""대기질(미세먼지) — 에어코리아 시군구 단위 최근 PM10/PM2.5 평균.

측정소목록(getMsrstnList)으로 측정소→시군구를 알아내고,
시도별 실시간(getCtprvnRltmMesureDnsty)으로 측정소별 PM 값을 받아 시군구별 평균.
출력: data/air.json  { "by_region": {지역키: {pm10, pm25, n}}, "by_si": {...} }

⚠️ 실시간 측정값 기반이라 "최근 측정" 스냅샷 성격. 동네 영구지표라기보단 참고용.
"""
from __future__ import annotations

import os
import json
import sys
from collections import defaultdict
from pathlib import Path

import requests
from dotenv import load_dotenv

from supply import region_key  # 주소 → (지역키, 시키)

DATA_DIR = Path(__file__).parent / "data"
load_dotenv()
KEY = os.getenv("DATA_GO_KR_KEY")
BASE = "http://apis.data.go.kr/B552584"
SIDO_MAP = {"서울": "서울", "인천": "인천", "경기": "경기"}


def station_to_region() -> dict[str, tuple[str, str]]:
    """측정소명 → (지역키, 시키). 수도권만."""
    out: dict[str, tuple[str, str]] = {}
    for pg in range(1, 30):
        r = requests.get(
            f"{BASE}/MsrstnInfoInqireSvc/getMsrstnList",
            params={"serviceKey": KEY, "returnType": "json", "numOfRows": 100, "pageNo": pg},
            timeout=20,
        )
        items = r.json().get("response", {}).get("body", {}).get("items", [])
        if not items:
            break
        for it in items:
            addr = it.get("addr", "") or ""
            sido = addr.split()[0] if addr else ""
            sido = next((s for s in SIDO_MAP if sido.startswith(s)), "")
            if not sido:
                continue
            out[it.get("stationName", "")] = region_key(sido, addr)
    return out


def main() -> int:
    st2reg = station_to_region()
    print(f"수도권 측정소 {len(st2reg)}개", file=sys.stderr)

    by_region: dict[str, dict] = defaultdict(lambda: {"pm10_sum": 0.0, "pm25_sum": 0.0, "n": 0})
    by_si: dict[str, dict] = defaultdict(lambda: {"pm10_sum": 0.0, "pm25_sum": 0.0, "n": 0})

    for sido in ("서울", "경기", "인천"):
        r = requests.get(
            f"{BASE}/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty",
            params={"serviceKey": KEY, "returnType": "json", "numOfRows": 700,
                    "pageNo": 1, "sidoName": sido, "ver": "1.3"},
            timeout=20,
        )
        items = r.json().get("response", {}).get("body", {}).get("items", [])
        for it in items:
            reg = st2reg.get(it.get("stationName", ""))
            if not reg:
                continue
            try:
                pm10 = float(it.get("pm10Value"))
                pm25 = float(it.get("pm25Value"))
            except (TypeError, ValueError):
                continue
            region, si = reg
            for d, k in ((by_region, region), (by_si, si)):
                d[k]["pm10_sum"] += pm10
                d[k]["pm25_sum"] += pm25
                d[k]["n"] += 1

    def finalize(d):
        return {
            k: {"pm10": round(v["pm10_sum"] / v["n"], 1),
                "pm25": round(v["pm25_sum"] / v["n"], 1),
                "n": v["n"]}
            for k, v in d.items() if v["n"] > 0
        }

    out = {"by_region": finalize(by_region), "by_si": finalize(by_si)}
    (DATA_DIR / "air.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"✅ 대기질 → {DATA_DIR / 'air.json'} (by_region {len(out['by_region'])}개)")
    worst = sorted(out["by_region"].items(), key=lambda x: -x[1]["pm25"])[:8]
    print("PM2.5 높은(나쁜) 시군구 8:")
    for k, v in worst:
        print(f"   {k}: PM2.5 {v['pm25']} / PM10 {v['pm10']} ({v['n']}소)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
