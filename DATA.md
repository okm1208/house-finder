# 📊 House Finder 데이터 운영 문서

데이터 소스·파이프라인·갱신절차·한계·남은작업을 한 곳에 정리한 운영 runbook.
(갱신 명령 요약은 [REFRESH.md](./REFRESH.md), 기획/로드맵은 `~/Workspace/claude-context/project/house-finder/PLAN.md`)

> **아키텍처 원칙**: 배치 스크립트가 가공 스냅샷(`web/public/data/neighborhoods.json`)을 만들고, 웹은 그 JSON만 read.
> 데이터 소스가 바뀌어도 **계약 스키마(`contract/neighborhoods.schema.json`)만 지키면 웹 코드는 무수정.**

---

## 1. 데이터 소스 전체

| 항목 | 소스/API | 키 | 단위 | 제공 내용 | 상태 |
|---|---|---|---|---|---|
| 💰 가격(가성비) | 국토부 실거래가 `RTMSDataSvcAptTrade` (data.go.kr) | `DATA_GO_KR_KEY` | 동 | 84㎡대 ㎡당 단가·총액 중앙값, 단지별 실거래 | ✅ |
| 📈 시세추이/상승률 | 위 API 60개월 | `DATA_GO_KR_KEY` | 동 | 1/3/5년 상승률·전고점·거래량·시계열 | ✅ |
| 🚇 교통 | 카카오 로컬 SW8(지하철) | `KAKAO_REST_KEY` | 동 | 최근접역명·거리, 1km내 호선 | ✅ |
| 🏙️ 인프라 | 카카오 HP8/MT1/CE7 + 키워드(공원) | `KAKAO_REST_KEY` | 동 | 병원·마트·카페·공원 카운트(1km) | ✅ |
| 🏫 학군 | 카카오 SC4(학교)/AC5(학원) | `KAKAO_REST_KEY` | 동 | 학교·학원 카운트(1km), 학원0.6+학교0.4 | ✅ |
| 🏗️ 입주물량(공급) | 부동산원 입주예정물량 `odcloud 15111714` | `DATA_GO_KR_KEY` | 시군구 | 향후 12/24개월 입주 세대수 | ✅ |
| 🌫️ 대기질 | 에어코리아 `ArpltnInforInqireSvc`+`MsrstnInfoInqireSvc` | `DATA_GO_KR_KEY` | 시군구 | 최근 PM10/PM2.5 시군구 평균 | ✅ |
| 👥 인구 | 통계청 SGIS | `SGIS_CONSUMER_KEY/SECRET` | 시군구 | 총인구·평균연령·가구원수·인구밀도·세대수 | ✅ |
| 👑 대장아파트 | (우리 단지 실거래에서 도출) | — | 동 | 동별 최고가 단지 | ✅ |
| 💧 전세가율 | 전월세 실거래 `RTMSDataSvcAptRent` | `DATA_GO_KR_KEY` | 동 | (상승 선행지표) | 🔴 미승인(403) |
| 🛡️ 치안 | 경찰청 범죄통계 `odcloud 3074462` | `DATA_GO_KR_KEY` | 도시 | 범죄종류별 건수 | ⏸️ 보류(서울 통짜·인구미보정) |
| 🏗️ 호재(정비사업) | — | — | — | 재건축/재개발 | ⏸️ 보류(공식 OpenAPI 없음) |

### 키 발급처
- **data.go.kr**: 한 계정의 일반 인증키 하나(`DATA_GO_KR_KEY`)로 위 모든 data.go.kr/odcloud API 공통. 각 API는 "활용신청"만 추가.
  - ⚠️ 같은 API라도 **오퍼레이션이 다르면 별도 활용신청**(예: `RTMSDataSvcAptTrade`(기본) vs `...Dev`(상세), 매매 vs 전월세, `ArpltnInforInqireSvc` vs `MsrstnInfoInqireSvc`). 미승인 시 **403 Forbidden(평문)**.
- **카카오**: REST 키(`KAKAO_REST_KEY`, 서버). 지도 JS키(`NEXT_PUBLIC_KAKAO_JS_KEY`, `web/.env.local`)는 별개 + 콘솔에 `localhost:3000` 도메인 등록 필요.
- **SGIS**: sgis.kostat.go.kr 서비스ID+보안Key → 인증토큰(4h) 발급 후 사용. adm_cd가 법정동코드와 **다름**(강남구=SGIS 11230).

---

## 2. 파이프라인 스크립트 & 산출물 (`poc/`)

