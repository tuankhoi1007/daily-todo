import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { formatShortcut, isMacPlatform } from "../lib/settings";
import { applyAccent, applySurface, applyTheme, prefersReducedMotion } from "../lib/theme";
import { useSettingsStore } from "../store/useSettingsStore";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";
import type { Phase, Settings, View } from "../types";
import { applyShortcut } from "./shortcuts";
import {
  applyLayout,
  applyMaterial,
  cursorOutside,
  detectPlace,
  endDragging,
  isDragging,
  isNearFrame,
  markDragging,
  monitorByName,
  primaryMonitor,
  setEdgeHint,
  setPassThrough,
  setWidgetVisible,
  snapSuppressed,
  stripFrame,
  type WindowMode,
} from "./windowController";

const LEAVE_POLL_MS = 180;
/** Polls outside the window before the tab slides away (about half a second). */
const EDGE_LEAVE_POLLS = 3;
/** A tab shown from the tray hides again if the cursor never comes to it. */
const UNTOUCHED_MS = 2500;

let queue: Promise<void> = Promise.resolve();

function run(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task, task);
  return queue;
}

function phaseNow(): Phase {
  return useUiStore.getState().phase;
}

function modeNow(): WindowMode {
  const phase = phaseNow();
  if (phase === "guide") return "guide";
  if (phase === "expanded") return "expanded";
  if (phase === "compact") return "compact";
  return "edge";
}

