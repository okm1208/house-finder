"""0-C. 동네별 가격 집계 + 예산 필터.

trades_raw.csv → 시군구·동 × 전용 84㎡대 × 최근 N개월 → ㎡당 단가/총액 중앙값.
이상치(해제거래·직거래·표본부족) 제거 후 예산으로 '진입 가능 동네' 필터링.

가격 단위: 만원 (실거래가 API의 '거래금액'이 만원 단위).
"""
from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).parent / "data"


def load_clean(
    path: Path,
    area_min: float,
    area_max: float,
    drop_direct: bool,
) -> pd.DataFrame:
    df = pd.read_csv(path, dtype={"lawd_cd": str, "sgg_cd": str})

    # 거래금액: "85,000" → 85000 (만원)
    df["price_manwon"] = (
        df["deal_amount"].astype(str).str.replace(",", "", regex=False).str.strip()
    )
    df["price_manwon"] = pd.to_numeric(df["price_manwon"], errors="coerce")
    df["area_m2"] = pd.to_numeric(df["area_m2"], errors="coerce")

    before = len(df)
    # 해제(취소) 거래 제거
    df = df[df["cancel_type"].fillna("").str.upper() != "O"]
    # 직거래 제거(옵션) — 증여성/특수관계 의심 표본 배제
    if drop_direct:
        df = df[~df["dealing_gbn"].fillna("").str.contains("직거래")]
    # 전용 84㎡대 밴드
    df = df[(df["area_m2"] >= area_min) & (df["area_m2"] <= area_max)]
    # 가격/면적 결측 제거
    df = df.dropna(subset=["price_manwon", "area_m2"])
    df = df[df["price_manwon"] > 0]

    df["price_per_m2"] = df["price_manwon"] / df["area_m2"]
    print(f"  정제: {before:,} → {len(df):,}건 (84㎡대 매매)")
    return df


def aggregate(df: pd.DataFrame, min_deals: int) -> pd.DataFrame:
    g = (
        df.groupby(["sigungu", "umd"])
        .agg(
            n_deals=("price_manwon", "size"),
            median_price=("price_manwon", "median"),
            median_per_m2=("price_per_m2", "median"),
            median_area=("area_m2", "median"),
        )
        .reset_index()
    )
    g = g[g["n_deals"] >= min_deals]  # 표본부족 동 제외
    g["median_price"] = g["median_price"].round(0).astype(int)
    g["median_per_m2"] = g["median_per_m2"].round(1)
    g["median_area"] = g["median_area"].round(1)
    return g.sort_values("median_price").reset_index(drop=True)


def filter_budget(g: pd.DataFrame, budget_manwon: int) -> pd.DataFrame:
    """84㎡ 중앙값 총액이 예산 이하인 동네 = 진입 가능."""
    return g[g["median_price"] <= budget_manwon].reset_index(drop=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="동네별 가격 집계 + 예산 필터")
    ap.add_argument("--budget", type=int, required=True, help="매매 예산 (만원). 예: 50000=5억")
    ap.add_argument("--in", dest="inp", default=str(DATA_DIR / "trades_raw.csv"))
    ap.add_argument("--out", default=str(DATA_DIR / "prices_by_dong.csv"))
    ap.add_argument("--area-min", type=float, default=80.0)
    ap.add_argument("--area-max", type=float, default=90.0)
    ap.add_argument("--min-deals", type=int, default=3, help="동별 최소 거래건수")
    ap.add_argument("--keep-direct", action="store_true", help="직거래 포함")
    args = ap.parse_args()

    df = load_clean(Path(args.inp), args.area_min, args.area_max, drop_direct=not args.keep_direct)
    agg = aggregate(df, args.min_deals)
    agg.to_csv(args.out, index=False, encoding="utf-8-sig")
    print(f"✅ 집계 {len(agg)}개 동 → {args.out}")

    avail = filter_budget(agg, args.budget)
    eok = args.budget / 10000
    print(f"\n💰 예산 {eok:g}억({args.budget:,}만원) 진입 가능: {len(avail)}개 동")
    with pd.option_context("display.max_rows", 40, "display.width", 120):
        cols = ["sigungu", "umd", "n_deals", "median_price", "median_per_m2"]
        print(avail[cols].head(40).to_string(index=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
