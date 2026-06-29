# 🔄 데이터 수동 갱신 메뉴얼

웹이 읽는 `web/public/data/neighborhoods.json` 스냅샷을 **수동으로** 다시 만드는 절차.
(자동화(GitHub Actions cron)는 나중에. 지금은 사람이 직접 돌린다.)

> 핵심 구조: 배치 스크립트가 **가공 스냅샷**을 만들고 → 웹은 그 JSON만 read.
> 데이터를 갱신해도 **웹 코드는 건드리지 않는다.**

---

## 무엇이 얼마나 자주 변하나 (갱신 주기)

| 데이터 | 변화 속도 | 권장 주기 | 카카오 콜 |
|---|---|---|---|
| 💰 실거래가 | 신고가 매일 누적(계약일+30일 신고기한) | **주 1회** | 0 (캐시 재사용) |
| 🚇 역거리 · 🏙️ 인프라 POI | 거의 안 변함 | **분기 1회** | 수천 콜 (비쌈) |

→ 평소엔 **A. 가격만 갱신**(빠르고 공짜). 가끔 **B. 역·인프라까지 갱신**.

---

## 사전 준비 (최초 1회)

```bash
cd ~/Workspace/house-finder/poc
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
cp .env.example .env     # DATA_GO_KR_KEY, KAKAO_REST_KEY 입력
```

> ⚠️ 실거래가 API는 **기본자료**(`RTMSDataSvcAptTrade`)를 활용신청해야 한다.
> 상세자료(`...AptTradeDev`)는 별도 오퍼레이션이라 키가 있어도 403이 난다.
> (필터용 해제여부·거래유형 필드는 기본자료에 다 들어있어 기본자료로 충분.)

---

## ⚡ 원클릭 전체 갱신 (refresh_all.py)

모든 소스를 한 번에 갱신 (fetch→aggregate→value_trend→supply→air→export):

```bash
cd ~/Workspace/house-finder/poc
./.venv/bin/python refresh_all.py          # 빠른 갱신(6개월·공급·대기질·스냅샷, 5년데이터 재사용) ~7분
./.venv/bin/python refresh_all.py --full   # 5년 실거래까지 재수집(상승률 갱신) ~50분
./.venv/bin/python refresh_all.py --fresh-kakao  # + 카카오 캐시 무효화(역·인프라·학군 재수집)
```

- 공급(supply)·대기질(air)·상승률(value_trend)은 실패해도 나머지를 막지 않음(이전 산출물 유지)
- 아래는 단계별 수동 절차(개별 디버깅용).

---

## A. 가격만 갱신 (주간 — 카카오 콜 0, ~5분)

실거래가만 새로 받아 스냅샷을 다시 만든다. 역·인프라는 캐시(`data/_enrich_cache.csv`)를 그대로 재사용.

```bash
cd ~/Workspace/house-finder/poc

# 1) 실거래가 최근 6개월 수집  → data/trades_raw.csv  (~12만건, 79시군구×6개월)
./.venv/bin/python fetch_trades.py --months 6

# 2) 동별 가격 집계           → data/prices_by_dong.csv  (전체 동)
#    --budget 은 콘솔 미리보기용 필터일 뿐, CSV엔 항상 전체 동이 저장됨
./.venv/bin/python aggregate_prices.py --budget 50000

# 3) 스냅샷 생성             → web/public/data/neighborhoods.json
#    캐시가 있으면 카카오 호출 없이 가격만 새로 반영
./.venv/bin/python export_snapshot.py
```

끝나면 콘솔에 `✅ N개 동네 → .../neighborhoods.json` + 시세 범위가 찍힌다.

---

## B. 역·인프라까지 갱신 (분기 — 카카오 수천 콜, ~10분)

지하철 신규 개통이나 상권 변화를 반영하고 싶을 때만. 캐시를 비우고 다시 보강한다.

```bash
cd ~/Workspace/house-finder/poc
rm -f data/_enrich_cache.csv        # 캐시 무효화 → 좌표·역·POI 재수집
./.venv/bin/python fetch_trades.py --months 6
./.venv/bin/python aggregate_prices.py --budget 50000
./.venv/bin/python export_snapshot.py    # 동당 6콜(좌표+역+인프라4) 재수집
```

> 중간에 끊겨도 안전: 성공한 동은 캐시에 쌓여 다음 실행 때 건너뛴다.

---

## 갱신 결과 확인 + 웹 반영

```bash
# 스냅샷 메타 확인
./.venv/bin/python -c "import json; d=json.load(open('../web/public/data/neighborhoods.json')); \
print(d['source'], d['generated_at'], len(d['neighborhoods']),'개 동네')"

# 로컬 웹으로 눈으로 확인
cd ../web && npm run dev      # http://localhost:3000
```

배포는 지금 수동: `neighborhoods.json` 변경을 커밋/푸시하면 (Vercel 연결 후) 자동 재배포된다.

---

## 파일 관리 규칙 (git)

| 파일 | git | 이유 |
|---|---|---|
| `data/trades_raw.csv` | ❌ ignore | 재현 가능(API로 언제든 다시 받음) |
| `data/prices_by_dong.csv` | ❌ ignore | 중간 산출물 |
| `data/_enrich_cache.csv` | ❌ ignore (현재) | `poc/data/` 가 gitignore 대상. **로컬에 남아 재사용**되므로 단일 PC 수동 운영엔 충분 |
| `web/public/data/neighborhoods.json` | ✅ 커밋 | 웹이 읽는 단일 진실 (`generated_at` 내장) |

> 💡 나중에 CI(GitHub Actions)나 다른 PC에서도 돌릴 거면, 카카오 수천 콜을 아끼려 캐시를
> 영속화하는 게 좋다. 그때 `_enrich_cache.csv` 를 `poc/data/` 밖(예: `poc/cache/`)으로 옮기고
> `.gitignore` 에 예외(`!poc/cache/enrich.csv`)를 추가하면 커밋할 수 있다. 지금(수동·단일 PC)은 불필요.

---

## 산출물 흐름 한눈에

```
fetch_trades.py   →  data/trades_raw.csv        (원본 실거래, ignore)
aggregate_prices  →  data/prices_by_dong.csv    (동별 집계, 전체)
export_snapshot   →  web/public/data/neighborhoods.json   ← 웹이 읽는 것
        └ data/_enrich_cache.csv  (카카오 좌표·역·POI 캐시, 재사용)
```

## 자주 겪는 문제

- **403 Forbidden**: 상세(`...Dev`) 엔드포인트 호출 또는 미승인 키. 기본자료 승인 + `fetch_trades.py`가 `RTMSDataSvcAptTrade`를 호출하는지 확인.
- **수집 0건**: 키 미승인/오타, 또는 네트워크. `.env`의 `DATA_GO_KR_KEY` 확인.
- **좌표 실패로 일부 동 누락**: 리(里) 단위 등 카카오 지오코딩 실패. 캐시에 안 쌓이고 스냅샷에서 빠짐(소수). 치명적이지 않음.
