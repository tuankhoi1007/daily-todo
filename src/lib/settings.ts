import {
  ANCHORS,
  COMPLETION_EFFECTS,
  MATERIALS,
  SURFACES,
  THEMES,
  type Anchor,
  type CompletionEffect,
  type Settings,
  type Surface,
  type ThemeMode,
  type WindowMaterial,
} from "../types";

/** Ctrl+Alt+Space. On macOS that same combo is Finder's search window. */
export const WINDOWS_SHORTCUT = "CommandOrControl+Alt+Space";
/** Option+Shift+Command+D. Stays off Finder and Spotlight. */
export const MAC_SHORTCUT = "CommandOrControl+Alt+Shift+D";
export const FALLBACK_SHORTCUT = "CommandOrControl+Alt+T";

export const SETTINGS_VERSION = 7;

export function isMacPlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
}

export function defaultShortcut(mac = isMacPlatform()): string {
  return mac ? MAC_SHORTCUT : WINDOWS_SHORTCUT;
}

export const DEFAULT_SHORTCUT = defaultShortcut();

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  anchor: "top-left",
  monitorName: null,
  effect: "glowslide",
  sinkTint: "plain",
  sound: false,
  collapseOnBlur: true,
  autoHide: true,
  material: "clear",
  theme: "system",
  surface: "glass",
  accentFrom: "#7C5CFF",
  accentTo: "#4FD1FF",
  shortcut: DEFAULT_SHORTCUT,
  autostart: false,
  doneCollapsed: false,
  tourSeen: false,
};

export function sanitizeSettings(raw: unknown): Settings {
  if (raw == null || typeof raw !== "object") return { ...DEFAULT_SETTINGS };
  const value = raw as Partial<Settings>;
  const version = typeof value.version === "number" ? value.version : 1;
  // Version 1 saved acrylic as the default; move those users onto clear glass.
  const legacy = version < 2;
  // Version 3 made the widget an auto-hiding tab on the top-left edge.
  const beforeAutoHide = version < 3;
  const storedEffect = (value as { effect?: unknown }).effect;
  const rawEffect = storedEffect === "glow" || storedEffect === "slide" ? "glowslide" : storedEffect;
  return {
    version: SETTINGS_VERSION,
    anchor: beforeAutoHide ? DEFAULT_SETTINGS.anchor : oneOf(value.anchor, ANCHORS, DEFAULT_SETTINGS.anchor),
    monitorName: typeof value.monitorName === "string" && value.monitorName ? value.monitorName : null,
    effect: version < 4 ? "glowslide" : oneOf(rawEffect, COMPLETION_EFFECTS, DEFAULT_SETTINGS.effect),
    sinkTint: value.sinkTint === "color" ? "color" : "plain",
    sound: value.sound === true,
    collapseOnBlur: version < 7 ? true : value.collapseOnBlur === true,
    autoHide: beforeAutoHide ? true : value.autoHide !== false,
    material: legacy ? DEFAULT_SETTINGS.material : oneOf(value.material, MATERIALS, DEFAULT_SETTINGS.material),
    theme: oneOf(value.theme, THEMES, DEFAULT_SETTINGS.theme),
    surface: oneOf(value.surface, SURFACES, DEFAULT_SETTINGS.surface),
    accentFrom: color(value.accentFrom, DEFAULT_SETTINGS.accentFrom),
    accentTo: color(value.accentTo, DEFAULT_SETTINGS.accentTo),
    shortcut: resolveShortcut(value.shortcut, version),
    autostart: value.autostart === true,
    doneCollapsed: value.doneCollapsed === true,
    tourSeen: version < 5 ? true : value.tourSeen === true,
  };
}

export function formatShortcut(shortcut: string): string {
  if (!isMacPlatform()) return shortcut.replace("CommandOrControl", "Ctrl");
  const parts = shortcut.split("+");
  const key = parts[parts.length - 1] ?? "";
  const mods = new Set(parts.slice(0, -1));
  const symbols = [
    mods.has("Alt") ? "⌥" : "",
    mods.has("Shift") ? "⇧" : "",
    mods.has("CommandOrControl") || mods.has("Command") || mods.has("Control") ? "⌘" : "",
  ].join("");
  return `${symbols}${key}`;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

/** Keeps a shortcut the user picked. The old macOS default is Finder's search, so that one moves. */
export function resolveShortcut(value: unknown, version: number, mac = isMacPlatform()): string {
  const fallback = defaultShortcut(mac);
  if (typeof value !== "string" || value.length > 80 || !value.includes("+")) return fallback;
  if (mac && version < 6 && value === WINDOWS_SHORTCUT) return MAC_SHORTCUT;
  return value;
}

export type { Anchor, CompletionEffect, Settings, Surface, ThemeMode, WindowMaterial };
