import { invoke } from "@tauri-apps/api/core";
import {
  availableMonitors,
  currentMonitor,
  cursorPosition,
  getCurrentWindow,
  primaryMonitor,
  type Monitor,
} from "@tauri-apps/api/window";

export { primaryMonitor };
import { hotZone, layoutFrame, nearestAnchor, PAD, type Rect, type WindowMode } from "../lib/layout";
import { isMacPlatform } from "../lib/settings";
import { useSettingsStore } from "../store/useSettingsStore";
import { useUiStore } from "../store/useUiStore";
import type { Anchor, WindowMaterial } from "../types";

export type { WindowMode };

let suppressUntil = 0;

export function suppressSnap(): void {
  suppressUntil = Date.now() + 350;
}

export function snapSuppressed(): boolean {
  return Date.now() < suppressUntil;
}

export async function applyLayout(
  mode: WindowMode,
  anchor: Anchor,
  monitor?: Monitor | null,
  rows = 1,
  options?: { shown?: boolean },
): Promise<string | null> {
  const target = monitor ?? (await currentMonitor()) ?? (await primaryMonitor());
  if (!target) return null;
  const frame = layoutFrame(mode, anchor, workArea(target), rows);
  const settings = useSettingsStore.getState().settings;
  const shown = options?.shown ?? useUiStore.getState().phase !== "hidden";
  suppressSnap();
  try {
    await invoke("place_window", {
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
      radius: frame.radius,
      pad: PAD,
      material: settings.material,
      dark: document.documentElement.dataset.theme !== "light",
      flat: settings.surface === "island",
      shown,
      isEdge: mode === "edge",
      rightSide: anchor.endsWith("right"),
    });
  } catch (error) {
    console.error(error);
    const { LogicalPosition, LogicalSize } = await import("@tauri-apps/api/dpi");
    const win = getCurrentWindow();
    await win.setSize(new LogicalSize(frame.width, frame.height));
    await win.setPosition(new LogicalPosition(frame.x, frame.y));
  }
  await updateHotZone(anchor, target);
  return target.name;
}

async function updateHotZone(anchor: Anchor, monitor: Monitor): Promise<void> {
  let zone: number[] | null = null;
  if (useSettingsStore.getState().settings.autoHide) {
    const edge = layoutFrame("edge", anchor, workArea(monitor));
    const screen = {
      x: monitor.position.x,
      y: monitor.position.y,
      width: monitor.size.width,
      height: monitor.size.height,
    };
    const rect = hotZone(anchor, edge, screen, monitor.scaleFactor);
    zone = [rect.x, rect.y, rect.width, rect.height];
  }
  await invoke("set_hot_zone", { zone }).catch(() => undefined);
}

/** Lets clicks fall through to the apps underneath while the widget is hidden. */
export async function setPassThrough(enabled: boolean): Promise<void> {
  await getCurrentWindow()
    .setIgnoreCursorEvents(enabled)
    .catch(() => undefined);
}

/** True when the pointer is outside the window, with a small grace margin. */
export async function cursorOutside(grace = 4): Promise<boolean> {
  const win = getCurrentWindow();
  const [cursor, position, size, scale] = await Promise.all([
    cursorPosition(),
    win.outerPosition(),
    win.outerSize(),
    win.scaleFactor(),
  ]);
  const margin = grace * scale;
  return (
    cursor.x < position.x - margin ||
    cursor.y < position.y - margin ||
    cursor.x > position.x + size.width + margin ||
    cursor.y > position.y + size.height + margin
  );
}

export async function monitorByName(name: string | null): Promise<Monitor | null> {
  if (!name) return null;
  const monitors = await availableMonitors();
  return monitors.find((monitor) => monitor.name === name) ?? null;
}

export async function detectAnchor(): Promise<{ anchor: Anchor; monitor: Monitor } | null> {
  const monitors = await availableMonitors();
  if (monitors.length === 0) return null;
  const win = getCurrentWindow();
  const position = await win.outerPosition();
  const size = await win.outerSize();
  const centerX = position.x + size.width / 2;
  const centerY = position.y + size.height / 2;
  const monitor = monitorAt(monitors, centerX, centerY) ?? (await primaryMonitor());
  if (!monitor) return null;
  const work = workArea(monitor);
  const scale = monitor.scaleFactor;
  return {
    anchor: nearestAnchor(centerX / scale, centerY / scale, work),
    monitor,
  };
}

export async function isNearFrame(mode: WindowMode, anchor: Anchor, monitor: Monitor, rows = 1): Promise<boolean> {
  const frame = layoutFrame(mode, anchor, workArea(monitor), rows);
  const position = await getCurrentWindow().outerPosition();
  const scale = monitor.scaleFactor;
  const tolerance = 8 * scale;
  return (
    Math.abs(position.x - frame.x * scale) <= tolerance &&
    Math.abs(position.y - frame.y * scale) <= tolerance
  );
}

export async function stripFrame(): Promise<void> {
  await invoke("hide_caption").catch(() => undefined);
}

export async function applyMaterial(material: WindowMaterial): Promise<void> {
  document.documentElement.dataset.material = material;
}

/** Drops or restores the native macOS sheet. Windows ignores this. */
export async function setWidgetVisible(visible: boolean): Promise<void> {
  await invoke("set_widget_visible", { visible }).catch(() => undefined);
}

/** Tallest macOS menu bar (notched MacBooks), in logical pixels. */
const MAC_MENU_BAR = 38;

function workArea(monitor: Monitor): Rect {
  const scale = monitor.scaleFactor;
  const position = monitor.workArea.position.toLogical(scale);
  const size = monitor.workArea.size.toLogical(scale);
  const area = { x: position.x, y: position.y, width: size.width, height: size.height };
  // Over a fullscreen app macOS reports no menu bar, yet it still slides down
  // there. Keep that band free so the tab is not parked under it.
  if (isMacPlatform() && monitor.workArea.position.y - monitor.position.y < scale) {
    area.y += MAC_MENU_BAR;
    area.height = Math.max(1, area.height - MAC_MENU_BAR);
  }
  return area;
}

function monitorAt(monitors: Monitor[], x: number, y: number): Monitor | null {
  return (
    monitors.find((monitor) => {
      const left = monitor.position.x;
      const top = monitor.position.y;
      return x >= left && y >= top && x < left + monitor.size.width && y < top + monitor.size.height;
    }) ?? null
  );
}
