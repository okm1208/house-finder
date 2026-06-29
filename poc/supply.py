"""미래 공급(입주예정물량) — 한국부동산원 입주예정물량 API → 시군구별 향후 세대수.

공급이 많으면 가격 하방 압력, 적으면 희소성(상방). value_trend 와 함께 자산가치 판단 보조.
출력: data/supply.json  { "by_region": {지역키: {...}}, "by_si": {시: {...}} }
  units_24m: 향후 24개월 입주예정 세대수 합, units_12m: 12개월, n: 단지 수

지역키는 export 의 region 과 맞춤: 서울/인천=구 단위, 경기=시(+일반구).
화성처럼 주소에 행정구가 없는 경우 by_si(시 단위) 폴백으로 매칭.

사용: python supply.py
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

import os

import requests
from dotenv import load_dotenv

DATA_DIR = Path(__file__).parent / "data"
URL = "https://api.odcloud.kr/api/15111714/v1/uddi:0b257760-ac19-4841-adb4-b38b4d153397"
SIDO_SHORT = {"서울": "서울", "인천": "인천"}  # 경기는 시명만 사용


def region_key(sido: str, addr: str) -> tuple[str, str]:
    """(지역키, 시키) 반환. 지역키는 export region 형식에 맞춤."""
    toks = addr.split()
    if sido in ("서울", "인천"):
        # 서울특별시 강남구 ... → '서울 강남구'
        gu = next((t for t in toks[1:3] if t.endswith(("구", "군"))), "")
        return (f"{sido} {gu}".strip(), f"{sido} {gu}".strip())
    # 경기: 경기도 성남시 수정구 ... → ('성남시 수정구','성남시') / 경기도 평택시 ... → ('평택시','평택시')
    si = next((t for t in toks if t.endswith(("시", "군"))), "")
    gu = next((t for t in toks if t.endswith("구")), "")
    region = f"{si} {gu}".strip() if gu else si
    return (region, si)


def main() -> int:
    load_dotenv()
    key = os.getenv("DATA_GO_KR_KEY")
    if not key:
        print("✋ DATA_GO_KR_KEY 가 .env 에 없습니다.", file=sys.stderr)
        return 1
    rows = []
    for pg in range(1, 12):
        r = requests.get(
            URL,
            params={"page": pg, "perPage": 100, "serviceKey": key, "returnType": "JSON"},
            timeout=20,
        )
        data = r.json().get("data") or []
        rows += data
        if len(data) < 100:
            break

    sudo = [x for x in rows if x.get("지역") in ("서울", "경기", "인천")]
    print(f"입주예정 전국 {len(rows)} / 수도권 {len(sudo)}건", file=sys.stderr)

    by_region: dict[str, dict] = defaultdict(lambda: {"units_24m": 0, "units_12m": 0, "n": 0})
    by_si: dict[str, dict] = defaultdict(lambda: {"units_24m": 0, "units_12m": 0, "n": 0})

    # 기준월: 데이터 내 최소 입주월(=가장 가까운 미래)부터 12/24개월
    months = sorted(m for m in (x.get("입주예정월", "") for x in sudo) if m and m[-2:] != "00")
    base = months[0][:7] if months else "2026-01"
    by, bm = int(base[:4]), int(base[5:7])

    def within(ym: str, n: int) -> bool:
        if not ym or ym[-2:] == "00":
            return False
        y, m = int(ym[:4]), int(ym[5:7])
        return 0 <= (y * 12 + m) - (by * 12 + bm) < n

    for x in sudo:
        units = int(x.get("세대수") or 0)
        ym = x.get("입주예정월", "")
        region, si = region_key(x.get("지역", ""), x.get("주소", ""))
        for d, k in ((by_region, region), (by_si, si)):
            d[k]["n"] += 1
            if within(ym, 24):
                d[k]["units_24m"] += units
            if within(ym, 12):
                d[k]["units_12m"] += units

    out = {"base_month": base, "by_region": dict(by_region), "by_si": dict(by_si)}
    (DATA_DIR / "supply.json").write_text(
        json.dumps(out, ensure_ascii=False), encoding="utf-8"
    )
    print(f"✅ 공급 집계 → {DATA_DIR / 'supply.json'} (기준 {base})")
    top = sorted(by_region.items(), key=lambda x: -x[1]["units_24m"])[:10]
    print("향후 24개월 입주 상위 10:")
    for k, v in top:
        print(f"   {k}: {v['units_24m']:,}세대")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
