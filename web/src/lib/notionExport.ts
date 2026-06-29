// 동 상세 / 비교 정보를 Notion 친화적인 마크다운으로 변환 + 클립보드 복사.
// Notion 은 붙여넣기 시 마크다운(제목·굵게·리스트·표)을 블록으로 자동 변환한다.

import { AXIS_KEYS, AXIS_META, type AxisKey } from "@/lib/types";
import { type Ranked, formatEok } from "@/lib/scoring";

const pyeong = (perM2Manwon: number) =>
  Math.round((perM2Manwon * 3.305785) / 100) / 10;

// PM2.5 등급 (환경부 기준)
function pmGrade(pm25: number): string {
  if (pm25 <= 15) return "좋음";
  if (pm25 <= 35) return "보통";
  if (pm25 <= 75) return "나쁨";
  return "매우나쁨";
}

// 표 셀 안의 줄바꿈/파이프가 마크다운 표를 깨지 않도록 정리
const cell = (s: string) => s.replace(/\n/g, " ").replace(/\|/g, "/").trim();

function axisDetailText(axis: AxisKey, n: Ranked["n"]): string {
  const r = n.axes[axis]?.raw ?? {};
  if (axis === "value") {
    const perM2 = Number(r.per_m2_manwon);
    return `㎡당 ${perM2.toLocaleString()}만원 · 평당 ${pyeong(perM2)}억`;
  }
  if (axis === "transit") {
    const lines = Array.isArray(r.lines) ? (r.lines as string[]) : [];
    const station = `${r.nearest_station || "—"} ${r.nearest_subway_m ?? "?"}m`;
    return lines.length ? `${station} · ${lines.join(",")} (1km내)` : station;
  }
  if (axis === "infra") {
    return `병원 ${r.hospital} · 마트 ${r.mart} · 카페 ${r.cafe} · 공원 ${r.park}`;
  }
  return `학교 ${r.school} · 학원 ${r.academy} (반경 1km)`;
}

// 카카오맵 / 네이버부동산 검색 링크
const kakaoLink = (q: string) =>
  `https://map.kakao.com/?q=${encodeURIComponent(q)}`;
const naverLink = (q: string) =>
  `https://m.land.naver.com/search/result/${encodeURIComponent(q)}`;

