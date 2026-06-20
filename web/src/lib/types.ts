// 데이터 계약(contract/neighborhoods.schema.json)과 1:1 대응하는 타입.
// 목업이든 실제 배치든 이 모양을 지킨다.

export type AxisKey = "value" | "transit" | "infra";

export interface Axis {
  percentile: number; // 0~100 (수도권 분포 기준)
  raw: Record<string, number>;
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
}

export interface Snapshot {
  schema_version: string;
  generated_at: string;
  source: string;
  area_band_m2: [number, number];
  axes: AxisKey[];
  neighborhoods: Neighborhood[];
}

export interface Weights {
  value: number;
  transit: number;
  infra: number;
}

export const AXIS_META: Record<
  AxisKey,
  { label: string; emoji: string; short: string }
> = {
  value: { label: "가성비", emoji: "💰", short: "값" },
  transit: { label: "교통", emoji: "🚇", short: "교통" },
  infra: { label: "인프라", emoji: "🏙️", short: "인프라" },
};
