"use client";

import { AXIS_META, type AxisKey, type Weights } from "@/lib/types";
import { formatEok, scoreColor } from "@/lib/scoring";

const BUDGET_PRESETS = [40000, 50000, 70000, 100000, 150000];
const WEIGHT_PRESETS: { label: string; w: Weights }[] = [
  { label: "균형", w: { value: 34, transit: 33, infra: 33 } },
  { label: "가성비 중시", w: { value: 60, transit: 20, infra: 20 } },
  { label: "교통 중시", w: { value: 20, transit: 60, infra: 20 } },
  { label: "인프라 중시", w: { value: 20, transit: 20, infra: 60 } },
];

export function Controls({
  budget,
  setBudget,
  weights,
  setWeights,
}: {
  budget: number;
  setBudget: (v: number) => void;
  weights: Weights;
  setWeights: (w: Weights) => void;
}) {
  const total = weights.value + weights.transit + weights.infra || 1;

  return (
    <div className="glass rounded-2xl p-5 sm:p-6">
      {/* 예산 */}
      <div>
        <div className="flex items-end justify-between">
          <label className="text-sm font-semibold text-ink-200">
            매매 예산
          </label>
          <span className="text-2xl font-bold text-accent-400 tabular-nums">
            {formatEok(budget)}
            <span className="ml-1 text-xs font-normal text-ink-400">이하</span>
          </span>
        </div>
        <input
          type="range"
          min={30000}
          max={400000}
          step={5000}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value))}
          className="mt-3 w-full"
        />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {BUDGET_PRESETS.map((b) => (
            <button
              key={b}
              onClick={() => setBudget(b)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                budget === b
                  ? "bg-brand-500 text-white"
                  : "bg-ink-800 text-ink-300 hover:bg-ink-700"
              }`}
            >
              {formatEok(b)}
            </button>
          ))}
        </div>
      </div>

      <div className="my-5 h-px bg-white/5" />

      {/* 가중치 */}
      <div>
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-ink-200">
            나에게 중요한 것
          </label>
          <span className="text-[11px] text-ink-400">슬라이더로 점수 재계산</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {WEIGHT_PRESETS.map((p) => {
            const active =
              p.w.value === weights.value &&
              p.w.transit === weights.transit &&
              p.w.infra === weights.infra;
            return (
              <button
                key={p.label}
                onClick={() => setWeights(p.w)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-brand-500 text-white"
                    : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-4">
          {(["value", "transit", "infra"] as AxisKey[]).map((axis) => {
            const pct = Math.round((weights[axis] / total) * 100);
            return (
              <div key={axis}>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-ink-200">
                    <span>{AXIS_META[axis].emoji}</span>
                    {AXIS_META[axis].label}
                  </span>
                  <span
                    className="tabular-nums font-semibold"
                    style={{ color: scoreColor(pct + 30) }}
                  >
                    {pct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={weights[axis]}
                  onChange={(e) =>
                    setWeights({ ...weights, [axis]: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
