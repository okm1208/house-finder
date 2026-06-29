"use client";

// 카카오 지도 SDK 단일 로더. 지도와 장소검색(services)이 같은 스크립트를 공유한다.
// libraries=services 를 포함해 keywordSearch(직장 좌표화)도 가능하게 한다.
let cached: Promise<any> | null = null;

export function loadKakao(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  const key = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
  if (!key) return Promise.reject(new Error("NEXT_PUBLIC_KAKAO_JS_KEY 미설정"));
  const w = window as any;
  if (w.kakao?.maps?.services) return Promise.resolve(w.kakao);
  if (cached) return cached;

  cached = new Promise((resolve, reject) => {
    const finish = () => w.kakao.maps.load(() => resolve(w.kakao));
    const ID = "kakao-sdk";
    const existing = document.getElementById(ID) as HTMLScriptElement | null;
    if (existing) {
      if (w.kakao?.maps) finish();
      else existing.addEventListener("load", finish);
      existing.addEventListener("error", reject);
      return;
    }
    const s = document.createElement("script");
    s.id = ID;
    s.async = true;
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false&libraries=services`;
    s.onload = finish;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return cached;
}
