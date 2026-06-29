"use client";

import { AXIS_KEYS, AXIS_META, type Weights } from "@/lib/types";
import { formatEok, scoreColor } from "@/lib/scoring";
import { RangeSlider } from "./RangeSlider";
import { EokInput } from "./EokInput";

export const SLIDER_MIN = 10000; // 1억
export const SLIDER_MAX = 600000; // 60억

const BUDGET_PRESETS: { label: string; lo: number; hi: number }[] = [
  { label: "~4억", lo: SLIDER_MIN, hi: 40000 },
  { label: "4~6억", lo: 40000, hi: 60000 },
  { label: "6~9억", lo: 60000, hi: 90000 },
  { label: "9~15억", lo: 90000, hi: 150000 },
  { label: "15억~", lo: 150000, hi: SLIDER_MAX },
];

const WEIGHT_PRESETS: { label: string; w: Weights }[] = [
  { label: "균형", w: { value: 25, transit: 25, infra: 25, edu: 25 } },
  { label: "가성비", w: { value: 55, transit: 15, infra: 15, edu: 15 } },
  { label: "교통", w: { value: 15, transit: 55, infra: 15, edu: 15 } },
  { label: "인프라", w: { value: 15, transit: 15, infra: 55, edu: 15 } },
  { label: "학군", w: { value: 15, transit: 15, infra: 15, edu: 55 } },
];

const SIDO_SHORT: Record<string, string> = {
  서울특별시: "서울",
  경기도: "경기",
  인천광역시: "인천",
};

export function Controls({
  budgetMin,
  budgetMax,
  setBudget,
  weights,
  setWeights,
  sidoOptions,
  sidos,
  setSidos,
  sigunguOptions,
  sigungu,
  setSigungu,
  onReset,
}: {
  budgetMin: number;
  budgetMax: number;
  setBudget: (lo: number, hi: number) => void;
  weights: Weights;
  setWeights: (w: Weights) => void;
  sidoOptions: string[];
  sidos: string[];
  setSidos: (s: string[]) => void;
  sigunguOptions: string[];
  sigungu: string[];
  setSigungu: (s: string[]) => void;
  onReset: () => void;
}) {
  const total = weights.value + weights.transit + weights.infra || 1;

  const toggleSido = (s: string) => {
    const next = sidos.includes(s)
      ? sidos.filter((x) => x !== s)
      : [...sidos, s];
    setSidos(next);
    setSigungu([]); // 시도 변경 시 시군구 선택 초기화
  };

  const toggleSigungu = (sg: string) => {
    setSigungu(
      sigungu.includes(sg)
        ? sigungu.filter((x) => x !== sg)
        : [...sigungu, sg],
    );
  };

  return (
    <div className="glass rounded-2xl p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] text-ink-500">설정은 자동 저장돼요</span>
        <button
          onClick={onReset}
          className="rounded-full bg-ink-800 px-2.5 py-1 text-[11px] text-ink-300 transition hover:bg-ink-700"
        >
          초기화
        </button>
      </div>

      {/* 지역 */}
      <div>
        <label className="text-sm font-semibold text-ink-200">지역</label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {sidoOptions.map((s) => {
            const active = sidos.length === 0 || sidos.includes(s);
            return (
              <button
                key={s}
                onClick={() => toggleSido(s)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-brand-500 text-white"
                    : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                }`}
              >
                {SIDO_SHORT[s] ?? s}
              </button>
            );
          })}
        </div>
        <div className="mt-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] text-ink-400">
              {sigungu.length > 0
                ? `시군구 ${sigungu.length}곳 선택`
                : `전체 시군구 (${sigunguOptions.length})`}
            </span>
            {sigungu.length > 0 && (
              <button
                onClick={() => setSigungu([])}
                className="text-[11px] text-ink-500 transition hover:text-ink-300"
              >
                선택 해제
              </button>
            )}
          </div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {sigunguOptions.map((sg) => {
              const active = sigungu.includes(sg);
              return (
                <button
                  key={sg}
                  onClick={() => toggleSigungu(sg)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-brand-500 text-white"
                      : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                  }`}
                >
                  {sg}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="my-5 h-px bg-white/5" />

      {/* 예산 범위 */}
      <div>
        <div className="flex items-end justify-between">
          <label className="text-sm font-semibold text-ink-200">매매 예산</label>
          <span className="text-sm font-bold text-accent-400 tabular-nums">
            {formatEok(budgetMin)}
            <span className="mx-1 text-xs font-normal text-ink-400">~</span>
            {formatEok(budgetMax)}
          </span>
        </div>
        <div className="mt-4 px-0.5">
          <RangeSlider
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={5000}
            low={budgetMin}
            high={budgetMax}
            onChange={setBudget}
          />
        </div>
        {/* 직접 입력 (억 단위) — Enter/포커스아웃 때 반영 */}
        <div className="mt-3 flex items-center gap-2">
          <EokInput
            valueManwon={budgetMin}
            ariaLabel="최소 예산(억)"
            onCommit={(m) =>
              setBudget(Math.min(Math.max(m, SLIDER_MIN), budgetMax), budgetMax)
            }
          />
          <span className="text-ink-400">~</span>
          <EokInput
            valueManwon={budgetMax}
            ariaLabel="최대 예산(억)"
            onCommit={(m) =>
              setBudget(budgetMin, Math.max(Math.min(m, SLIDER_MAX), budgetMin))
            }
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {BUDGET_PRESETS.map((b) => {
            const active = budgetMin === b.lo && budgetMax === b.hi;
            return (
              <button
                key={b.label}
                onClick={() => setBudget(b.lo, b.hi)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-brand-500 text-white"
                    : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                }`}
              >
                {b.label}
              </button>
            );
          })}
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
            const active = AXIS_KEYS.every((k) => p.w[k] === weights[k]);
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
          {AXIS_KEYS.map((axis) => {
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
