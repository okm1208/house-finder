# 데이터 계약 (Processed Snapshot Contract)

배치(Python)가 만들어 저장하고, 웹이 읽는 **단 하나의 인터페이스**.
목업이든 실제 공공데이터든 **이 모양만 지키면** 웹 코드는 바뀌지 않는다.

- 산출물: `neighborhoods.json` (배치가 하루 1회 갱신 → Supabase/정적 파일)
- 웹은 이 파일만 read. 외부 API를 직접 호출하지 않는다.
- 점수는 **백분위(0~100)** 로 사전 계산되어 저장된다. 사용자의 가중치 조절은
  프론트에서 이 백분위들을 가중합산하는 것으로 끝나 추가 조회가 필요 없다.

## 스키마 (`neighborhoods.schema.json`)

```jsonc
{
  "schema_version": "1.0.0",
  "generated_at": "2026-06-20T04:00:00Z",
  "source": "mock",            // "mock" | "molit+kakao"
  "area_band_m2": [80, 90],     // 집계에 쓴 전용면적 밴드 (국민평형 84㎡대)
  "axes": ["value", "transit", "infra"],
  "neighborhoods": [
    {
      "id": "11680-daechi",
      "sido": "서울특별시",
      "sigungu": "강남구",
      "region": "서울 강남구",     // 표시용
      "dong": "대치동",
      "lawd_cd": "11680",
      "centroid": { "lat": 37.4994, "lng": 127.0628 },
      "price": {
        "median_total_manwon": 270000,   // 84㎡ 매매 중앙값(만원) — 예산 필터 기준
        "median_per_m2_manwon": 3214,    // ㎡당 단가(만원)
        "n_deals": 38                    // 표본 거래건수(신뢰도)
      },
      "axes": {
        "value":   { "percentile": 8,  "raw": { "per_m2_manwon": 3214 } },
        "transit": { "percentile": 96, "raw": { "nearest_subway_m": 320, "lines_within_1km": 4 } },
        "infra":   { "percentile": 91, "raw": { "hospital": 42, "mart": 9, "cafe": 130, "park": 5 } }
      }
    }
  ]
}
```

### 축(axis) 정의
| key | 의미 | 백분위 높음 = |
|---|---|---|
| `value` | 가성비 | ㎡당 단가가 **쌀수록** 높음 |
| `transit` | 교통(지하철 접근성) | 역이 **가깝고** 노선 많을수록 높음 |
| `infra` | 생활 인프라 | 병원·마트·카페·공원 밀집할수록 높음 |

> `percentile`은 수도권 전체 동네 분포 기준 0~100. `raw`는 카드에 보여줄 원시값.

## 교체 지점
- **지금**: `poc/gen_mock.py` 가 이 파일을 생성.
- **나중**: `aggregate_prices.py` + 인프라/교통 집계가 **같은 스키마**로 출력 → 웹 무수정.
