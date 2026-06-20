import { AXIS_META, type Weights } from "@/lib/types";
import { type Ranked, formatEok, highlights } from "@/lib/scoring";
import { ScoreRing } from "./ScoreRing";
import { AxisBar } from "./AxisBar";

const RANK_ACCENT: Record<number, string> = {
  1: "from-amber-300/30 to-amber-500/5 ring-amber-300/40",
  2: "from-ink-200/20 to-ink-400/5 ring-ink-200/30",
  3: "from-orange-400/25 to-orange-600/5 ring-orange-400/30",
};

export function NeighborhoodCard({
  ranked,
  weights,
  index,
}: {
  ranked: Ranked;
  weights: Weights;
  index: number;
}) {
  const { n, score, rank } = ranked;
  const { pros, cons } = highlights(n);
  const accent = RANK_ACCENT[rank];

  return (
    <article
      className="glass float-in group relative overflow-hidden rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-1"
      style={{ animationDelay: `${Math.min(index, 12) * 35}ms` }}
    >
      {accent && (
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent} ring-1`}
        />
      )}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${
                rank <= 3 ? "bg-white/90 text-ink-900" : "bg-ink-800 text-ink-300"
              }`}
            >
              {rank}
            </span>
            <span className="text-xs font-medium text-ink-400">{n.region}</span>
          </div>
          <h3 className="mt-1 truncate text-xl font-bold text-white">
            {n.dong}
          </h3>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg font-semibold text-accent-400">
              {formatEok(n.price.median_total_manwon)}
            </span>
            <span className="text-[11px] text-ink-400">
              84㎡ · {n.price.n_deals}건
            </span>
          </div>
        </div>
        <ScoreRing score={score} />
      </div>

      <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["value", "transit", "infra"] as const).map((axis) => (
          <AxisBar key={axis} axis={axis} n={n} weight={weights[axis]} />
        ))}
      </div>

      {(pros.length > 0 || cons.length > 0) && (
        <div className="relative mt-4 flex flex-wrap gap-1.5">
          {pros.map((h) => (
            <span
              key={h.axis}
              className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/20"
            >
              {AXIS_META[h.axis].emoji} {AXIS_META[h.axis].label} 상위{" "}
              {Math.round(100 - h.percentile)}% 👍
            </span>
          ))}
          {cons.map((h) => (
            <span
              key={h.axis}
              className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/20"
            >
              {AXIS_META[h.axis].emoji} {AXIS_META[h.axis].label} 하위{" "}
              {Math.round(h.percentile)}% 👎
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
