"use client";

import { useEffect, useRef, useState } from "react";
import { copyToClipboard } from "@/lib/notionExport";

/** 클릭 시 getText() 결과를 클립보드에 복사하고 "복사됨!" 을 잠깐 표시 */
export function CopyButton({
  getText,
  label = "Notion에 복사",
  className = "",
}: {
  getText: () => string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const onClick = async () => {
    const ok = await copyToClipboard(getText());
    setState(ok ? "done" : "fail");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1800);
  };

  const text =
    state === "done" ? "복사됨!" : state === "fail" ? "복사 실패" : `📋 ${label}`;

  return (
    <button
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
        state === "done"
          ? "bg-emerald-500/20 text-emerald-300"
          : state === "fail"
            ? "bg-rose-500/20 text-rose-300"
            : "bg-ink-800 text-ink-300 hover:bg-ink-700"
      } ${className}`}
      title="Notion 등에 붙여넣을 수 있게 마크다운으로 복사"
    >
      {text}
    </button>
  );
}
