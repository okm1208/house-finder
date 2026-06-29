import { AXIS_KEYS, type AxisKey, type Neighborhood, type Weights } from "./types";

// 가중 종합점수: 사용자의 가중치로 축 백분위를 가중평균(0~100).
export function compositeScore(n: Neighborhood, w: Weights): number {
  let total = 0;
  let s = 0;
  for (const k of AXIS_KEYS) {
    const wk = w[k] ?? 0;
    const pct = n.axes[k]?.percentile ?? 0;
    total += wk;
    s += pct * wk;
  }
  if (total === 0) return 0;
  return Math.round((s / total) * 10) / 10;
}

export interface Highlight {
  axis: AxisKey;
  percentile: number;
  kind: "pro" | "con";
}

// 장단점 자동 추출: 백분위 상위(>=70)=장점, 하위(<=30)=단점. 극단부터.
export function highlights(n: Neighborhood): {
  pros: Highlight[];
  cons: Highlight[];
} {
  const axes: AxisKey[] = AXIS_KEYS;
  const pros: Highlight[] = [];
  const cons: Highlight[] = [];
  for (const axis of axes) {
    const ax = n.axes[axis];
    if (!ax) continue;
    const p = ax.percentile;
    if (p >= 70) pros.push({ axis, percentile: p, kind: "pro" });
    else if (p <= 30) cons.push({ axis, percentile: p, kind: "con" });
  }
  pros.sort((a, b) => b.percentile - a.percentile);
  cons.sort((a, b) => a.percentile - b.percentile);
  return { pros, cons };
}

export interface Ranked {
  n: Neighborhood;
  score: number;
  rank: number;
}

export interface RankFilters {
  budgetMin: number; // 만원
  budgetMax: number; // 만원
  sidos?: string[]; // 선택된 시도(빈 배열/undefined = 전체)
  sigungu?: string[]; // 선택된 시군구(빈 배열/undefined = 전체)
}

// 예산·지역 필터 + (가성비·교통·인프라) 가중 종합점수로 정렬.
export function rankNeighborhoods(
  list: Neighborhood[],
  w: Weights,
  f: RankFilters,
): Ranked[] {
  return list
    .filter(
      (n) =>
        n.price.median_total_manwon >= f.budgetMin &&
        n.price.median_total_manwon <= f.budgetMax &&
        (!f.sidos?.length || f.sidos.includes(n.sido)) &&
        (!f.sigungu?.length || f.sigungu.includes(n.sigungu)),
    )
    .map((n) => ({ n, score: compositeScore(n, w) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.n.price.median_total_manwon - b.n.price.median_total_manwon,
    )
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

// 백분위 → 색상 토큰 (빨강→앰버→초록). UI 점수바/링에 사용.
export function scoreColor(p: number): string {
  // 0 → hsl(0,..) 빨강, 50 → 앰버, 100 → 초록
  const hue = Math.round((p / 100) * 130); // 0=red, 130=green
  return `hsl(${hue} 72% 45%)`;
}

// 억 단위 표기 ("5억 2,000")
export function formatEok(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rest = manwon % 10000;
  if (rest === 0) return `${eok}억`;
  return `${eok}억 ${rest.toLocaleString()}`;
}