/** 동 1곳 상세 → 마크다운 (링크 · 단지별 최근 실거래 · 대장 아파트 포함) */
export function neighborhoodMarkdown(
  ranked: Ranked,
  budgetMin: number,
  budgetMax: number,
): string {
  const { n, score, rank } = ranked;
  const L: string[] = [];
  const g = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`);
  const dongQ = `${n.region} ${n.dong}`;

  L.push(`## ${n.dong} (${n.region})`);
  L.push(
    `[🗺️ 카카오맵](${kakaoLink(dongQ)}) · [🏠 네이버부동산](${naverLink(dongQ)})`,
  );
  L.push("");
  L.push(`- 🏆 **종합점수**: ${Math.round(score)}/100 (랭킹 #${rank})`);
  L.push(
    `- 💰 **매매가(84㎡ 중앙)**: ${formatEok(n.price.median_total_manwon)} · 평당 ${pyeong(
      n.price.median_per_m2_manwon,
    )}억 · ㎡당 ${n.price.median_per_m2_manwon.toLocaleString()}만 · 표본 ${n.price.n_deals}건`,
  );
  if (n.trend) {
    const arrow = (n.trend.growth_3y ?? 0) >= 0 ? "📈" : "📉";
    L.push(
      `- ${arrow} **시세**: 1년 ${g(n.trend.growth_1y)} · 3년 ${g(n.trend.growth_3y)} · 5년 ${g(
        n.trend.growth_5y,
      )} · 전고점대비 ${n.trend.peak_ratio}% · 거래량 ${n.trend.vol_recent}건(직전 ${n.trend.vol_prev})`,
    );
  }
  if (n.supply && n.supply.units_24m > 0) {
    L.push(
      `- 🏗️ **공급**: 향후 2년 입주예정 ${n.supply.units_24m.toLocaleString()}세대 (${n.region} 기준)`,
    );
  }
  if (n.air) {
    L.push(
      `- 🌫️ **대기질**: PM2.5 ${n.air.pm25}(${pmGrade(n.air.pm25)}) · PM10 ${n.air.pm10}`,
    );
  }
  if (n.population) {
    const p = n.population;
    const parts = [
      p.avg_age != null ? `평균연령 ${p.avg_age}세` : null,
      p.household_size != null ? `가구원수 ${p.household_size}명` : null,
      `총인구 ${(p.pop / 10000).toFixed(1)}만`,
      p.density != null ? `인구밀도 ${Math.round(p.density).toLocaleString()}` : null,
    ].filter(Boolean);
    L.push(`- 👥 **인구**: ${parts.join(" · ")} (${n.region} 기준)`);
  }

  // 축별 점수 표
  L.push("");
  L.push("### 📊 축별 점수");
  L.push("| 축 | 점수 | 상세 |");
  L.push("| --- | --- | --- |");
  for (const axis of AXIS_KEYS) {
    const a = n.axes[axis];
    if (!a) continue;
    L.push(
      `| ${AXIS_META[axis].emoji} ${AXIS_META[axis].label} | ${Math.round(
        a.percentile,
      )}/100 | ${cell(axisDetailText(axis, n))} |`,
    );
  }

  const all = n.complexes ?? [];
  // 대장 아파트 TOP3 (예산 무관)
  const flags = [...all].sort((a, b) => b.median_manwon - a.median_manwon).slice(0, 3);
  if (flags.length > 0) {
    L.push("");
    L.push("### 👑 동 대장 아파트 TOP3");
    flags.forEach((c, i) => {
      L.push(
        `${i + 1}. **[${c.name}](${kakaoLink(`${n.dong} ${c.name}`)})** ([🏠네이버](${naverLink(
          `${n.dong} ${c.name}`,
        )})) — ${formatEok(c.median_manwon)} (${c.n_deals}건)`,
      );
    });
  }

  // 주요 단지 (예산 내) — 링크 + 단지별 최근 실거래
  const inBudget = all.filter(
    (c) => c.median_manwon >= budgetMin && c.median_manwon <= budgetMax,
  );
  if (inBudget.length > 0) {
    L.push("");
    L.push(
      `### 🏢 주요 단지 (59~84㎡ · 예산 ${formatEok(budgetMin)}~${formatEok(
        budgetMax,
      )} · ${inBudget.length}개)`,
    );
    for (const c of inBudget) {
      L.push(
        `- **[${c.name}](${kakaoLink(`${n.dong} ${c.name}`)})** ([🏠네이버](${naverLink(
          `${n.dong} ${c.name}`,
        )})) — 중앙 ${formatEok(c.median_manwon)} · ${c.n_deals}건`,
      );
      for (const t of c.recent) {
        L.push(
          `    - ${t.ym} · ${t.area_m2}㎡${
            t.floor != null ? ` · ${t.floor}층` : ""
          } — ${formatEok(t.price_manwon)}`,
        );
      }
    }
  }

  L.push("");
  L.push(
    `> 법정동코드 ${n.lawd_cd} · 좌표 ${n.centroid.lat.toFixed(4)}, ${n.centroid.lng.toFixed(4)}`,
  );

  return L.join("\n");
}

