"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Snapshot, Weights } from "@/lib/types";
import { rankNeighborhoods, formatEok, type Ranked } from "@/lib/scoring";
import { Controls } from "./Controls";
import { NeighborhoodCard } from "./NeighborhoodCard";
import { KakaoMap } from "./KakaoMap";
import { NeighborhoodModal } from "./NeighborhoodModal";
import { ComparisonModal } from "./ComparisonModal";
import { CopyButton } from "./CopyButton";
import { allNeighborhoodsMarkdown, downloadText } from "@/lib/notionExport";

const SIDO_ORDER = ["서울특별시", "경기도", "인천광역시"];
const STORAGE_KEY = "hf:settings:v1";
const MAX_COMPARE = 6;

type SortKey =
  | "score"
  | "price-asc"
  | "price-desc"
  | "perm2"
  | "growth"
  | "value"
  | "transit"
  | "infra"
  | "edu";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "score", label: "종합점수순" },
  { key: "price-asc", label: "가격 낮은순" },
  { key: "price-desc", label: "가격 높은순" },
  { key: "perm2", label: "평당가 낮은순" },
  { key: "growth", label: "상승률 높은순" },
  { key: "value", label: "가성비순" },
  { key: "transit", label: "교통순" },
  { key: "infra", label: "인프라순" },
  { key: "edu", label: "학군순" },
];

function sortRanked(list: Ranked[], key: SortKey): Ranked[] {
  const arr = [...list];
  const byAxis = (k: "value" | "transit" | "infra" | "edu") =>
    arr.sort((a, b) => (b.n.axes[k]?.percentile ?? 0) - (a.n.axes[k]?.percentile ?? 0));
  switch (key) {
    case "price-asc":
      arr.sort((a, b) => a.n.price.median_total_manwon - b.n.price.median_total_manwon);
      break;
    case "price-desc":
      arr.sort((a, b) => b.n.price.median_total_manwon - a.n.price.median_total_manwon);
      break;
    case "perm2":
      arr.sort((a, b) => a.n.price.median_per_m2_manwon - b.n.price.median_per_m2_manwon);
      break;
    case "growth":
      arr.sort(
        (a, b) =>
          (b.n.trend?.growth_3y ?? -9999) - (a.n.trend?.growth_3y ?? -9999),
      );
      break;
    case "value":
    case "transit":
    case "infra":
    case "edu":
      byAxis(key);
      break;
    default:
      break; // score: 이미 점수순
  }
  return arr.map((r, i) => ({ ...r, rank: i + 1 }));
}

const DEFAULTS = {
  budgetMin: 10000, // 1억
  budgetMax: 70000, // 7억
  weights: { value: 25, transit: 25, infra: 25, edu: 25 } as Weights,
  sidos: [] as string[],
  sigungu: [] as string[],
};

