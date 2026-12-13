import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export type UpdatePhase =
  | { state: "idle" }
  | { state: "dev" }
  | { state: "checking" }
  | { state: "current" }
  | { state: "downloading"; version: string; received: number; total: number | null }
  | { state: "ready"; version: string }
  | { state: "error"; message: string };

type Listener = (phase: UpdatePhase) => void;

let phase: UpdatePhase = { state: "idle" };
let inflight: Promise<void> | null = null;
const listeners = new Set<Listener>();

export function updatesEnabled(
  prod = import.meta.env.PROD,
  inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window,
): boolean {
  return prod && inTauri;
}

export function updateStatusText(current: UpdatePhase): string {
  switch (current.state) {
    case "idle":
      return "Tự kiểm tra mỗi lần mở.";
    case "dev":
      return "Bản dev không tự cài đè.";
    case "checking":
      return "Đang kiểm tra…";
    case "current":
      return "Đang là bản mới nhất.";
    case "downloading": {
      if (current.total && current.total > 0) {
        const percent = Math.min(100, Math.round((current.received / current.total) * 100));
        return `Đang tải bản ${current.version}… ${percent}%`;
      }
      return `Đang tải bản ${current.version}…`;
    }
    case "ready":
      return `Đã cài bản ${current.version}. Đang mở lại…`;
    case "error":
      return current.message;
  }
}

export function updateFailureMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error ?? "");
  if (/signature|pubkey|minisign/i.test(text)) return "Chữ ký bản mới không khớp.";
  if (/404|not found|release json/i.test(text)) return "Chưa có gói cập nhật trên bản phát hành mới nhất.";
  if (/network|fetch|dns|timed? ?out|offline|os error|connection/i.test(text)) return "Không kiểm tra được bản mới.";
  return "Không cập nhật được.";
}

export function subscribeUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(phase);
  return () => listeners.delete(listener);
}

function setPhase(next: UpdatePhase): void {
  phase = next;
  for (const listener of listeners) listener(next);
}

/** Looks for a newer signed release. A quiet check stays silent when GitHub has nothing to install yet. */
export function installAvailableUpdate(options?: { quiet?: boolean }): Promise<void> {
  if (!updatesEnabled()) {
    setPhase({ state: "dev" });
    return Promise.resolve();
  }
  if (inflight) return inflight;
  const quiet = options?.quiet ?? false;
  inflight = run(quiet).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function run(quiet: boolean): Promise<void> {
  setPhase({ state: "checking" });
  try {
    const update = await check();
    if (!update) {
      setPhase({ state: "current" });
      return;
    }
    let received = 0;
    let total: number | null = null;
    setPhase({ state: "downloading", version: update.version, received, total });
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") {
        total = event.data.contentLength ?? null;
      } else if (event.event === "Progress") {
        received += event.data.chunkLength;
      }
      setPhase({ state: "downloading", version: update.version, received, total });
    });
    setPhase({ state: "ready", version: update.version });
    await relaunch();
  } catch (error) {
    console.error(error);
    if (quiet) {
      setPhase({ state: "idle" });
      return;
    }
    setPhase({ state: "error", message: updateFailureMessage(error) });
  }
}