/** 동 여러 곳 비교 → 마크다운 표 (행=항목, 열=동) */
export function comparisonMarkdown(items: Ranked[]): string {
  if (items.length === 0) return "";
  const g = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`);

  // 각 행: 라벨 + 동별 값 생성 함수
  const rows: { label: string; val: (r: Ranked) => string }[] = [
    { label: "종합점수", val: (r) => `${Math.round(r.score)}` },
    { label: "매매가", val: (r) => formatEok(r.n.price.median_total_manwon) },
    { label: "평당가", val: (r) => `${pyeong(r.n.price.median_per_m2_manwon)}억` },
    { label: "표본(거래)", val: (r) => `${r.n.price.n_deals}건` },
    { label: "📈 3년상승률", val: (r) => g(r.n.trend?.growth_3y ?? null) },
    {
      label: "🏔 전고점대비",
      val: (r) => (r.n.trend ? `${r.n.trend.peak_ratio}%` : "—"),
    },
    ...AXIS_KEYS.map((axis) => ({
      label: `${AXIS_META[axis].emoji} ${AXIS_META[axis].label}`,
      val: (r: Ranked) => `${Math.round(r.n.axes[axis]?.percentile ?? 0)}`,
    })),
    {
      label: "🚇 역거리",
      val: (r) => {
        const raw = r.n.axes.transit?.raw ?? {};
        return `${raw.nearest_station ?? ""} ${raw.nearest_subway_m ?? ""}m`.trim();
      },
    },
    {
      label: "🌫️ 미세먼지",
      val: (r) => (r.n.air ? `PM2.5 ${r.n.air.pm25}` : "—"),
    },
    {
      label: "🏗️ 입주물량",
      val: (r) =>
        r.n.supply ? `${(r.n.supply.units_24m / 1000).toFixed(1)}천세대` : "—",
    },
    {
      label: "👥 평균연령",
      val: (r) => (r.n.population?.avg_age != null ? `${r.n.population.avg_age}세` : "—"),
    },
    {
      label: "👨‍👩‍👧 가구원수",
      val: (r) =>
        r.n.population?.household_size != null
          ? `${r.n.population.household_size}명`
          : "—",
    },
    {
      label: "🏢 대표단지",
      val: (r) => {
        const c = r.n.complexes?.[0];
        return c ? `${c.name} ${formatEok(c.median_manwon)}` : "—";
      },
    },
  ];

  const header = `## 동네 비교: ${items.map((r) => r.n.dong).join(" vs ")}`;
  const headRow = `| 항목 | ${items.map((r) => cell(`${r.n.dong}(${r.n.region})`)).join(" | ")} |`;
  const sepRow = `| --- | ${items.map(() => "---").join(" | ")} |`;
  const body = rows.map(
    (row) => `| ${row.label} | ${items.map((r) => cell(row.val(r))).join(" | ")} |`,
  );

  return [header, "", headRow, sepRow, ...body].join("\n");
}

