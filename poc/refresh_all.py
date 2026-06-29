"""원클릭 전체 데이터 재수집 → 웹 스냅샷 생성.

한 번 실행으로 모든 소스를 순서대로 갱신한다:
  1) 실거래 최근 6개월 (단지·가격)        fetch_trades → trades_raw.csv
  2) [--full] 실거래 60개월 (상승률용)     fetch_trades → trades_5y.csv  (~45분)
  3) 동별 가격 집계                        aggregate_prices → prices_by_dong.csv
  4) 시세 추이(상승률)                     value_trend → value_trend.json
  5) 입주물량(공급)                        supply → supply.json
  6) 대기질(미세먼지)                      air → air.json
  7) 인구(SGIS)                          population → population.json
  8) 계약 스키마 스냅샷                     export_snapshot → web/.../neighborhoods.json

기본은 '빠른 갱신'(6개월 + 기존 5년 데이터 재사용). 5년 실거래까지 새로 받으려면 --full.
공급/대기질/상승률 단계는 실패해도 나머지를 막지 않는다(이전 산출물 유지).

사용:
  python refresh_all.py            # 빠른 갱신 (가격·공급·대기질·스냅샷)
  python refresh_all.py --full     # 5년 실거래까지 재수집 (상승률 갱신, 느림)
  python refresh_all.py --fresh-kakao   # 카카오 보강 캐시 무효화(역·인프라·학군 재수집)
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
PY = sys.executable
DATA = HERE / "data"


def run(title: str, *cmd: str, optional: bool = False) -> bool:
    print(f"\n{'='*54}\n▶ {title}\n{'='*54}", flush=True)
    t0 = time.monotonic()
    try:
        subprocess.run([PY, *cmd], cwd=HERE, check=True)
        print(f"  ⏱ {time.monotonic()-t0:.0f}s", flush=True)
        return True
    except subprocess.CalledProcessError as e:
        msg = f"  ⚠️ '{title}' 실패 (code {e.returncode})"
        if optional:
            print(msg + " — 건너뛰고 계속 (이전 산출물 유지)", file=sys.stderr)
            return False
        print(msg + " — 중단", file=sys.stderr)
        raise


def main() -> int:
    ap = argparse.ArgumentParser(description="House Finder 전체 데이터 재수집")
    ap.add_argument("--full", action="store_true", help="5년 실거래까지 재수집(상승률 갱신, ~45분)")
    ap.add_argument("--fresh-kakao", action="store_true", help="카카오 캐시 무효화(역·인프라·학군 재수집)")
    ap.add_argument("--budget", type=int, default=50000)
    ap.add_argument("--months", type=int, default=6)
    args = ap.parse_args()

    t0 = time.monotonic()

    # 1) 최근 6개월 실거래 (단지·가격)
    run("1/7 실거래 최근 6개월 수집", "fetch_trades.py", "--months", str(args.months))

    # 2) 5년 실거래 (상승률) — --full 일 때만, 또는 파일이 아예 없으면
    five = DATA / "trades_5y.csv"
    if args.full or not five.exists():
        run("2/7 실거래 60개월 수집(상승률용)", "fetch_trades.py", "--months", "60",
            "--out", str(five))
    else:
        print("\n▶ 2/7 5년 실거래: 기존 파일 재사용 (--full 로 강제 재수집)", flush=True)

    # 3) 가격 집계
    run("3/7 동별 가격 집계", "aggregate_prices.py", "--budget", str(args.budget))

    # 4) 시세 추이(상승률)
    if five.exists():
        run("4/7 시세 추이(상승률) 계산", "value_trend.py", optional=True)

    # 5) 입주물량  6) 대기질  7) 인구
    run("5/8 입주물량(공급) 수집", "supply.py", optional=True)
    run("6/8 대기질(미세먼지) 수집", "air.py", optional=True)
    run("7/8 인구(SGIS) 수집", "population.py", optional=True)

    # 8) 스냅샷 생성 (카카오 캐시 옵션)
    if args.fresh_kakao:
        (DATA / "_enrich_cache.csv").unlink(missing_ok=True)
        print("  카카오 캐시 무효화됨", flush=True)
    run("8/8 웹 스냅샷 생성", "export_snapshot.py")

    print(f"\n✅ 전체 갱신 완료 — {time.monotonic()-t0:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
