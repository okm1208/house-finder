"use client";

import { useEffect, useState } from "react";
import { AXIS_KEYS, AXIS_META, type AxisKey } from "@/lib/types";
import { type Ranked, scoreColor, formatEok, highlights } from "@/lib/scoring";
import { ScoreRing } from "./ScoreRing";
import { Sparkline } from "./Sparkline";
import { CopyButton } from "./CopyButton";
import { neighborhoodMarkdown, fieldVisitMarkdown } from "@/lib/notionExport";

// PM2.5 등급 (환경부 기준): 좋음≤15, 보통≤35, 나쁨≤75, 매우나쁨>75
function pmGrade(pm25: number): string {
  if (pm25 <= 15) return "좋음";
  if (pm25 <= 35) return "보통";
  if (pm25 <= 75) return "나쁨";
  return "매우나쁨";
}
function pmColor(pm25: number): string {
  if (pm25 <= 15) return "#34d8c4";
  if (pm25 <= 35) return "#9ca3af";
  if (pm25 <= 75) return "#fb923c";
  return "#fb7185";
}

function GrowthChip({ label, v }: { label: string; v: number | null }) {
  if (v == null) return null;
  const color = v >= 0 ? "#34d8c4" : "#fb7185";
  return (
    <span className="rounded-lg bg-white/[0.04] px-2 py-1 text-[11px] text-ink-400">
      {label}{" "}
      <b className="tabular-nums" style={{ color }}>
        {v >= 0 ? "+" : ""}
        {v}%
      </b>
    </span>
  );
}

function AxisDetail({ axis, n }: { axis: AxisKey; n: Ranked["n"] }) {
  const a = n.axes[axis];
  if (!a) return null;
  const meta = AXIS_META[axis];
  const color = scoreColor(a.percentile);
  const r = a.raw;

  let detail: React.ReactNode;
  if (axis === "value") {
    const perM2 = Number(r.per_m2_manwon);
    const pyeong = Math.round((perM2 * 3.305785) / 100) / 10;
    detail = (
      <>
        ㎡당 <b className="text-ink-100">{perM2.toLocaleString()}만원</b> · 평당{" "}
        <b className="text-ink-100">{pyeong}억</b>
      </>
    );
  } else if (axis === "transit") {
    const lines = Array.isArray(r.lines) ? (r.lines as string[]) : [];
    detail = (
      <span className="flex flex-col gap-1">
        <span>
          최근접역{" "}
          <b className="text-ink-100">
            {r.nearest_station || "—"} {r.nearest_subway_m}m
          </b>
        </span>
        {lines.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {lines.map((ln) => (
              <span
                key={ln}
                className="rounded bg-ink-700 px-1.5 py-0.5 text-[10px] font-medium text-ink-100"
              >
                {ln}
              </span>
            ))}
            <span className="self-center text-[10px] text-ink-500">1km내</span>
          </span>
        )}
      </span>
    );
  } else if (axis === "infra") {
    detail = (
      <span className="grid grid-cols-2 gap-x-3 gap-y-0.5">
        <span>🏥 병원 <b className="text-ink-100">{r.hospital}</b></span>
        <span>🛒 마트 <b className="text-ink-100">{r.mart}</b></span>
        <span>☕ 카페 <b className="text-ink-100">{r.cafe}</b></span>
        <span>🌳 공원 <b className="text-ink-100">{r.park}</b></span>
      </span>
    );
  } else {
    detail = (
      <span className="flex flex-wrap gap-x-3">
        <span>🏫 학교 <b className="text-ink-100">{r.school}</b></span>
        <span>📚 학원 <b className="text-ink-100">{r.academy}</b></span>
        <span className="text-ink-500">반경 1km</span>
      </span>
    );
  }

  return (
    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-200">
          <span>{meta.emoji}</span>
          {meta.label}
        </span>
        <span className="text-lg font-bold tabular-nums" style={{ color }}>
          {Math.round(a.percentile)}
          <span className="ml-0.5 text-[10px] font-normal text-ink-400">/100</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink-800">
        <div
          className="h-full rounded-full"
          style={{ width: `${a.percentile}%`, background: color }}
        />
      </div>
      <div className="mt-2 text-[11px] leading-relaxed text-ink-400">{detail}</div>
    </div>
  );
}

