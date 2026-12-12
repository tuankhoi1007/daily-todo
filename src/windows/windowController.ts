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
import { islandExtra, markSlots, openDeadlineCount } from "../lib/deadline";
import { hotZone, layoutFrame, PAD, restingPlace, type Rect, type WindowMode } from "../lib/layout";
import { isMacPlatform } from "../lib/settings";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import { isHorizontalDock, type Dock, type Hinge, type WindowMaterial } from "../types";

export type { WindowMode };

let suppressUntil = 0;

export function suppressSnap(): void {
  suppressUntil = Date.now() + 350;
}

export function snapSuppressed(): boolean {
  return Date.now() < suppressUntil;
}

let dragUntil = 0;

/**
 * Marks a window drag as running. Native drags swallow the pointer-up, so the
 * mark simply runs out unless move events keep extending it.
 */
export function markDragging(ms = 1500): void {
  dragUntil = Math.max(dragUntil, Date.now() + ms);
}

export function endDragging(): void {
  dragUntil = 0;
}

export function isDragging(): boolean {
  return Date.now() < dragUntil;
}

function edgeOffsetNow(): number | null {
  return useSettingsStore.getState().settings.edgeOffset;
}

function hingeNow(): Hinge {
  return useSettingsStore.getState().settings.hinge;
}

function marksNow(): number {
  const { tasks, upcoming } = useTaskStore.getState();
  return markSlots(openDeadlineCount([...tasks, ...upcoming]));
}

function extraNow(dock: Dock): number {
  const ids = useUiStore.getState().compactIds;
  const tasks = useTaskStore.getState().tasks;
  const rows = ids.filter((id) => {
    const task = tasks.find((item) => item.id === id);
    return Boolean(task && !task.done && task.deadlineAt);
  }).length;
  return islandExtra(isHorizontalDock(dock), rows) + Math.max(0, useUiStore.getState().compactExtra);
}

export async function applyLayout(
  mode: WindowMode,
  dock: Dock,
  monitor?: Monitor | null,
  rows = 1,
  options?: { shown?: boolean; offset?: number | null; hinge?: Hinge },
): Promise<string | null> {
  const target = monitor ?? (await currentMonitor()) ?? (await primaryMonitor());
  if (!target) return null;
  const offset = options && "offset" in options ? (options.offset ?? null) : edgeOffsetNow();
  const hinge = options?.hinge ?? hingeNow();
  const marks = marksNow();
  const frame = layoutFrame(mode, dock, workArea(target), rows, offset, {
    hinge,
    marks,
    extra: mode === "compact" ? extraNow(dock) : 0,
  });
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
      dock,
    });
  } catch (error) {
    console.error(error);
    const { LogicalPosition, LogicalSize } = await import("@tauri-apps/api/dpi");
    const win = getCurrentWindow();
    await win.setSize(new LogicalSize(frame.width, frame.height));
    await win.setPosition(new LogicalPosition(frame.x, frame.y));
  }
  await updateHotZone(dock, target, offset, hinge, marks);
  return target.name;
}

async function updateHotZone(
  dock: Dock,
  monitor: Monitor,
  offset: number | null,
  hinge: Hinge,
  marks: number,
): Promise<void> {
  let zone: number[] | null = null;
  if (useSettingsStore.getState().settings.autoHide) {
    const work = workArea(monitor);
    const edge = layoutFrame("edge", dock, work, 1, offset, { hinge, marks });
    const screen = {
      x: monitor.position.x,
      y: monitor.position.y,
      width: monitor.size.width,
      height: monitor.size.height,
    };
    const rect = hotZone(dock, edge, screen, monitor.scaleFactor, work);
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

/** The screen edge and position the window would rest at from where it is now. */
export async function detectPlace(): Promise<{ dock: Dock; hinge: Hinge; offset: number; monitor: Monitor } | null> {
  const monitors = await availableMonitors();
  if (monitors.length === 0) return null;
  const win = getCurrentWindow();
  const position = await win.outerPosition();
  const size = await win.outerSize();
  const centerX = position.x + size.width / 2;
  const centerY = position.y + size.height / 2;
  const monitor = monitorAt(monitors, centerX, centerY) ?? (await primaryMonitor());
  if (!monitor) return null;
  const scale = monitor.scaleFactor;
  const rect = {
    x: position.x / scale,
    y: position.y / scale,
    width: size.width / scale,
    height: size.height / scale,
  };
  return { ...restingPlace(rect, workArea(monitor), marksNow()), monitor };
}

export async function isNearFrame(
  mode: WindowMode,
  dock: Dock,
  monitor: Monitor,
  rows = 1,
  offset: number | null = edgeOffsetNow(),
  hinge: Hinge = hingeNow(),
): Promise<boolean> {
  const frame = layoutFrame(mode, dock, workArea(monitor), rows, offset, {
    hinge,
    marks: marksNow(),
    extra: mode === "compact" ? extraNow(dock) : 0,
  });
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

/** Keeps the hidden macOS window up for the faint edge line. Windows ignores this. */
export async function setEdgeHint(on: boolean): Promise<void> {
  await invoke("set_edge_hint", { on }).catch(() => undefined);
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
