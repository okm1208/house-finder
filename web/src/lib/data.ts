import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { Snapshot } from "./types";

// 데이터 레이어 — 지금은 배치가 저장한 정적 스냅샷(public/data)을 read.
// 나중에 Supabase 로 교체해도 이 함수 시그니처만 유지하면 웹 나머지는 무수정.
export async function loadSnapshot(): Promise<Snapshot> {
  const file = path.join(
    process.cwd(),
    "public",
    "data",
    "neighborhoods.json",
  );
  const raw = await fs.readFile(file, "utf-8");
  return JSON.parse(raw) as Snapshot;
}
