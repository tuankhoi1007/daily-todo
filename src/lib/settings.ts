import {
  ANCHORS,
  COMPLETION_EFFECTS,
  MATERIALS,
  THEMES,
  type Anchor,
  type CompletionEffect,
  type Settings,
  type ThemeMode,
  type WindowMaterial,
} from "../types";

export const DEFAULT_SHORTCUT = "CommandOrControl+Alt+Space";
export const FALLBACK_SHORTCUT = "CommandOrControl+Alt+T";

export const SETTINGS_VERSION = 5;

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  anchor: "top-left",
  monitorName: null,
  effect: "glowslide",
  sinkTint: "plain",
  sound: false,
  collapseOnBlur: false,
  autoHide: true,
  material: "clear",
  theme: "system",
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
    collapseOnBlur: value.collapseOnBlur === true,
    autoHide: beforeAutoHide ? true : value.autoHide !== false,
    material: legacy ? DEFAULT_SETTINGS.material : oneOf(value.material, MATERIALS, DEFAULT_SETTINGS.material),
    theme: oneOf(value.theme, THEMES, DEFAULT_SETTINGS.theme),
    accentFrom: color(value.accentFrom, DEFAULT_SETTINGS.accentFrom),
    accentTo: color(value.accentTo, DEFAULT_SETTINGS.accentTo),
    shortcut: shortcut(value.shortcut),
    autostart: value.autostart === true,
    doneCollapsed: value.doneCollapsed === true,
    tourSeen: version < 5 ? true : value.tourSeen === true,
  };
}

export function formatShortcut(shortcut: string): string {
  const mod = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "Cmd" : "Ctrl";
  return shortcut.replace("CommandOrControl", mod);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function shortcut(value: unknown): string {
  if (typeof value !== "string" || value.length > 80 || !value.includes("+")) return DEFAULT_SETTINGS.shortcut;
  return value;
}

export type { Anchor, CompletionEffect, Settings, ThemeMode, WindowMaterial };
