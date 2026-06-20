"""Phase 0 전체 파이프라인 오케스트레이터.

  fetch_trades → aggregate_prices → transit_score 를 순서대로 실행.
  이미 수집된 데이터가 있으면 --skip-fetch 로 수집 단계를 건너뛴다.

사용:
  python run_poc.py --budget 50000 --months 6
  python run_poc.py --budget 50000 --skip-fetch       # 재집계만
"""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent


def run(script: str, *script_args: str) -> None:
    cmd = [sys.executable, str(HERE / script), *script_args]
    print(f"\n$ {' '.join(cmd)}")
    subprocess.run(cmd, check=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="House Finder Phase 0 파이프라인")
    ap.add_argument("--budget", type=int, required=True, help="매매 예산(만원)")
    ap.add_argument("--months", type=int, default=6)
    ap.add_argument("--skip-fetch", action="store_true", help="실거래가 수집 단계 생략")
    ap.add_argument("--skip-transit", action="store_true", help="교통 점수 단계 생략")
    args = ap.parse_args()

    if not args.skip_fetch:
        run("fetch_trades.py", "--months", str(args.months))
    run("aggregate_prices.py", "--budget", str(args.budget))
    if not args.skip_transit:
        run("transit_score.py", "--budget", str(args.budget))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
