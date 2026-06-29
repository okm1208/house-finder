"use client";

import { useEffect } from "react";
import { AXIS_KEYS, AXIS_META } from "@/lib/types";
import { type Ranked, scoreColor, formatEok } from "@/lib/scoring";
import { CopyButton } from "./CopyButton";
import { comparisonMarkdown } from "@/lib/notionExport";

type Dir = "high" | "low" | "none"; // 높을수록/낮을수록 좋음 / 비교안함

export function ComparisonModal({
  items,
  onClose,
  onRemove,
}: {
  items: Ranked[];
  onClose: () => void;
  onRemove: (id: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const cols = `84px repeat(${items.length}, minmax(90px, 1fr))`;

  // 최고/최저 인덱스 (유효값만)
  const extremes = (vals: (number | null)[], dir: Dir) => {
    if (dir === "none") return { best: -1, worst: -1 };
    const idxs = vals.map((v, i) => [v, i] as const).filter(([v]) => v != null) as [number, number][];
    if (idxs.length < 2) return { best: -1, worst: -1 };
    const sorted = [...idxs].sort((a, b) => a[0] - b[0]); // 오름차순
    const lowI = sorted[0][1];
    const highI = sorted[sorted.length - 1][1];
    return dir === "high" ? { best: highI, worst: lowI } : { best: lowI, worst: highI };
  };

  const Row = ({
    label,
    vals,
    render,
    dir = "high",
    bar = false,
  }: {
    label: string;
    vals: (number | null)[];
    render: (i: number) => React.ReactNode;
    dir?: Dir;
    bar?: boolean;
  }) => {
    const { best, worst } = extremes(vals, dir);
    return (
      <>
        <div className="flex items-center bg-ink-900/40 px-2 py-2 text-[11px] font-medium text-ink-400">
          {label}
        </div>
        {items.map((_, i) => {
          const isBest = i === best;
          const isWorst = i === worst;
          return (
            <div
              key={i}
              className={`flex flex-col items-center justify-center gap-1 px-1.5 py-2 text-center text-sm tabular-nums ${
                isBest ? "bg-emerald-500/10" : isWorst ? "bg-rose-500/5" : ""
              }`}
            >
              <span
                className={isBest ? "font-bold" : ""}
                style={{ color: isBest ? "#34d8c4" : isWorst ? "#fb7185" : "#d6dae8" }}
              >
                {render(i)}
              </span>
              {bar && vals[i] != null && (
                <span className="h-1 w-full max-w-[60px] overflow-hidden rounded-full bg-ink-800">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${vals[i]}%`, background: scoreColor(vals[i] as number) }}
                  />
                </span>
              )}
            </div>
          );
        })}
      </>
    );
  };

  const pyeong = (m: number) => Math.round((m * 3.305785) / 100) / 10;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass float-in max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            동네 비교{" "}
            <span className="text-xs font-normal text-ink-400">
              초록=가장 좋음 · 빨강=가장 아쉬움
            </span>
          </h2>
          <div className="flex items-center gap-1.5">
            <CopyButton getText={() => comparisonMarkdown(items)} label="비교표 복사" />
            <button
              onClick={onClose}
              className="rounded-full bg-ink-800 px-2.5 py-1 text-sm text-ink-300 hover:bg-ink-700"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
        <div
          className="grid items-stretch gap-px overflow-hidden rounded-xl bg-white/5"
          style={{ gridTemplateColumns: cols }}
        >
          {/* 헤더 */}
          <div className="bg-ink-900/40" />
          {items.map((r) => (
            <div key={r.n.id} className="relative bg-ink-900/40 px-2 py-2 text-center">
              <button
                onClick={() => onRemove(r.n.id)}
                className="absolute right-1 top-1 text-[10px] text-ink-500 hover:text-rose-300"
                title="비교에서 빼기"
              >
                ✕
              </button>
              <div className="text-[10px] text-ink-500">{r.n.region}</div>
              <div className="truncate text-sm font-bold text-white">{r.n.dong}</div>
            </div>
          ))}

          <Row label="종합점수" dir="high" vals={items.map((r) => r.score)} render={(i) => Math.round(items[i].score)} />
          <Row label="매매가" dir="low" vals={items.map((r) => r.n.price.median_total_manwon)} render={(i) => formatEok(items[i].n.price.median_total_manwon)} />
          <Row label="평당가" dir="low" vals={items.map((r) => r.n.price.median_per_m2_manwon)} render={(i) => `${pyeong(items[i].n.price.median_per_m2_manwon)}억`} />
          <Row label="표본(거래)" dir="high" vals={items.map((r) => r.n.price.n_deals)} render={(i) => `${items[i].n.price.n_deals}건`} />

          <Row
            label="📈 3년상승률"
            dir="high"
            vals={items.map((r) => r.n.trend?.growth_3y ?? null)}
            render={(i) => {
              const g = items[i].n.trend?.growth_3y;
              return g == null ? "—" : `${g >= 0 ? "+" : ""}${g}%`;
            }}
          />
          <Row
            label="🏔 전고점대비"
            dir="high"
            vals={items.map((r) => r.n.trend?.peak_ratio ?? null)}
            render={(i) => (items[i].n.trend ? `${items[i].n.trend!.peak_ratio}%` : "—")}
          />

          {AXIS_KEYS.map((axis) => (
            <Row
              key={axis}
              label={`${AXIS_META[axis].emoji} ${AXIS_META[axis].label}`}
              dir="high"
              bar
              vals={items.map((r) => r.n.axes[axis]?.percentile ?? null)}
              render={(i) => Math.round(items[i].n.axes[axis]?.percentile ?? 0)}
            />
          ))}

          <Row
            label="🚇 역거리"
            dir="low"
            vals={items.map((r) => Number(r.n.axes.transit?.raw.nearest_subway_m ?? null))}
            render={(i) => {
              const raw = items[i].n.axes.transit?.raw ?? {};
              return (
                <span className="text-[11px]">
                  {String(raw.nearest_station ?? "")}
                  <br />
                  {String(raw.nearest_subway_m ?? "")}m
                </span>
              );
            }}
          />
          <Row
            label="🌫️ 미세먼지"
            dir="low"
            vals={items.map((r) => r.n.air?.pm25 ?? null)}
            render={(i) => (items[i].n.air ? `PM2.5 ${items[i].n.air!.pm25}` : "—")}
          />
          <Row
            label="🏗️ 입주물량"
            dir="low"
            vals={items.map((r) => r.n.supply?.units_24m ?? null)}
            render={(i) =>
              items[i].n.supply ? `${(items[i].n.supply!.units_24m / 1000).toFixed(1)}천` : "—"
            }
          />
          <Row
            label="👥 평균연령"
            dir="none"
            vals={items.map((r) => r.n.population?.avg_age ?? null)}
            render={(i) => (items[i].n.population?.avg_age != null ? `${items[i].n.population!.avg_age}세` : "—")}
          />
          <Row
            label="👨‍👩‍👧 가구원수"
            dir="high"
            vals={items.map((r) => r.n.population?.household_size ?? null)}
            render={(i) => (items[i].n.population?.household_size != null ? `${items[i].n.population!.household_size}명` : "—")}
          />
          <Row
            label="🏢 대표단지"
            dir="none"
            vals={items.map(() => null)}
            render={(i) => {
              const c = items[i].n.complexes?.[0];
              return c ? (
                <span className="text-[11px] text-ink-300">
                  {c.name}
                  <br />
                  {formatEok(c.median_manwon)}
                </span>
              ) : (
                "—"
              );
            }}
          />
        </div>
        </div>
        <p className="mt-3 text-center text-[10px] text-ink-500">
          매매가·평당가·역거리·미세먼지·입주물량은 낮을수록, 나머지는 높을수록 초록
        </p>
      </div>
    </div>
  );
}