export function NeighborhoodModal({
  ranked,
  budgetMin,
  budgetMax,
  onClose,
}: {
  ranked: Ranked;
  budgetMin: number;
  budgetMax: number;
  onClose: () => void;
}) {
  const { n, score, rank } = ranked;
  const { pros, cons } = highlights(n);
  const [provider, setProvider] = useState<"kakao" | "naver">("kakao");
  const [visibleComplexes, setVisibleComplexes] = useState(6);

  const linkFor = (name: string) => {
    const q = encodeURIComponent(`${n.dong} ${name}`);
    return provider === "kakao"
      ? `https://map.kakao.com/?q=${q}`
      : `https://m.land.naver.com/search/result/${q}`;
  };

  // ESC 닫기 + 스크롤 잠금
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const pyeong = Math.round((n.price.median_per_m2_manwon * 3.305785) / 100) / 10;

  // 예산 범위 내 단지만 (중앙가 기준)
  const complexesInBudget = (n.complexes ?? []).filter(
    (c) => c.median_manwon >= budgetMin && c.median_manwon <= budgetMax,
  );
  // 동 대장 아파트 = 중앙가 최고 단지 TOP 3 (예산 무관)
  const flagships = (n.complexes ?? [])
    .slice()
    .sort((a, b) => b.median_manwon - a.median_manwon)
    .slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass float-in max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/90 px-1.5 text-xs font-bold text-ink-900">
                {rank}
              </span>
              <span className="truncate text-xs font-medium text-ink-400">
                {n.region} · {n.sido}
              </span>
            </div>
            <h2 className="mt-1 text-2xl font-extrabold text-white">{n.dong}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <CopyButton
              getText={() => fieldVisitMarkdown(ranked, budgetMin, budgetMax)}
              label="임장 체크리스트"
            />
            <CopyButton
              getText={() => neighborhoodMarkdown(ranked, budgetMin, budgetMax)}
              label="정보 복사"
            />
            <button
              onClick={onClose}
              className="rounded-full bg-ink-800 px-2.5 py-1 text-sm text-ink-300 hover:bg-ink-700"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 점수 + 가격 */}
        <div className="mt-4 flex items-center gap-4 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/5">
          <ScoreRing score={score} size={84} />
          <div className="flex-1">
            <div className="text-2xl font-bold text-accent-400">
              {formatEok(n.price.median_total_manwon)}
            </div>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-ink-400">
              <span>평당 <b className="text-ink-200">{pyeong}억</b></span>
              <span>㎡당 <b className="text-ink-200">{n.price.median_per_m2_manwon.toLocaleString()}만</b></span>
              <span>표본 <b className="text-ink-200">{n.price.n_deals}건</b></span>
              <span>전용 <b className="text-ink-200">84㎡대</b></span>
            </div>
          </div>
        </div>

        {/* 시세 추이 */}
        {n.trend && n.trend.series.length >= 2 && (
          <div className="mt-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-200">📈 시세 추이</h3>
              <span className="text-[10px] text-ink-500">최근 5년 · ㎡당 단가</span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <Sparkline series={n.trend.series} />
              <div className="flex flex-1 flex-wrap gap-1.5">
                <GrowthChip label="1년" v={n.trend.growth_1y} />
                <GrowthChip label="3년" v={n.trend.growth_3y} />
                <GrowthChip label="5년" v={n.trend.growth_5y} />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-400">
              <span>
                전고점 대비{" "}
                <b className="text-ink-200">{n.trend.peak_ratio}%</b>
              </span>
              <span>
                거래량{" "}
                <b className="text-ink-200">{n.trend.vol_recent}건</b>
                <span className="text-ink-500">
                  {" "}
                  (직전 {n.trend.vol_prev}건{" "}
                  {n.trend.vol_recent >= n.trend.vol_prev ? "▲" : "▼"})
                </span>
              </span>
            </div>
            {n.supply && n.supply.units_24m > 0 && (
              <div className="mt-1.5 border-t border-white/5 pt-1.5 text-[11px] text-ink-400">
                🏗️ 향후 2년 입주예정{" "}
                <b className="text-ink-200">{n.supply.units_24m.toLocaleString()}세대</b>
                <span className="text-ink-500"> · {n.region} 기준 (공급 많을수록 가격 부담)</span>
              </div>
            )}
          </div>
        )}

        {/* 시세추이 없고 공급만 있을 때 */}
        {!n.trend && n.supply && n.supply.units_24m > 0 && (
          <div className="mt-3 rounded-2xl bg-white/[0.03] p-3 text-[11px] text-ink-400 ring-1 ring-white/5">
            🏗️ 향후 2년 입주예정{" "}
            <b className="text-ink-200">{n.supply.units_24m.toLocaleString()}세대</b>
            <span className="text-ink-500"> · {n.region} 기준</span>
          </div>
        )}

        {/* 대기질 */}
        {n.air && (
          <div className="mt-3 rounded-2xl bg-white/[0.03] p-3 text-[11px] ring-1 ring-white/5">
            <span className="font-semibold text-ink-300">🌫️ 대기질</span>{" "}
            <b style={{ color: pmColor(n.air.pm25) }}>
              PM2.5 {n.air.pm25} ({pmGrade(n.air.pm25)})
            </b>
            <span className="text-ink-400"> · PM10 {n.air.pm10}</span>
            <span className="text-ink-500"> · {n.region} 최근 측정</span>
          </div>
        )}

        {/* 인구 (SGIS, 시군구) */}
        {n.population && (
          <div className="mt-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/5">
            <div className="mb-1 text-[11px] font-semibold text-ink-300">
              👥 인구 <span className="font-normal text-ink-500">{n.region} 기준</span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-ink-400">
              {n.population.avg_age != null && (
                <span>평균연령 <b className="text-ink-200">{n.population.avg_age}세</b></span>
              )}
              {n.population.household_size != null && (
                <span>평균 가구원수 <b className="text-ink-200">{n.population.household_size}명</b></span>
              )}
              <span>총인구 <b className="text-ink-200">{(n.population.pop / 10000).toFixed(1)}만</b></span>
              {n.population.density != null && (
                <span>인구밀도 <b className="text-ink-200">{Math.round(n.population.density).toLocaleString()}</b></span>
              )}
            </div>
          </div>
        )}

        {/* 장단점 */}
        {(pros.length > 0 || cons.length > 0) && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {pros.map((h) => (
              <span
                key={h.axis}
                className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/20"
              >
                {AXIS_META[h.axis].emoji} {AXIS_META[h.axis].label} 상위 {Math.round(100 - h.percentile)}% 👍
              </span>
            ))}
            {cons.map((h) => (
              <span
                key={h.axis}
                className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/20"
              >
                {AXIS_META[h.axis].emoji} {AXIS_META[h.axis].label} 하위 {Math.round(h.percentile)}% 👎
              </span>
            ))}
          </div>
        )}

        {/* 주요 단지 + 실거래 (예산 범위 내) */}
        {n.complexes && n.complexes.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-ink-200">
                🏢 주요 단지{" "}
                <span className="text-[11px] font-normal text-ink-400">
                  59~84㎡대 · {formatEok(budgetMin)}~{formatEok(budgetMax)}
                </span>
              </h3>
              <span className="text-[11px] text-ink-500">
                {complexesInBudget.length}개 단지
              </span>
            </div>
            {flagships.length > 0 && (
              <div className="mb-2 rounded-xl bg-amber-400/10 p-2 ring-1 ring-amber-400/25">
                <div className="mb-1 px-1 text-[10px] font-semibold text-amber-300/80">
                  👑 동 대장 아파트 TOP {flagships.length}
                </div>
                <div className="flex flex-col gap-0.5">
                  {flagships.map((c, i) => (
                    <a
                      key={c.name}
                      href={linkFor(c.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 transition hover:bg-amber-400/10"
                      title="지도/매물 열기"
                    >
                      <span className="truncate text-sm font-semibold text-amber-100">
                        <span className="text-amber-400/70">{i + 1}.</span> {c.name}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-amber-300">
                        {formatEok(c.median_manwon)}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
            {complexesInBudget.length > 0 && (
              <div className="mb-2 flex items-center gap-1.5 text-[11px] text-ink-400">
                <span>단지명 클릭 →</span>
                {(["kakao", "naver"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setProvider(p)}
                    className={`rounded-full px-2 py-0.5 font-medium transition ${
                      provider === p
                        ? "bg-brand-500 text-white"
                        : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                    }`}
                  >
                    {p === "kakao" ? "🗺️ 카카오맵" : "🏠 네이버부동산"}
                  </button>
                ))}
              </div>
            )}
            {complexesInBudget.length === 0 ? (
              <p className="rounded-xl bg-white/[0.03] p-3 text-center text-[11px] text-ink-400 ring-1 ring-white/5">
                이 예산 범위에 드는 단지가 없어요. 범위를 넓혀보세요.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {complexesInBudget.slice(0, visibleComplexes).map((c) => (
                  <div
                    key={c.name}
                    className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <a
                        href={linkFor(c.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group/link inline-flex min-w-0 items-center gap-1 truncate text-sm font-semibold text-ink-100 hover:text-brand-400"
                        title={provider === "kakao" ? "카카오맵에서 보기" : "네이버부동산에서 보기"}
                      >
                        <span className="truncate">{c.name}</span>
                        <span className="shrink-0 text-[11px] text-ink-500 group-hover/link:text-brand-400">
                          {provider === "kakao" ? "🗺️" : "🏠"}
                        </span>
                      </a>
                      <span className="shrink-0 text-sm font-bold text-accent-400">
                        {formatEok(c.median_manwon)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-ink-500">
                      중앙값 · {c.n_deals}건
                    </div>
                    <div className="mt-1.5 flex flex-col gap-0.5 border-t border-white/5 pt-1.5">
                      {c.recent.map((t, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between text-[11px] text-ink-400"
                        >
                          <span>
                            {t.ym} · {t.area_m2}㎡
                            {t.floor != null ? ` · ${t.floor}층` : ""}
                          </span>
                          <span className="tabular-nums text-ink-300">
                            {formatEok(t.price_manwon)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {complexesInBudget.length > visibleComplexes && (
                  <button
                    onClick={() => setVisibleComplexes((v) => v + 6)}
                    className="rounded-xl bg-ink-800 py-2 text-xs font-medium text-ink-300 transition hover:bg-ink-700"
                  >
                    더보기 (+{Math.min(6, complexesInBudget.length - visibleComplexes)}개 / 남은 {complexesInBudget.length - visibleComplexes}개)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 축별 상세 */}
        <div className="mt-5 grid grid-cols-1 gap-2">
          {AXIS_KEYS.map((axis) => (
            <AxisDetail key={axis} axis={axis} n={n} />
          ))}
        </div>

        {/* 메타 */}
        <p className="mt-4 text-center text-[10px] text-ink-500">
          법정동코드 {n.lawd_cd} · 좌표 {n.centroid.lat.toFixed(4)}, {n.centroid.lng.toFixed(4)}
        </p>
      </div>
    </div>
  );
}
