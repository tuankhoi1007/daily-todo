import { isRegistered, register, unregister } from "@tauri-apps/plugin-global-shortcut";
import { FALLBACK_SHORTCUT } from "../lib/settings";

let active: string | null = null;
let onPress: () => void = () => undefined;

export function setShortcutHandler(handler: () => void): void {
  onPress = handler;
}

export async function applyShortcut(requested: string): Promise<string> {
  const order = requested === FALLBACK_SHORTCUT ? [requested] : [requested, FALLBACK_SHORTCUT];
  let last: unknown = null;
  for (const combo of order) {
    try {
      if (active && active !== combo) {
        await unregister(active).catch(() => undefined);
        active = null;
      }
      if (active === combo) return combo;
      if (await isRegistered(combo)) await unregister(combo);
      await register(combo, (event) => {
        if (event.state === "Pressed") onPress();
      });
      active = combo;
      return combo;
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error("Không đăng ký được phím tắt");
}
