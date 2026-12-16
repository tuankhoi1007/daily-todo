import { invoke } from "@tauri-apps/api/core";
import { loadSettings, saveSettings } from "./db/settingsRepo";
import { accentColors, applyAccent, applyLook, applySurface, applyTheme, prefersReducedMotion, watchSystemTheme } from "./lib/theme";
import { isMacPlatform } from "./lib/settings";
import { msUntilNextLocalMidnight } from "./lib/date";
import { primeTickSound } from "./lib/sound";
import { celebratePanel } from "./components/effects/SparkBurst";
import { useSettingsStore } from "./store/useSettingsStore";
import { useTaskStore } from "./store/useTaskStore";
import { useUiStore } from "./store/useUiStore";
import { openDeadlineCount } from "./lib/deadline";
import { installAvailableUpdate, updatesEnabled } from "./lib/updates";
import { bindWindowEvents, placeInitial, refitDock, startGuide, syncAutostart, toggleFromShortcut } from "./windows/actions";
import { applyShortcut, setShortcutHandler } from "./windows/shortcuts";

let started = false;
let lastPending = 0;
let lastDone = 0;
let seenTasks = false;

function watchAllDone(): void {
  useTaskStore.subscribe((state) => {
    const pending = state.tasks.filter((task) => !task.done).length;
    const done = state.tasks.length - pending;
    if (
      seenTasks &&
      useUiStore.getState().ready &&
      lastPending > 0 &&
      pending === 0 &&
      done > lastDone &&
      state.tasks.length > 0
    ) {
      useUiStore.getState().flashAllDone();
      if (!prefersReducedMotion()) celebratePanel(accentColors());
    }
    lastPending = pending;
    lastDone = done;
    seenTasks = true;
  });
}

function watchDockFit(): void {
  let marks = -1;
  useTaskStore.subscribe((state) => {
    const next = openDeadlineCount([...state.tasks, ...state.upcoming]);
    if (next === marks) return;
    marks = next;
    if (!useUiStore.getState().ready) return;
    void refitDock();
  });
}

function scheduleMidnight(): void {
  window.setTimeout(() => {
    void useTaskStore.getState().maybeRollover().catch((error) => {
      useTaskStore.getState().reportError(error, "Không chuyển được việc sang hôm nay");
    });
    scheduleMidnight();
  }, msUntilNextLocalMidnight() + 250);
}

async function bootOnce(): Promise<void> {
  setShortcutHandler(() => {
    void toggleFromShortcut();
  });
  watchAllDone();
  watchDockFit();
  const settings = await loadSettings();
  useSettingsStore.getState().replace(settings);
  await saveSettings(settings).catch(() => undefined);
  applyTheme(settings.theme);
  applyAccent(settings);
  applySurface(settings.surface);
  applyLook(isMacPlatform());
  watchSystemTheme(() => useSettingsStore.getState().settings.theme);
  const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  useUiStore.getState().setReducedMotion(reducedMedia.matches);
  reducedMedia.addEventListener("change", () => {
    useUiStore.getState().setReducedMotion(reducedMedia.matches);
  });
  primeTickSound();
  await useTaskStore.getState().init();
  if (useSettingsStore.getState().settings.tourSeen) await placeInitial();
  else await startGuide();
  await bindWindowEvents();
  scheduleMidnight();
  try {
    const bound = await applyShortcut(useSettingsStore.getState().settings.shortcut);
    if (bound !== useSettingsStore.getState().settings.shortcut) {
      await useSettingsStore.getState().update({ shortcut: bound });
    }
  } catch (error) {
    useTaskStore.getState().reportError(error, "Không đăng ký được phím tắt");
  }
  try {
    await syncAutostart(useSettingsStore.getState().settings.autostart);
  } catch (error) {
    console.error(error);
  }
  const startupMs = await invoke<number>("startup_elapsed_ms").catch(() => null);
  useUiStore.getState().setReady(startupMs);
  if (updatesEnabled()) void installAvailableUpdate({ quiet: true });
}

export function boot(): Promise<void> {
  if (started) return Promise.resolve();
  started = true;
  return bootOnce().catch((error: unknown) => {
    console.error(error);
    const text = error instanceof Error ? error.message : "Không mở được Glass Daily";
    useUiStore.getState().setBootError(text);
  });
}
