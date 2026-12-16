import { isRegistered, register, unregister } from "@tauri-apps/plugin-global-shortcut";
import { FALLBACK_SHORTCUT } from "../lib/settings";

let active: string | null = null;
let live = false;
let paused = false;
let onPress: () => void = () => undefined;
let tail: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function setShortcutHandler(handler: () => void): void {
  onPress = handler;
}

/** Drops the live hotkey so the settings field can hear the next combo. */
export function suspendShortcut(): Promise<void> {
  paused = true;
  return enqueue(async () => {
    if (!active || !live) return;
    const combo = active;
    live = false;
    await unregister(combo).catch(() => undefined);
  });
}

/** Puts the hotkey back after a cancelled capture. */
export function resumeShortcut(): Promise<void> {
  return enqueue(async () => {
    if (!active) return;
    const combo = active;
    active = null;
    live = false;
    await bindShortcut(combo);
  });
}

/**
 * Registers `requested`. If the system refuses it, falls back to `keep`
 * (the combo the user had before) and then to the built-in fallback.
 */
export function applyShortcut(requested: string, keep: string = FALLBACK_SHORTCUT): Promise<string> {
  return enqueue(() => bindShortcut(requested, keep));
}

async function bindShortcut(requested: string, keep: string = FALLBACK_SHORTCUT): Promise<string> {
  paused = false;
  const order = [...new Set([requested, keep, FALLBACK_SHORTCUT])];
  let last: unknown = null;
  for (const combo of order) {
    try {
      if (active && active !== combo) {
        await unregister(active).catch(() => undefined);
        active = null;
        live = false;
      }
      if (active === combo && live) return combo;
      if (await isRegistered(combo)) await unregister(combo);
      await register(combo, (event) => {
        if (paused || event.state !== "Pressed") return;
        onPress();
      });
      active = combo;
      live = true;
      return combo;
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error("Không đăng ký được phím tắt");
}