```
fetch_trades.py      RTMSDataSvcAptTrade → data/trades_raw.csv(6mo) / trades_5y.csv(60mo)
aggregate_prices.py  → data/prices_by_dong.csv (동별 84㎡ 중앙값, 전체 동)
value_trend.py       trades_5y → data/value_trend.json (동별 상승률·시계열)
supply.py            부동산원 → data/supply.json (시군구별 입주물량)
air.py               에어코리아 → data/air.json (시군구별 PM)
population.py        SGIS → data/population.json (시군구별 인구통계)
export_snapshot.py   prices + 카카오보강 + trend/supply/air + 단지 → web/public/data/neighborhoods.json
region_codes.py      수도권 시군구 법정동코드 82개 (서울25/인천10/경기47)
refresh_all.py       ⚡ 위 전체를 순서대로 원클릭 실행
```

- **카카오 보강 캐시**: `data/_enrich_cache.csv` (동별 좌표·역·인프라·학군). 재실행 시 카카오 콜 0. `--fresh-kakao` 로 무효화.
- `data/` 는 .gitignore (재현 가능). `web/public/data/neighborhoods.json` 만 커밋.

---

## 3. 갱신 절차

```bash
cd ~/Workspace/house-finder/poc
./.venv/bin/python refresh_all.py                  # 빠른 갱신(6mo·공급·대기질·스냅샷) ~7분
./.venv/bin/python refresh_all.py --full           # +5년 실거래 재수집(상승률 갱신) ~50분
./.venv/bin/python refresh_all.py --full --fresh-kakao   # 완전 최신(카카오 POI까지) ~50분+
```

### "최신" 의미 (소스별)
| 데이터 | 기본 refresh_all | 완전최신 |
|---|---|---|
| 가격·단지 | 최근 6개월 새로 | OK |
| 상승률(5년) | **기존 재사용** | `--full` |
| 역·인프라·학군(카카오) | **캐시 재사용** | `--fresh-kakao` |
| 입주물량 | 최신(반기 갱신) | OK |
| 대기질 | 실행 순간 실시간 | OK |

- ⚠️ **실거래는 신고 기준**(계약 후 최대 30일 내 신고) — "어제 거래"는 아직 안 들어올 수 있음(국토부 특성).
- 권장: 평소 `refresh_all.py`, 분기 1회 `--full --fresh-kakao`.

---

## 4. 알려진 한계 / 주의

- **상승률 극단값**: 동 단위 중앙값이라 재건축·신축 입주로 84㎡ 표본이 구축→신축 교체되면 +100% 이상으로 과대(예: 군포 금정동). 대형 거래 동네는 신뢰도 높음. 참고용.
- **대기질**: 실시간 측정값 스냅샷(실행 순간) + 시군구 평균. 영구지표 아님. 측정소 없는 시군구는 표시 안 됨.
- **입주물량/대기질/인구**: 시군구 단위 → 같은 시군구 동들은 동일값(서울은 구 단위라 구별됨, 경기 일반구도 구별).
- **화성특례시**: 2025 일반구(남양·봉담·병점·동탄) 분리로 옛 41590 폐기 → region_codes 4개 구 코드 사용. (유사 행정개편 시 코드 재확인 필요)
- **지오코딩 폴백**: 읍/면/리는 '시 구 읍 리'가 겹쳐 실패 → `geocode_dong` 이 구 제거 폴백 시도.

---

## 5. 남은 작업 (TODO)

### 데이터
- [x] ~~👥 SGIS 인구 연동~~ ✅ `population.py` (SGIS 시도코드 서울11/인천23/경기31, 법정동과 다름 주의)
- [x] ~~👑 동별 대장 아파트~~ ✅ 단지 실거래 최고가 (모달 표시)
- [ ] 💧 전세가율 — 전월세 실거래(`RTMSDataSvcAptRent`) **활용신청** 후 연동.
- [ ] 🏢 단지 세대수·연식 — 공동주택 단지정보 API → 대장아파트·환금성.
- [ ] (보류) 치안(인구보정 필요), 정비사업 호재(공식 API 없음).

### 운영/배포
- [ ] Vercel 배포(실 URL) + 카카오 도메인 등록.
- [ ] GitHub Actions cron 자동 갱신(현재 수동 refresh_all).
- [ ] Supabase 적재(정적 JSON → DB).

### 데이터 품질
- [ ] 상승률 신축 교체 효과 보정(동일단지 추적 등).
- [ ] 대기질 기간 평균(현재 실시간 스냅샷 → 월/3개월 평균).
