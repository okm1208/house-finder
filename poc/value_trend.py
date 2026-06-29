"""자산가치(시세 추이) 분석 — 5년 실거래에서 동별 상승률·전고점·거래량·시계열 계산.

입력: data/trades_5y.csv (fetch_trades.py --months 60 산출)
출력: data/value_trend.json  { "시군구|동": {growth_1y/3y/5y, peak_ratio, series[], vol_recent, vol_prev} }

상승률은 84㎡대 ㎡당 단가 중앙값 기준(평형 믹스 영향 제거). 표본 부족 구간은 None.
export_snapshot.py 가 이 JSON 을 읽어 각 동네에 trend 로 붙인다.

사용: python value_trend.py [--in data/trades_5y.csv]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

from aggregate_prices import load_clean

DATA_DIR = Path(__file__).parent / "data"


def build_trend(path: Path, area_min=80.0, area_max=90.0, min_deals=5) -> dict:
    df = load_clean(path, area_min, area_max, drop_direct=True)
    df["y"] = pd.to_numeric(df["deal_year"], errors="coerce")
    df["m"] = pd.to_numeric(df["deal_month"], errors="coerce")
    df = df.dropna(subset=["y", "m", "price_per_m2"])
    df["idx"] = (df["y"] * 12 + (df["m"] - 1)).astype(int)  # 월 인덱스
    ref = int(df["idx"].max())

    out: dict[str, dict] = {}
    for (sg, umd), g in df.groupby(["sigungu", "umd"]):
        idx = g["idx"].to_numpy()
        ppm = g["price_per_m2"].to_numpy()

        def win_median(end: int, months: int):
            mask = (idx <= end) & (idx > end - months)
            sel = ppm[mask]
            return float(pd.Series(sel).median()) if len(sel) >= min_deals else None

        cur = win_median(ref, 12)
        if cur is None:
            continue  # 최근 1년 표본 부족 → 추세 산출 불가

        def growth(months_back: int):
            past = win_median(ref - months_back, 12)
            if past and past > 0:
                return round((cur / past - 1) * 100, 1)
            return None

        # 6개월 버킷 시계열(스파크라인용)
        series: list[int] = []
        b = ref - 59
        while b <= ref:
            sel = ppm[(idx >= b) & (idx < b + 6)]
            if len(sel) >= 2:
                series.append(round(float(pd.Series(sel).median())))
            b += 6

        peak = max(series) if series else cur
        vol_recent = int(((idx <= ref) & (idx > ref - 12)).sum())
        vol_prev = int(((idx <= ref - 12) & (idx > ref - 24)).sum())

        out[f"{sg}|{umd}"] = {
            "growth_1y": growth(12),
            "growth_3y": growth(36),
            # 60개월 데이터의 가장 오래된 12개월 윈도우(=ref-48 끝)가 ~5년 전 기준점
            "growth_5y": growth(48),
            "peak_ratio": round(cur / peak * 100) if peak else 100,
            "series": series,
            "vol_recent": vol_recent,
            "vol_prev": vol_prev,
        }
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="시세 추이(상승률) 계산")
    ap.add_argument("--in", dest="inp", default=str(DATA_DIR / "trades_5y.csv"))
    ap.add_argument("--out", default=str(DATA_DIR / "value_trend.json"))
    args = ap.parse_args()

    path = Path(args.inp)
    if not path.exists():
        print(f"✋ {path} 없음. 먼저 fetch_trades.py --months 60 --out {path} 실행.", file=sys.stderr)
        return 1

    trend = build_trend(path)
    Path(args.out).write_text(json.dumps(trend, ensure_ascii=False), encoding="utf-8")

    # sanity: 상승률 상위 10
    rows = [(k, v["growth_3y"]) for k, v in trend.items() if v["growth_3y"] is not None]
    rows.sort(key=lambda x: -x[1])
    print(f"✅ {len(trend)}개 동 추세 → {args.out}")
    print("3년 상승률 상위 10:")
    for k, g in rows[:10]:
        print(f"   {k}: +{g}%")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