/** 임장(현장답사) 체크리스트 → 마크다운 (Notion 체크박스 포함, 데이터 자동 채움) */
export function fieldVisitMarkdown(
  ranked: Ranked,
  budgetMin: number,
  budgetMax: number,
): string {
  const { n, score } = ranked;
  const L: string[] = [];
  const g = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`);

  L.push(`# 🏠 임장 체크리스트 — ${n.dong} (${n.region})`);
  L.push(
    `[🗺️ 카카오맵](${kakaoLink(`${n.region} ${n.dong}`)}) · [🏠 네이버부동산](${naverLink(
      `${n.region} ${n.dong}`,
    )})`,
  );
  L.push("");
  L.push(`- **방문일**: `);
  L.push(`- **동행**: `);
  L.push(`- **날씨/시간대**: `);
  L.push("");

  // 사전 정보 (앱 데이터 자동 채움)
  L.push("## 📌 사전 정보 (House Finder)");
  L.push(
    `- 매매가(84㎡ 중앙): **${formatEok(n.price.median_total_manwon)}** · 평당 ${pyeong(
      n.price.median_per_m2_manwon,
    )}억 · 종합 ${Math.round(score)}/100`,
  );
  if (n.trend) {
    L.push(
      `- 시세: 3년 ${g(n.trend.growth_3y)} · 5년 ${g(n.trend.growth_5y)} · 전고점대비 ${n.trend.peak_ratio}%`,
    );
  }
  const tr = n.axes.transit?.raw ?? {};
  const lines = Array.isArray(tr.lines) ? (tr.lines as string[]) : [];
  L.push(
    `- 교통: ${tr.nearest_station ?? "—"} ${tr.nearest_subway_m ?? "?"}m${
      lines.length ? ` (${lines.join(",")})` : ""
    }`,
  );
  const ed = n.axes.edu?.raw ?? {};
  L.push(`- 학군: 학교 ${ed.school ?? "—"} · 학원 ${ed.academy ?? "—"} (1km)`);
  if (n.air) L.push(`- 대기질: PM2.5 ${n.air.pm25}(${pmGrade(n.air.pm25)})`);
  if (n.supply && n.supply.units_24m > 0)
    L.push(`- 향후 2년 입주: ${n.supply.units_24m.toLocaleString()}세대`);
  if (n.population?.avg_age != null)
    L.push(`- 인구: 평균연령 ${n.population.avg_age}세 · 가구원수 ${n.population.household_size ?? "—"}명`);
  const flags = (n.complexes ?? [])
    .slice()
    .sort((a, b) => b.median_manwon - a.median_manwon)
    .slice(0, 3);
  if (flags.length) {
    L.push(`- 👑 대장단지:`);
    flags.forEach((c) =>
      L.push(
        `    - [${c.name}](${kakaoLink(`${n.dong} ${c.name}`)}) ([🏠](${naverLink(
          `${n.dong} ${c.name}`,
        )})) — ${formatEok(c.median_manwon)}`,
      ),
    );
  }

  // 방문 단지 기록표
  L.push("");
  L.push("## 🏢 방문 단지 기록");
  L.push("| 단지 | 평형 | 동/층 | 호가 | 메모 |");
  L.push("| --- | --- | --- | --- | --- |");
  L.push("|  |  |  |  |  |");
  L.push("|  |  |  |  |  |");
  L.push("|  |  |  |  |  |");

  // 현장 체크리스트
  L.push("");
  L.push("## ✅ 현장 체크리스트");
  const sections: [string, string[]][] = [
    ["🚉 교통", [
      "역까지 실제 도보 (___분)",
      "버스 노선·배차 간격",
      "출퇴근 시간대 혼잡/정체",
      "단지 주차 여유 (세대당 ___대)",
    ]],
    ["🏢 단지", [
      "연식·외관 상태",
      "동간 거리·조망·일조량",
      "조경·커뮤니티(헬스/도서관 등)",
      "관리 상태(복도·엘베·청결)",
      "보안(경비·CCTV·출입통제)",
    ]],
    ["🚪 세대 내부", [
      "향·채광 (남향 여부)",
      "층·뷰",
      "구조·평면 (판상형/타워형)",
      "수리·노후 상태",
      "결로·곰팡이·누수 흔적",
      "소음(층간/도로/철도/상가)",
      "수압·환기",
    ]],
    ["🌳 주변 환경", [
      "초·중·고 도보거리·배정",
      "학원가 접근성",
      "마트·상권·편의시설",
      "병원·약국",
      "공원·산책로·하천",
      "혐오시설(공장·송전탑·유흥·쓰레기)",
      "경사도(언덕 여부)",
    ]],
    ["🌙 분위기·치안", [
      "밤길 안전·가로등",
      "주민 분위기·연령대",
      "거리 청결도",
    ]],
    ["💰 비용", [
      "관리비 (월 ___만원)",
      "취득세·중개수수료 견적",
      "예상 수리비",
    ]],
  ];
  for (const [title, items] of sections) {
    L.push("");
    L.push(`### ${title}`);
    for (const it of items) L.push(`- [ ] ${it}`);
  }

  // 종합 평가
  L.push("");
  L.push("## 📝 종합 평가");
  L.push("- **장점**: ");
  L.push("- **단점**: ");
  L.push("- **한 줄평**: ");
  L.push("- **별점**: ⭐⭐⭐⭐⭐ (   /5)");
  L.push("- **재방문/계약 의향**: ");
  L.push("");
  L.push(
    `> 예산 ${formatEok(budgetMin)}~${formatEok(budgetMax)} · 법정동코드 ${n.lawd_cd} · 좌표 ${n.centroid.lat.toFixed(
      4,
    )}, ${n.centroid.lng.toFixed(4)}`,
  );

  return L.join("\n");
}

/** 여러 동네 전체 → 하나의 마크다운 (앱 없이도 보관용). 각 동 상세를 구분선으로 연결. */
export function allNeighborhoodsMarkdown(
  items: Ranked[],
  budgetMin: number,
  budgetMax: number,
): string {
  const head = [
    `# 🏠 House Finder — 동네 ${items.length}곳 상세`,
    `> 예산 ${formatEok(budgetMin)}~${formatEok(budgetMax)} · 종합점수순`,
    "",
    "## 목차",
    ...items.map(
      (r, i) => `${i + 1}. ${r.n.dong} (${r.n.region}) — ${Math.round(r.score)}점 · ${formatEok(
        r.n.price.median_total_manwon,
      )}`,
    ),
    "",
    "---",
    "",
  ];
  const bodies = items.map((r) => neighborhoodMarkdown(r, budgetMin, budgetMax));
  return head.join("\n") + bodies.join("\n\n---\n\n");
}

/** 텍스트를 파일로 다운로드 (앱/서버 없이 로컬 저장). */
export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 클립보드 복사. 보안 컨텍스트가 아니면 execCommand 폴백. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 폴백으로 진행 */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
