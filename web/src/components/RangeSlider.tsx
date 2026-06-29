"use client";

// 이중 손잡이(최소~최대) 범위 슬라이더. 두 개의 range input 을 겹쳐 구현.
// thumb 에만 pointer-events 를 주어 양쪽 손잡이를 각각 잡을 수 있게 한다(globals.css).
export function RangeSlider({
  min,
  max,
  step,
  low,
  high,
  onChange,
}: {
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
}) {
  const span = max - min || 1;
  const lp = ((low - min) / span) * 100;
  const hp = ((high - min) / span) * 100;

  return (
    <div className="dual-range relative h-5 w-full">
      <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-ink-700" />
      <div
        className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand-500"
        style={{ left: `${lp}%`, width: `${Math.max(0, hp - lp)}%` }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={low}
        onChange={(e) => onChange(Math.min(Number(e.target.value), high - step), high)}
        aria-label="최소 예산"
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={high}
        onChange={(e) => onChange(low, Math.max(Number(e.target.value), low + step))}
        aria-label="최대 예산"
      />
    </div>
  );
}