export function Explorer({ snapshot }: { snapshot: Snapshot }) {
  const [budgetMin, setBudgetMin] = useState(DEFAULTS.budgetMin);
  const [budgetMax, setBudgetMax] = useState(DEFAULTS.budgetMax);
  const [weights, setWeights] = useState<Weights>(DEFAULTS.weights);
  const [sidos, setSidos] = useState<string[]>(DEFAULTS.sidos);
  const [sigungu, setSigungu] = useState<string[]>(DEFAULTS.sigungu);
  const [sortBy, setSortBy] = useState<SortKey>("score");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const hydrated = useRef(false);

  const toggleCompare = (id: string) =>
    setCompareIds((cur) =>
      cur.includes(id)
        ? cur.filter((x) => x !== id)
        : cur.length >= MAX_COMPARE
          ? cur
          : [...cur, id],
    );

  // 복원: 마운트 시 localStorage 에서 (SSR 후 1회)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (typeof s.budgetMin === "number") setBudgetMin(s.budgetMin);
        if (typeof s.budgetMax === "number") setBudgetMax(s.budgetMax);
        if (s.weights) setWeights({ ...DEFAULTS.weights, ...s.weights });
        if (Array.isArray(s.sidos)) setSidos(s.sidos);
        // 구버전(단일 선택: string|null) 저장값 마이그레이션
        if (Array.isArray(s.sigungu)) setSigungu(s.sigungu);
        else if (typeof s.sigungu === "string") setSigungu([s.sigungu]);
        if (typeof s.sortBy === "string") setSortBy(s.sortBy);
      }
    } catch {
      /* 손상된 값 무시 */
    }
    hydrated.current = true;
  }, []);

  // 저장: 변경 시 (복원 완료 후에만)
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ budgetMin, budgetMax, weights, sidos, sigungu, sortBy }),
      );
    } catch {
      /* 저장 실패 무시 */
    }
  }, [budgetMin, budgetMax, weights, sidos, sigungu, sortBy]);

  const resetSettings = () => {
    setBudgetMin(DEFAULTS.budgetMin);
    setBudgetMax(DEFAULTS.budgetMax);
    setWeights(DEFAULTS.weights);
    setSidos(DEFAULTS.sidos);
    setSigungu(DEFAULTS.sigungu);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* noop */
    }
  };

  const sidoOptions = useMemo(() => {
    const set = new Set(snapshot.neighborhoods.map((n) => n.sido));
    return SIDO_ORDER.filter((s) => set.has(s)).concat(
      [...set].filter((s) => !SIDO_ORDER.includes(s)),
    );
  }, [snapshot.neighborhoods]);

  const sigunguOptions = useMemo(() => {
    const active = sidos.length ? sidos : sidoOptions;
    const set = new Set(
      snapshot.neighborhoods
        .filter((n) => active.includes(n.sido))
        .map((n) => n.sigungu),
    );
    return [...set].sort((a, b) => a.localeCompare(b, "ko"));
  }, [snapshot.neighborhoods, sidos, sidoOptions]);

  const ranked = useMemo(
    () =>
      rankNeighborhoods(snapshot.neighborhoods, weights, {
        budgetMin,
        budgetMax,
        sidos,
        sigungu,
      }),
    [snapshot.neighborhoods, weights, budgetMin, budgetMax, sidos, sigungu],
  );

  const sorted = useMemo(() => sortRanked(ranked, sortBy), [ranked, sortBy]);
  const detail = detailId ? ranked.find((r) => r.n.id === detailId) : null;
  const compareItems = compareIds
    .map((id) => ranked.find((r) => r.n.id === id))
    .filter((r): r is Ranked => Boolean(r));

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[340px_1fr] lg:items-start">
      {/* 좌측: 컨트롤 */}
      <div className="lg:sticky lg:top-6">
        <Controls
          budgetMin={budgetMin}
          budgetMax={budgetMax}
          setBudget={(lo, hi) => {
            setBudgetMin(lo);
            setBudgetMax(hi);
          }}
          weights={weights}
          setWeights={setWeights}
          sidoOptions={sidoOptions}
          sidos={sidos}
          setSidos={setSidos}
          sigunguOptions={sigunguOptions}
          sigungu={sigungu}
          setSigungu={setSigungu}
          onReset={resetSettings}
        />
      </div>

      {/* 우측: 지도 + 결과 */}
      <div>
        <div className="mb-4">
          <KakaoMap items={sorted} selectedId={detailId} onSelect={setDetailId} />
        </div>

        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">
            진입 가능 동네{" "}
            <span className="text-accent-400 tabular-nums">{ranked.length}</span>
            <span className="text-sm font-normal text-ink-400">곳</span>
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {sorted.length > 0 && (
              <>
                <button
                  onClick={() =>
                    downloadText(
                      `house-finder_${sorted.length}곳.md`,
                      allNeighborhoodsMarkdown(sorted, budgetMin, budgetMax),
                    )
                  }
                  className="rounded-full bg-brand-500/20 px-2.5 py-1 text-xs font-medium text-brand-300 transition hover:bg-brand-500/30"
                  title="현재 목록 전체를 마크다운 파일로 저장 (앱 없이 보관)"
                >
                  📥 전체 저장 ({sorted.length})
                </button>
                <CopyButton
                  getText={() => allNeighborhoodsMarkdown(sorted, budgetMin, budgetMax)}
                  label="전체 복사"
                />
              </>
            )}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-white/10 bg-ink-800 px-2 py-1.5 text-xs text-ink-200 outline-none focus:border-brand-500"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {ranked.length === 0 ? (
          <div className="glass flex flex-col items-center gap-2 rounded-2xl py-16 text-center">
            <span className="text-3xl">🪧</span>
            <p className="font-semibold text-ink-200">조건에 맞는 동네가 없어요</p>
            <p className="text-sm text-ink-400">
              예산 범위를 넓히거나 지역 선택을 풀어보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sorted.map((r, i) => (
              <NeighborhoodCard
                key={r.n.id}
                ranked={r}
                weights={weights}
                index={i}
                selected={r.n.id === detailId}
                onSelect={setDetailId}
                comparing={compareIds.includes(r.n.id)}
                compareDisabled={
                  compareIds.length >= MAX_COMPARE && !compareIds.includes(r.n.id)
                }
                onToggleCompare={toggleCompare}
              />
            ))}
          </div>
        )}
      </div>

      {/* 비교 바 */}
      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-900/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <span className="text-xs text-ink-400">
              비교 {compareIds.length}/{MAX_COMPARE}
            </span>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {compareItems.map((r) => (
                <span
                  key={r.n.id}
                  className="flex items-center gap-1 rounded-full bg-ink-800 px-2.5 py-1 text-xs text-ink-200"
                >
                  {r.n.dong}
                  <button
                    onClick={() => toggleCompare(r.n.id)}
                    className="text-ink-500 hover:text-rose-300"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <button
              onClick={() => setCompareIds([])}
              className="rounded-lg px-2 py-1.5 text-xs text-ink-400 hover:text-ink-200"
            >
              비우기
            </button>
            <button
              disabled={compareItems.length < 2}
              onClick={() => setShowCompare(true)}
              className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 disabled:opacity-40"
            >
              비교하기
            </button>
          </div>
        </div>
      )}

      {detail && (
        <NeighborhoodModal
          ranked={detail}
          budgetMin={budgetMin}
          budgetMax={budgetMax}
          onClose={() => setDetailId(null)}
        />
      )}

      {showCompare && compareItems.length >= 2 && (
        <ComparisonModal
          items={compareItems}
          onClose={() => setShowCompare(false)}
          onRemove={toggleCompare}
        />
      )}
    </div>
  );
}
