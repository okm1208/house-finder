import { AXIS_META, type AxisKey, type Neighborhood } from "@/lib/types";
import { scoreColor } from "@/lib/scoring";

function rawLabel(axis: AxisKey, n: Neighborhood): string {
  const r = n.axes[axis].raw;
  if (axis === "value") {
    const pyeong = Math.round((r.per_m2_manwon * 3.305785) / 100) / 10; // 평당(억)
    return `평당 ${pyeong}억`;
  }
  if (axis === "transit") {
    return `역 ${r.nearest_subway_m}m · ${r.lines_within_1km}개 노선`;
  }
  return `병원 ${r.hospital} · 카페 ${r.cafe} · 공원 ${r.park}`;
}

export function AxisBar({
  axis,
  n,
  weight,
}: {
  axis: AxisKey;
  n: Neighborhood;
  weight: number;
}) {
  const p = n.axes[axis].percentile;
  const meta = AXIS_META[axis];
  const color = scoreColor(p);
  const dim = weight === 0 ? "opacity-40" : "";

  return (
    <div className={`flex flex-col gap-1 ${dim}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1 font-medium text-ink-200">
          <span>{meta.emoji}</span>
          {meta.label}
        </span>
        <span className="tabular-nums font-semibold" style={{ color }}>
          {Math.round(p)}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
        <div
          className="bar-fill h-full rounded-full"
          style={{ width: `${p}%`, background: color }}
        />
      </div>
      <span className="text-[10px] text-ink-400">{rawLabel(axis, n)}</span>
    </div>
  );
}