function rowsNow(): number {
  return useUiStore.getState().compactIds.length;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function dockNow() {
  return useSettingsStore.getState().settings.dock;
}

function autoHide(): boolean {
  return useSettingsStore.getState().settings.autoHide;
}

async function ensureVisible(focus: boolean): Promise<void> {
  const win = getCurrentWindow();
  if (!(await win.isVisible())) await win.show();
  if (focus) await win.setFocus();
}

async function fadeOut(): Promise<void> {
  if (phaseNow() === "leaving") return;
  useUiStore.getState().setPhase("leaving");
  await delay(prefersReducedMotion() ? 0 : 160);
}

async function toEdgeNow(fade: boolean): Promise<void> {
  stopLeaveWatch();
  const phase = phaseNow();
  if (phase === "edge") return;
  await setPassThrough(false);
  if (phase === "hidden") await setWidgetVisible(true);
  if (phase !== "hidden") {
    if (fade) await fadeOut();
    await applyLayout("edge", dockNow());
    useUiStore.getState().setCompactIds([]);
  }
  useUiStore.getState().setPhase("edge");
}

async function hideNow(fade: boolean): Promise<void> {
  stopLeaveWatch();
  const phase = phaseNow();
  if (phase === "hidden") return;
  if (fade) await fadeOut();
  useUiStore.getState().setCompactIds([]);
  useUiStore.getState().setPhase("hidden");
  // Always park on the screen side: a drag cut short can leave the window
  // mid-screen, and the reveal strip follows wherever the window is.
  await applyLayout("edge", dockNow(), null, 1, { shown: false });
  await setPassThrough(true);
  await setWidgetVisible(false);
}

/** Where the widget goes when the user is done with it. */
function restNow(fade: boolean): Promise<void> {
  return autoHide() ? hideNow(fade) : toEdgeNow(fade);
}

async function revealNow(): Promise<void> {
  if (phaseNow() !== "hidden") return;
  await applyLayout("edge", dockNow(), null, 1, { shown: true });
  await setWidgetVisible(true);
  // On macOS, setWidgetVisible orders the window front over all Spaces without stealing focus.
  if (!isMacPlatform()) await ensureVisible(false);
  await toEdgeNow(false);
  if (autoHide()) startLeaveWatch("edge", EDGE_LEAVE_POLLS);
}

async function expandNow(options?: { focusAdd?: boolean; view?: View; openTaskId?: string }): Promise<void> {
  stopLeaveWatch();
  await setPassThrough(false);
  if (options?.view) useUiStore.getState().setView(options.view);
  if (phaseNow() !== "expanded") {
    await applyLayout("expanded", dockNow(), null, 1, { shown: true });
    useUiStore.getState().setPhase("expanded");
  }
  if (options?.openTaskId) {
    useUiStore.getState().setView("today");
    useUiStore.getState().setOpenTaskId(options.openTaskId);
  }
  if (options?.focusAdd) useUiStore.getState().requestAddFocus();
  await ensureVisible(true);
}

export function expand(options?: { focusAdd?: boolean; view?: View; openTaskId?: string }): Promise<void> {
  return run(() => expandNow(options));
}

export function collapse(): Promise<void> {
  return run(() => restNow(true));
}

export function openSettings(): Promise<void> {
  return run(() => expandNow({ view: "settings" }));
}

/** Click on the edge tab: open the quick tick card. It stays until a click lands outside it. */
export function openCompact(): Promise<void> {
  return run(async () => {
    const phase = phaseNow();
    if (phase !== "edge" && phase !== "hidden") return;
    stopLeaveWatch();
    const ids = useTaskStore
      .getState()
      .tasks.filter((task) => !task.done)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((task) => task.id);
    useUiStore.getState().setCompactIds(ids);
    await setPassThrough(false);
    await applyLayout("compact", dockNow(), null, ids.length, { shown: true });
    useUiStore.getState().setPhase("compact");
    // The card closes on losing focus, so it has to hold focus first.
    await ensureVisible(true);
  });
}

export function closeCompact(): Promise<void> {
  return restFrom("compact");
}

/** Rests only if nothing else moved the widget on in the meantime. */
function restFrom(expected: Phase): Promise<void> {
  return run(async () => {
    if (phaseNow() !== expected) return;
    await restNow(true);
  });
}

let leaveTimer = 0;

/**
 * The webview does not reliably see the pointer leave a window it does not
 * own focus for, so the auto-hiding tab polls the cursor instead.
 */
function startLeaveWatch(phase: Phase, polls: number): void {
  stopLeaveWatch();
  const started = Date.now();
  let entered = false;
  let outsideCount = 0;
  leaveTimer = window.setInterval(() => {
    if (isDragging()) {
      outsideCount = 0;
      return;
    }
    void cursorOutside()
      .then((outside) => {
        if (!outside) {
          entered = true;
          outsideCount = 0;
          return;
        }
        if (!entered && Date.now() - started < UNTOUCHED_MS) return;
        outsideCount += 1;
        if (outsideCount >= polls) void restFrom(phase);
      })
      .catch(() => undefined);
  }, LEAVE_POLL_MS);
}

function stopLeaveWatch(): void {
  window.clearInterval(leaveTimer);
  leaveTimer = 0;
}

export function toggleFromShortcut(): Promise<void> {
  return run(async () => {
    if (phaseNow() === "guide") return;
    const win = getCurrentWindow();
    if (!(await win.isVisible())) {
      await expandNow();
      return;
    }
    if (phaseNow() === "expanded") await restNow(true);
    else await expandNow();
  });
}

export function showCollapsed(): Promise<void> {
  return run(async () => {
    if (phaseNow() === "hidden") {
      await revealNow();
      return;
    }
    await ensureVisible(false);
    await toEdgeNow(false);
  });
}

export function toggleVisibility(): Promise<void> {
  return run(async () => {
    const win = getCurrentWindow();
    if (autoHide()) {
      if (phaseNow() === "hidden") {
        await revealNow();
      } else if (!(await win.isVisible())) {
        await ensureVisible(false);
        await toEdgeNow(false);
      } else {
        await hideNow(true);
      }
      return;
    }
    if (await win.isVisible()) {
      await toEdgeNow(false);
      await win.hide();
      return;
    }
    await toEdgeNow(false);
    await win.show();
  });
}

async function placeAt(mode: WindowMode, shown = true): Promise<void> {
  const { settings, update } = useSettingsStore.getState();
  await applyMaterial(settings.material);
  let monitor = await monitorByName(settings.monitorName);
  let dock = settings.dock;
  let hinge = settings.hinge;
  if (!monitor) {
    monitor = await primaryMonitor();
    if (settings.monitorName) {
      dock = "left";
      hinge = "start";
    }
  }
  const name = await applyLayout(mode, dock, monitor, mode === "compact" ? rowsNow() : 1, { shown, hinge });
  if (name !== settings.monitorName || dock !== settings.dock || hinge !== settings.hinge) {
    await update({ dock, hinge, monitorName: name });
  }
}

export async function placeInitial(): Promise<void> {
  const hidden = autoHide();
  await setEdgeHint(useSettingsStore.getState().settings.edgeHint);
  await placeAt("edge", !hidden);
  if (hidden) {
    useUiStore.getState().setPhase("hidden");
    await setPassThrough(true);
    await setWidgetVisible(false);
  } else {
    useUiStore.getState().setPhase("edge");
    await setWidgetVisible(true);
  }
  await getCurrentWindow().setAlwaysOnTop(true);
}

/** First-run card, parked on the same corner the hidden tab uses. */
export function startGuide(): Promise<void> {
  return run(async () => {
    stopLeaveWatch();
    await placeAt("guide");
    await setPassThrough(false);
    useUiStore.getState().setGuideStep(0);
    useUiStore.getState().setPhase("guide");
    await getCurrentWindow().setAlwaysOnTop(true);
    await ensureVisible(true);
  });
}

async function finishGuideNow(): Promise<void> {
  await useSettingsStore.getState().update({ tourSeen: true });
  await restNow(true);
}

export function finishGuide(): Promise<void> {
  return run(() => finishGuideNow());
}

/**
 * After a drag, or a drag cut short, slide the widget onto the nearer screen
 * side at the height it was dropped. Runs in every phase, hidden included,
 * so a stray window can always be found again from the screen edge.
 */
export function snapToNearest(): Promise<void> {
  return run(async () => {
    if (snapSuppressed()) return;
    endDragging();
    const detected = await detectPlace();
    if (!detected) return;
    const mode = modeNow();
    const current = useSettingsStore.getState().settings;
    const samePlace =
      current.dock === detected.dock &&
      current.hinge === detected.hinge &&
      current.monitorName === detected.monitor.name &&
      current.edgeOffset !== null &&
      Math.abs(current.edgeOffset - detected.offset) < 0.002;
    if (samePlace && (await isNearFrame(mode, detected.dock, detected.monitor, rowsNow(), detected.offset, detected.hinge))) {
      return;
    }
    await useSettingsStore.getState().update({
      dock: detected.dock,
      hinge: detected.hinge,
      edgeOffset: detected.offset,
    });
    const name = await applyLayout(mode, detected.dock, detected.monitor, rowsNow(), {
      shown: phaseNow() !== "hidden",
      offset: detected.offset,
      hinge: detected.hinge,
    });
    if (name !== useSettingsStore.getState().settings.monitorName) {
      await useSettingsStore.getState().update({ monitorName: name });
    }
  });
}

/** Rebuilds the native glass after the system switches between light and dark. */
export function refreshGlass(): Promise<void> {
  return run(async () => {
    if (!useUiStore.getState().ready || isDragging()) return;
    await applyLayout(modeNow(), dockNow(), null, rowsNow());
  });
}

/** Resizes the edge or the hover card when deadlines appear or leave. */
export function refitDock(): Promise<void> {
  return run(async () => {
    if (isDragging() || snapSuppressed()) return;
    const phase = phaseNow();
    if (phase === "expanded" || phase === "guide" || phase === "leaving") return;
    const shown = phase !== "hidden";
    await applyLayout(phase === "compact" ? "compact" : "edge", dockNow(), null, rowsNow(), { shown });
  });
}

/** Adds from the hover card without opening the panel. Today's tasks join the card. */
export function addFromCompact(title: string, date: string, deadlineAt?: string | null): Promise<boolean> {
  return new Promise((resolve) => {
    void run(async () => {
      const task = await useTaskStore.getState().add(title, date, deadlineAt);
      resolve(Boolean(task));
      if (!task || task.date !== useTaskStore.getState().today || phaseNow() !== "compact") return;
      const tasks = useTaskStore.getState().tasks;
      const ids = useUiStore.getState().compactIds.filter((id) => id !== task.id);
      const doneIds = new Set(tasks.filter((item) => item.done).map((item) => item.id));
      const firstDone = ids.findIndex((id) => doneIds.has(id));
      const at = firstDone < 0 ? ids.length : firstDone;
      const next = [...ids.slice(0, at), task.id, ...ids.slice(at)];
      useUiStore.getState().setCompactIds(next);
      await applyLayout("compact", dockNow(), null, next.length, { shown: true });
    });
  });
}

export async function bindWindowEvents(): Promise<() => void> {
  const win = getCurrentWindow();
  let timer = 0;
  const unmoved = await win.onMoved(() => {
    if (snapSuppressed()) return;
    // Keep the auto-hide away while the window is still being moved.
    markDragging(600);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void snapToNearest();
    }, 180);
  });
  const unfocus = await win.onFocusChanged(({ payload: focused }) => {
    if (focused) {
      void stripFrame();
      void useTaskStore.getState().maybeRollover();
      return;
    }
    if (phaseNow() === "compact") {
      void restFrom("compact");
      return;
    }
    if (!useSettingsStore.getState().settings.collapseOnBlur) return;
    if (phaseNow() === "expanded") void restFrom("expanded");
  });
  const unhot = await listen("hot-edge", () => {
    void run(revealNow);
  });
  const untray = await listen<string>("tray-action", (event) => {
    if (event.payload === "toggle-visibility") void toggleVisibility();
    if (event.payload === "show") void showCollapsed();
    if (event.payload === "expand") void expand();
    if (event.payload === "settings") void openSettings();
  });
  const onVisibility = () => {
    if (document.visibilityState === "visible") void useTaskStore.getState().maybeRollover();
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.clearTimeout(timer);
    stopLeaveWatch();
    unmoved();
    unfocus();
    unhot();
    untray();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export async function syncAutostart(wanted: boolean): Promise<void> {
  const enabled = await isEnabled();
  if (wanted === enabled) return;
  if (wanted) await enable();
  else await disable();
}

export async function commitSettings(partial: Partial<Settings>): Promise<void> {
  const prev = useSettingsStore.getState().settings;
  await useSettingsStore.getState().update(partial);
  const next = useSettingsStore.getState().settings;
  if (partial.theme) applyTheme(next.theme);
  if (partial.accentFrom || partial.accentTo) applyAccent(next);
  if (partial.surface) applySurface(next.surface);
  if (partial.material) await applyMaterial(next.material);
  if (
    partial.dock ||
    partial.hinge ||
    "edgeOffset" in partial ||
    partial.material ||
    partial.theme ||
    partial.surface ||
    typeof partial.autoHide === "boolean"
  ) {
    const name = await applyLayout(modeNow(), next.dock, null, rowsNow());
    if (name !== next.monitorName) await useSettingsStore.getState().update({ monitorName: name });
  }
  if (typeof partial.edgeHint === "boolean") {
    await setEdgeHint(next.edgeHint);
  }
  if (partial.autoHide === false && phaseNow() === "hidden") await run(() => toEdgeNow(false));
  if (partial.shortcut) {
    try {
      const bound = await applyShortcut(next.shortcut, prev.shortcut);
      if (bound !== next.shortcut) {
        await useSettingsStore.getState().update({ shortcut: bound });
        const kept = bound === prev.shortcut ? "vẫn giữ" : "đã chuyển sang";
        useTaskStore.getState().reportError(
          new Error(`${formatShortcut(next.shortcut)} đang bị app khác dùng, ${kept} ${formatShortcut(bound)}`),
        );
      }
    } catch (error) {
      await useSettingsStore.getState().update({ shortcut: prev.shortcut });
      useTaskStore.getState().reportError(error, "Không đăng ký được phím tắt");
    }
  }
  if (typeof partial.autostart === "boolean") {
    try {
      await syncAutostart(next.autostart);
    } catch (error) {
      await useSettingsStore.getState().update({ autostart: prev.autostart });
      useTaskStore.getState().reportError(error, "Không đổi được chạy khi đăng nhập");
    }
  }
}
