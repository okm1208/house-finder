"""인구 — 통계청 SGIS 시군구 단위 인구통계.

SGIS 시도코드(서울11/인천23/경기31, 법정동과 다름)로 시군구 목록을 받고,
각 시군구 population.json 으로 총인구·평균연령·인구밀도·평균가구원수·세대수 수집.
출력: data/population.json  { "by_region": {지역키: {...}} }
  pop(총인구), avg_age, household_size(평균가구원수), density(인구밀도), families(세대수)

지역키는 export region 형식: 서울/인천=구 단위('서울 강남구'), 경기=SGIS명('고양시 일산동구'/'광명시').
화성처럼 SGIS가 시 단위면 export 에서 si 폴백으로 매칭.

사용: python population.py [--year 2023]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

DATA_DIR = Path(__file__).parent / "data"
B = "https://sgisapi.kostat.go.kr/OpenAPI3"
# SGIS 시도코드 → (export 접두사)  ※ 법정동코드와 다름
SIDO = {"11": "서울 ", "23": "인천 ", "31": ""}


def auth() -> str:
    load_dotenv()
    ck = os.getenv("SGIS_CONSUMER_KEY")
    cs = os.getenv("SGIS_CONSUMER_SECRET")
    if not (ck and cs):
        print("✋ SGIS_CONSUMER_KEY/SECRET 가 .env 에 없습니다.", file=sys.stderr)
        raise SystemExit(1)
    r = requests.get(f"{B}/auth/authentication.json",
                     params={"consumer_key": ck, "consumer_secret": cs}, timeout=15).json()
    tok = (r.get("result") or {}).get("accessToken")
    if not tok:
        print(f"✋ SGIS 인증 실패: {r.get('errMsg')}", file=sys.stderr)
        raise SystemExit(1)
    return tok


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def main() -> int:
    ap = argparse.ArgumentParser(description="SGIS 시군구 인구통계")
    ap.add_argument("--year", default="2023")
    args = ap.parse_args()
    token = auth()

    by_region: dict[str, dict] = {}
    for sido_cd, prefix in SIDO.items():
        stage = requests.get(f"{B}/addr/stage.json",
                             params={"accessToken": token, "cd": sido_cd}, timeout=15).json()
        for sgg in stage.get("result", []):
            cd, name = sgg["cd"], sgg["addr_name"]
            region = f"{prefix}{name}".strip()
            p = requests.get(f"{B}/stats/population.json",
                             params={"accessToken": token, "year": args.year, "adm_cd": cd},
                             timeout=15).json()
            res = (p.get("result") or [None])[0]
            if not res:
                continue
            by_region[region] = {
                "pop": int(num(res.get("tot_ppltn")) or 0),
                "avg_age": num(res.get("avg_age")),
                "household_size": num(res.get("avg_fmember_cnt")),
                "density": num(res.get("ppltn_dnsty")),
                "families": int(num(res.get("tot_family")) or 0),
            }
            time.sleep(0.03)

    (DATA_DIR / "population.json").write_text(
        json.dumps({"by_region": by_region}, ensure_ascii=False), encoding="utf-8")
    print(f"✅ 인구 {len(by_region)}개 시군구 → {DATA_DIR / 'population.json'} ({args.year})")
    young = sorted((v["avg_age"], k) for k, v in by_region.items() if v["avg_age"])
    print("평균연령 낮은(젊은) 5:", [(k, a) for a, k in young[:5]])
    print("평균연령 높은 5:", [(k, a) for a, k in young[-5:]])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
