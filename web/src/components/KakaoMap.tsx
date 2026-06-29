"use client";

import { useEffect, useRef, useState } from "react";
import { type Ranked, scoreColor, formatEok } from "@/lib/scoring";
import { loadKakao } from "@/lib/kakaoLoader";

const HAS_KEY = !!process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
const MAX_PINS = 120; // 마커 과밀 방지

export function KakaoMap({
  items,
  selectedId,
  onSelect,
}: {
  items: Ranked[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const overlaysRef = useRef<any[]>([]);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 1) SDK 로드 + 지도 초기화
  useEffect(() => {
    if (!HAS_KEY) return;
    let cancelled = false;
    loadKakao()
      .then((kakao) => {
        if (cancelled || !boxRef.current || mapRef.current) return;
        mapRef.current = new kakao.maps.Map(boxRef.current, {
          center: new kakao.maps.LatLng(37.55, 126.99),
          level: 9,
        });
        setReady(true);
      })
      .catch(() =>
        setErr("지도 SDK 로드 실패 — 키와 도메인(localhost) 등록을 확인하세요."),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  // 2) 동네 마커
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const { kakao } = window as any;
    const map = mapRef.current;
    overlaysRef.current.forEach((o) => o.setMap(null));
    overlaysRef.current = [];
    if (!items.length) return;

    const bounds = new kakao.maps.LatLngBounds();
    items.slice(0, MAX_PINS).forEach((r) => {
      const { lat, lng } = r.n.centroid;
      const pos = new kakao.maps.LatLng(lat, lng);
      bounds.extend(pos);
      const sel = r.n.id === selectedId;

      const el = document.createElement("div");
      el.className = "hf-pin" + (sel ? " hf-pin--sel" : "");
      el.style.background = scoreColor(r.score);
      el.title = `${r.n.region} ${r.n.dong} · ${formatEok(
        r.n.price.median_total_manwon,
      )} · ${Math.round(r.score)}점`;
      el.innerHTML = `<span>${r.rank}</span>`;
      el.onclick = () => onSelect(r.n.id);

      const ov = new kakao.maps.CustomOverlay({
        position: pos,
        content: el,
        zIndex: sel ? 200 : r.rank <= 3 ? 60 : 1,
      });
      ov.setMap(map);
      overlaysRef.current.push(ov);
    });
    if (!selectedId) map.setBounds(bounds, 28, 28, 28, 28);
  }, [ready, items, selectedId, onSelect]);

  // 3) 선택 동네로 이동
  useEffect(() => {
    if (!ready || !mapRef.current || !selectedId) return;
    const it = items.find((r) => r.n.id === selectedId);
    if (!it) return;
    mapRef.current.panTo(
      new (window as any).kakao.maps.LatLng(it.n.centroid.lat, it.n.centroid.lng),
    );
  }, [ready, selectedId, items]);

  if (!HAS_KEY) {
    return (
      <div className="glass flex h-[360px] flex-col items-center justify-center gap-2 rounded-2xl text-center">
        <span className="text-3xl">🗺️</span>
        <p className="text-sm font-semibold text-ink-200">지도 키가 필요해요</p>
        <p className="max-w-xs text-xs text-ink-400">
          <code className="rounded bg-ink-800 px-1">NEXT_PUBLIC_KAKAO_JS_KEY</code>{" "}
          를 <code className="rounded bg-ink-800 px-1">web/.env.local</code> 에 넣고
          카카오 콘솔에 localhost 도메인을 등록하세요.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[360px] w-full overflow-hidden rounded-2xl ring-1 ring-white/10">
      <div ref={boxRef} className="h-full w-full" />
      {(!ready || err) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-ink-950/40 text-sm text-ink-300">
          {err ?? "지도 불러오는 중…"}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-ink-950/70 px-2.5 py-1 text-[11px] text-ink-300 ring-1 ring-white/10">
        결과 {Math.min(items.length, MAX_PINS)}곳 표시 · 마커 클릭 → 상세
      </div>
    </div>
  );
}
