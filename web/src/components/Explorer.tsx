"use client";

import { useMemo, useState } from "react";
import type { Snapshot, Weights } from "@/lib/types";
import { rankNeighborhoods, formatEok } from "@/lib/scoring";
import { Controls } from "./Controls";
import { NeighborhoodCard } from "./NeighborhoodCard";

export function Explorer({ snapshot }: { snapshot: Snapshot }) {
  const [budget, setBudget] = useState(50000); // 5억
  const [weights, setWeights] = useState<Weights>({
    value: 34,
    transit: 33,
    infra: 33,
  });

  const ranked = useMemo(
    () => rankNeighborhoods(snapshot.neighborhoods, budget, weights),
    [snapshot.neighborhoods, budget, weights],
  );

  const cheapest = Math.min(
    ...snapshot.neighborhoods.map((n) => n.price.median_total_manwon),
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[340px_1fr] lg:items-start">
      {/* 좌측: 컨트롤 (데스크탑 sticky) */}
      <div className="lg:sticky lg:top-6">
        <Controls
          budget={budget}
          setBudget={setBudget}
          weights={weights}
          setWeights={setWeights}
        />
      </div>

      {/* 우측: 결과 */}
      <div>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-white">
            진입 가능 동네{" "}
            <span className="text-accent-400 tabular-nums">{ranked.length}</span>
            <span className="text-sm font-normal text-ink-400">곳</span>
          </h2>
          <span className="text-xs text-ink-400">
            가중 종합점수 순 · {formatEok(budget)} 이하
          </span>
        </div>

        {ranked.length === 0 ? (
          <div className="glass flex flex-col items-center gap-2 rounded-2xl py-16 text-center">
            <span className="text-3xl">🪧</span>
            <p className="font-semibold text-ink-200">
              이 예산으로 진입 가능한 동네가 없어요
            </p>
            <p className="text-sm text-ink-400">
              가장 저렴한 동네는 {formatEok(cheapest)}부터 시작해요. 예산을
              높여보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {ranked.map((r, i) => (
              <NeighborhoodCard
                key={r.n.id}
                ranked={r}
                weights={weights}
                index={i}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
