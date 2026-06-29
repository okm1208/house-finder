"""0-B. 국토부 아파트 매매 실거래가 수집.

공공데이터포털 'RTMSDataSvcAptTrade' (아파트 매매 실거래가 자료) 호출 →
수도권 전역 × 최근 N개월 → 정규화된 CSV 저장.

조회 단위는 시군구(LAWD_CD 5자리) + 계약년월(DEAL_YMD YYYYMM).
필터에 쓰는 해제여부(cdealType)·거래유형(dealingGbn) 필드가 기본자료에 모두 포함되어
상세(...Dev) 자료의 별도 활용신청 없이 이 엔드포인트만으로 충분하다.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv

try:
    from tqdm import tqdm
except ImportError:  # tqdm 없으면 그냥 통과
    def tqdm(x, **kw):
        return x

import region_codes

API_URL = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade"
DATA_DIR = Path(__file__).parent / "data"

# 응답 XML 태그 후보 (Dev 엔드포인트는 영문, 구버전은 한글) → 표준 컬럼
TAG_MAP = {
    "apt_name": ("aptNm", "아파트"),
    "umd": ("umdNm", "법정동"),
    "jibun": ("jibun", "지번"),
    "area_m2": ("excluUseAr", "전용면적"),
    "deal_amount": ("dealAmount", "거래금액"),
    "floor": ("floor", "층"),
    "build_year": ("buildYear", "건축년도"),
    "deal_year": ("dealYear", "년"),
    "deal_month": ("dealMonth", "월"),
    "deal_day": ("dealDay", "일"),
    "sgg_cd": ("sggCd", "지역코드"),
    "dealing_gbn": ("dealingGbn", "거래유형"),   # 중개거래 / 직거래
    "cancel_type": ("cdealType", "해제여부"),     # O = 해제(취소)
}


def _text(item: ET.Element, *tags: str) -> str:
    for t in tags:
        el = item.find(t)
        if el is not None and el.text is not None:
            return el.text.strip()
    return ""


def recent_yyyymm(months: int) -> list[str]:
    """오늘 기준 최근 N개월의 YYYYMM 리스트 (당월 포함)."""
    today = date.today()
    out = []
    y, m = today.year, today.month
    for _ in range(months):
        out.append(f"{y}{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out


def fetch_one(key: str, lawd_cd: str, deal_ymd: str, session: requests.Session) -> list[dict]:
    """한 시군구 × 한 달치 거래 전부 수집 (페이지네이션)."""
    rows: list[dict] = []
    page = 1
    while True:
        params = {
            "serviceKey": key,
            "LAWD_CD": lawd_cd,
            "DEAL_YMD": deal_ymd,
            "pageNo": page,
            "numOfRows": 1000,
        }
        resp = session.get(API_URL, params=params, timeout=20)
        resp.raise_for_status()
        root = ET.fromstring(resp.content)

        # API 자체 에러 코드 확인
        result_code = root.findtext(".//resultCode")
        if result_code not in (None, "00", "000"):
            msg = root.findtext(".//resultMsg") or "unknown"
            raise RuntimeError(f"API error {result_code}: {msg} (LAWD={lawd_cd}, YMD={deal_ymd})")

        items = root.findall(".//item")
        if not items:
            break

        for it in items:
            row = {col: _text(it, *tags) for col, tags in TAG_MAP.items()}
            row["lawd_cd"] = lawd_cd
            row["sigungu"] = region_codes.name_of(lawd_cd)
            row["deal_ymd"] = deal_ymd
            rows.append(row)

        total = int(root.findtext(".//totalCount") or 0)
        if page * 1000 >= total:
            break
        page += 1
    return rows


def main() -> int:
    ap = argparse.ArgumentParser(description="수도권 아파트 매매 실거래가 수집")
    ap.add_argument("--months", type=int, default=6, help="최근 N개월 (기본 6)")
    ap.add_argument("--out", default=str(DATA_DIR / "trades_raw.csv"))
    ap.add_argument("--sleep", type=float, default=0.1, help="요청 간 대기(초)")
    args = ap.parse_args()

    load_dotenv()
    key = os.getenv("DATA_GO_KR_KEY")
    if not key:
        print("✋ DATA_GO_KR_KEY 가 .env 에 없습니다. .env.example 참고.", file=sys.stderr)
        return 1

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    yyyymms = recent_yyyymm(args.months)
    codes = region_codes.all_codes()
    print(f"수집 대상: {len(codes)} 시군구 × {len(yyyymms)} 개월 = {len(codes) * len(yyyymms)} 요청")

    session = requests.Session()
    all_rows: list[dict] = []
    for code in tqdm(codes, desc="시군구"):
        for ymd in yyyymms:
            try:
                all_rows.extend(fetch_one(key, code, ymd, session))
            except Exception as e:  # noqa: BLE001 — 한 칸 실패가 전체를 막지 않도록
                print(f"  ⚠️ {region_codes.name_of(code)} {ymd}: {e}", file=sys.stderr)
            time.sleep(args.sleep)

    if not all_rows:
        print("수집 결과 0건. API 키 승인 상태/네트워크 확인 필요.", file=sys.stderr)
        return 2

    df = pd.DataFrame(all_rows)
    df.to_csv(args.out, index=False, encoding="utf-8-sig")
    print(f"✅ {len(df):,}건 저장 → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
