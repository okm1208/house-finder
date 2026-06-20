import type { AxisKey, Neighborhood, Weights } from "./types";

// 가중 종합점수: 사용자의 가중치로 축 백분위를 가중평균(0~100).
export function compositeScore(n: Neighborhood, w: Weights): number {
  const total = w.value + w.transit + w.infra;
  if (total === 0) return 0;
  const s =
    n.axes.value.percentile * w.value +
    n.axes.transit.percentile * w.transit +
    n.axes.infra.percentile * w.infra;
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
  const axes: AxisKey[] = ["value", "transit", "infra"];
  const pros: Highlight[] = [];
  const cons: Highlight[] = [];
  for (const axis of axes) {
    const p = n.axes[axis].percentile;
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

// 예산(만원) 필터 + 가중 종합점수로 정렬 + 순위 부여.
export function rankNeighborhoods(
  list: Neighborhood[],
  budgetManwon: number,
  w: Weights,
): Ranked[] {
  return list
    .filter((n) => n.price.median_total_manwon <= budgetManwon)
    .map((n) => ({ n, score: compositeScore(n, w) }))
    .sort((a, b) => b.score - a.score || a.n.price.median_total_manwon - b.n.price.median_total_manwon)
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
