# 🏠 House Finder

매매 예산을 입력하면, 그 돈으로 진입 가능한 수도권 동네를 필터링하고 실거주 삶의 질
지표로 점수화해 **동네별 장단점**을 보여주는 웹 앱.

> 기획·로드맵 마스터 문서: `~/Workspace/claude-context/project/house-finder/PLAN.md`

## 현재 단계: Phase 0 — 데이터 PoC

예산 입력 → 수도권 동네별 매매가 필터 + 지하철 접근성 점수를 스크립트로 검증.

```
poc/
├── region_codes.py     # 수도권 시군구 법정동코드(5자리) 목록
├── fetch_trades.py     # 국토부 실거래가 OpenAPI → CSV (0-B)
├── aggregate_prices.py # 동×84㎡ ㎡당 단가 중앙값 + 예산 필터 (0-C)
├── transit_score.py    # 동↔최근접역 거리 → 교통 점수 (0-D)
├── run_poc.py          # 전체 파이프라인 오케스트레이터
├── requirements.txt
└── .env.example
```

## 빠른 시작

```bash
cd poc
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # 발급받은 API 키 입력

# 1) 실거래가 수집 (최근 6개월, 수도권 전역)
python fetch_trades.py --months 6

# 2) 동네별 가격 집계 + 예산 필터
python aggregate_prices.py --budget 50000   # 단위: 만원 (5억)

# 3) 교통 점수 결합
python transit_score.py --budget 50000

# 또는 한 번에
python run_poc.py --budget 50000 --months 6
```

## 필요한 API 키

| 키 | 발급처 | 용도 |
|---|---|---|
| `DATA_GO_KR_KEY` | [공공데이터포털](https://www.data.go.kr) → "아파트 매매 실거래가 자료" 활용신청 | 실거래가 |
| `KAKAO_REST_KEY` | [카카오 개발자](https://developers.kakao.com) → REST API 키 | 좌표/길찾기(차후) |

> 공공데이터포털 실거래가 API는 **자동승인**인 경우가 많지만 트래픽 승인에 지연이 있을 수 있어 가장 먼저 신청 권장.
