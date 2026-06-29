"use client";

import { useEffect, useState } from "react";

// 억 단위 예산 입력. 타이핑 중에는 보정하지 않고, Enter/포커스아웃 때만 commit.
export function EokInput({
  valueManwon,
  onCommit,
  ariaLabel,
}: {
  valueManwon: number;
  onCommit: (manwon: number) => void;
  ariaLabel: string;
}) {
  const asEok = () => String(Math.round((valueManwon / 10000) * 100) / 100);
  const [draft, setDraft] = useState(asEok());

  // 외부 값(슬라이더/프리셋) 변경 시 입력창 동기화
  useEffect(() => {
    setDraft(asEok());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueManwon]);

  const commit = () => {
    const v = parseFloat(draft.replace(/[^0-9.]/g, ""));
    if (!isNaN(v) && v > 0) onCommit(Math.round(v * 10000));
    else setDraft(asEok()); // 빈/이상값이면 원복
  };

  return (
    <div className="flex flex-1 items-center rounded-lg border border-white/10 bg-ink-800 px-2 focus-within:border-brand-500">
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="w-full bg-transparent py-1.5 text-right text-sm text-ink-100 outline-none tabular-nums"
        aria-label={ariaLabel}
      />
      <span className="pl-1 text-xs text-ink-400">억</span>
    </div>
  );
}
