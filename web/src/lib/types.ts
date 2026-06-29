// 데이터 계약(contract/neighborhoods.schema.json)과 1:1 대응하는 타입.
// 목업이든 실제 배치든 이 모양을 지킨다.

export type AxisKey = "value" | "transit" | "infra" | "edu";

export const AXIS_KEYS: AxisKey[] = ["value", "transit", "infra", "edu"];

export interface Axis {
  percentile: number; // 0~100 (수도권 분포 기준)
  // raw 값: 숫자(단가/거리/카운트), 문자열(역명), 배열(호선 목록) 혼재
  raw: Record<string, number | string | string[] | null>;
}

export interface ComplexTrade {
  ym: string; // "2026-06"
  area_m2: number;
  price_manwon: number;
  floor: number | null;
}

export interface Complex {
  name: string;
  n_deals: number;
  median_manwon: number;
  recent: ComplexTrade[];
}

export interface Trend {
  growth_1y: number | null; // 1년 상승률 % (㎡당 단가 중앙값 기준)
  growth_3y: number | null;
  growth_5y: number | null;
  peak_ratio: number; // 현재가 / 전고점 * 100
  series: number[]; // 6개월 버킷 ㎡당 단가(스파크라인)
  vol_recent: number; // 최근 12개월 거래량
  vol_prev: number; // 직전 12개월 거래량
}

export interface Supply {
  units_24m: number; // 향후 24개월 입주예정 세대수
  units_12m: number;
  n: number; // 단지 수
}

export interface Air {
  pm10: number; // 시군구 최근 평균 PM10 (㎍/㎥)
  pm25: number; // PM2.5
  n: number; // 측정소 수
}

export interface Population {
  pop: number; // 총인구
  avg_age: number | null; // 평균연령
  household_size: number | null; // 평균 가구원수
  density: number | null; // 인구밀도(명/㎢)
  families: number; // 세대수
}

export interface Neighborhood {
  id: string;
  sido: string;
  sigungu: string;
  region: string; // 표시용 "서울 강남구"
  dong: string;
  lawd_cd: string;
  centroid: { lat: number; lng: number };
  price: {
    median_total_manwon: number; // 84㎡ 중앙값 총액
    median_per_m2_manwon: number;
    n_deals: number;
  };
  axes: Record<AxisKey, Axis>;
  complexes?: Complex[]; // 동네 내 단지 + 최근 실거래 (84㎡대)
  trend?: Trend | null; // 시세 추이(상승률) — value_trend
  supply?: Supply | null; // 미래 공급(입주예정물량, 시군구 단위)
  air?: Air | null; // 대기질(미세먼지, 시군구 최근 평균)
  population?: Population | null; // 인구(SGIS, 시군구 단위)
}

export interface Snapshot {
  schema_version: string;
  generated_at: string;
  source: string;
  area_band_m2: [number, number];
  axes: AxisKey[];
  neighborhoods: Neighborhood[];
}

export type Weights = Record<AxisKey, number>;

export const AXIS_META: Record<
  AxisKey,
  { label: string; emoji: string; short: string }
> = {
  value: { label: "가성비", emoji: "💰", short: "값" },
  transit: { label: "교통", emoji: "🚇", short: "교통" },
  infra: { label: "인프라", emoji: "🏙️", short: "인프라" },
  edu: { label: "학군", emoji: "🏫", short: "학군" },
};
