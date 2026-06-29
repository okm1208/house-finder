import { loadSnapshot } from "@/lib/data";
import { Explorer } from "@/components/Explorer";

export default async function Home() {
  const snapshot = await loadSnapshot();
  const updated = new Date(snapshot.generated_at).toLocaleDateString("ko-KR");

  return (
    <main className="flex min-h-full flex-col">
      <header className="relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-4 pb-2 pt-10 sm:pt-14">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs font-medium text-ink-300 ring-1 ring-white/10">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" />
            수도권 {snapshot.neighborhoods.length}개 동네 ·{" "}
            {snapshot.source === "mock" ? "샘플 데이터" : "실거래 기반"} · {updated}{" "}
            기준
          </div>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            예산으로 찾는
            <br />
            <span className="bg-gradient-to-r from-brand-400 via-brand-500 to-accent-400 bg-clip-text text-transparent">
              우리 동네
            </span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-300 sm:text-base">
            매매 예산을 넣으면 진입 가능한 동네를{" "}
            <b className="text-ink-100">가성비·교통·인프라</b>로 점수화하고,
            당신이 중요하게 보는 가중치에 맞춰 장단점까지 자동으로 정리해드려요.
          </p>
        </div>
      </header>

      <Explorer snapshot={snapshot} />

      <footer className="mt-auto border-t border-white/5 py-6 text-center text-xs text-ink-500">
        House Finder · Phase 1 · 국토부 실거래가 + 카카오 지도/POI 기반
      </footer>
    </main>
  );
}
