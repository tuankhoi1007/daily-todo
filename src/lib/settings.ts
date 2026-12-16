import {
  ANCHORS,
  COMPLETION_EFFECTS,
  DEADLINE_STYLES,
  DOCKS,
  HINGES,
  MATERIALS,
  SURFACES,
  THEMES,
  type Anchor,
  type CompletionEffect,
  type DeadlineStyle,
  type Dock,
  type Hinge,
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

export const SETTINGS_VERSION = 8;

export function isMacPlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
}

export function defaultShortcut(mac = isMacPlatform()): string {
  return mac ? MAC_SHORTCUT : WINDOWS_SHORTCUT;
}

export const DEFAULT_SHORTCUT = defaultShortcut();

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  dock: "left",
  hinge: "start",
  edgeOffset: null,
  deadlineStyle: "glass",
  monitorName: null,
  effect: "glowslide",
  sinkTint: "plain",
  sound: false,
  collapseOnBlur: true,
  autoHide: true,
  edgeHint: true,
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
  const place = migrateDock(value, version);
  // Mica looked the same as the other blurs and was folded into the frosted one.
  const storedMaterial = (value as { material?: unknown }).material;
  const rawMaterial = storedMaterial === "mica" ? "acrylic" : storedMaterial;
  return {
    version: SETTINGS_VERSION,
    dock: place.dock,
    hinge: place.hinge,
    edgeOffset: beforeAutoHide ? null : offset(value.edgeOffset),
    deadlineStyle: oneOf(value.deadlineStyle, DEADLINE_STYLES, DEFAULT_SETTINGS.deadlineStyle),
    monitorName: typeof value.monitorName === "string" && value.monitorName ? value.monitorName : null,
    effect: version < 4 ? "glowslide" : oneOf(rawEffect, COMPLETION_EFFECTS, DEFAULT_SETTINGS.effect),
    sinkTint: value.sinkTint === "color" ? "color" : "plain",
    sound: value.sound === true,
    collapseOnBlur: version < 7 ? true : value.collapseOnBlur === true,
    autoHide: beforeAutoHide ? true : value.autoHide !== false,
    edgeHint: value.edgeHint !== false,
    material: legacy ? DEFAULT_SETTINGS.material : oneOf(rawMaterial, MATERIALS, DEFAULT_SETTINGS.material),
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

const MAC_KEY_LABELS: Record<string, string> = {
  Enter: "↩",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "⌦",
  Escape: "⎋",
};

const KEY_LABELS: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
  PageUp: "PgUp",
  PageDown: "PgDn",
};

function keyLabel(key: string, mac: boolean): string {
  if (mac && MAC_KEY_LABELS[key]) return MAC_KEY_LABELS[key];
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  if (/^Numpad\d$/.test(key)) return `Num ${key.slice(6)}`;
  return key;
}

/** Shows a stored shortcut the way the platform writes it: ⌃⌥⇧⌘K on macOS, Ctrl+Alt+K elsewhere. */
export function formatShortcut(shortcut: string, mac = isMacPlatform()): string {
  const parts = shortcut.split("+");
  const key = keyLabel(parts[parts.length - 1] ?? "", mac);
  const mods = new Set(parts.slice(0, -1));
  if (!mac) {
    const names = [
      mods.has("CommandOrControl") || mods.has("Control") || mods.has("Ctrl") ? "Ctrl" : "",
      mods.has("Super") || mods.has("Command") || mods.has("Meta") ? "Win" : "",
      mods.has("Alt") ? "Alt" : "",
      mods.has("Shift") ? "Shift" : "",
    ].filter(Boolean);
    return [...names, key].join("+");
  }
  const symbols = [
    mods.has("Control") || mods.has("Ctrl") ? "⌃" : "",
    mods.has("Alt") ? "⌥" : "",
    mods.has("Shift") ? "⇧" : "",
    mods.has("CommandOrControl") || mods.has("Command") || mods.has("Super") || mods.has("Meta") ? "⌘" : "",
  ].join("");
  return `${symbols}${key}`;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function offset(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

export interface ShortcutKey {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const MODIFIER_KEYS = ["Control", "Shift", "Alt", "Meta", "OS", "AltGraph", "CapsLock", "Fn"];

/** Physical keys the global-shortcut registrar accepts by their `code` name. */
const NAMED_CODES = new Set([
  "Minus",
  "Equal",
  "BracketLeft",
  "BracketRight",
  "Backslash",
  "Semicolon",
  "Quote",
  "Comma",
  "Period",
  "Slash",
  "Backquote",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  "Tab",
  "Backspace",
  "Delete",
  "Insert",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

export function isModifierKey(event: Pick<ShortcutKey, "key">): boolean {
  return MODIFIER_KEYS.includes(event.key);
}

/**
 * Builds a global-shortcut string. Uses `code` so Option on macOS does not
 * turn the letter into a special character the shortcut registrar rejects.
 * Control and Command stay apart on macOS; on Windows the Win key is Super.
 */
export function shortcutFromKeyboard(event: ShortcutKey, mac = isMacPlatform()): string | null {
  if (isModifierKey(event)) return null;
  const parts: string[] = [];
  if (mac) {
    if (event.metaKey) parts.push("CommandOrControl");
    if (event.ctrlKey) parts.push("Control");
    if (event.altKey) parts.push("Alt");
    if (event.shiftKey) parts.push("Shift");
  } else {
    if (event.ctrlKey) parts.push("CommandOrControl");
    if (event.metaKey) parts.push("Super");
    if (event.altKey) parts.push("Alt");
    if (event.shiftKey) parts.push("Shift");
  }
  const key = shortcutKeyName(event);
  if (!key || parts.length === 0) return null;
  parts.push(key);
  return parts.join("+");
}

/** Why a key press cannot become a shortcut, or null when it can. */
export function shortcutProblem(event: ShortcutKey, mac = isMacPlatform()): string | null {
  if (isModifierKey(event)) return null;
  if (!shortcutKeyName(event)) return "Phím này không dùng làm phím tắt được. Thử chữ cái, số hoặc F1–F24.";
  if (shortcutFromKeyboard(event, mac)) return null;
  return mac ? "Cần giữ thêm ⌘, ⌃, ⌥ hoặc ⇧." : "Cần giữ thêm Ctrl, Alt, Shift hoặc Win.";
}

function shortcutKeyName(event: ShortcutKey): string | null {
  if (event.code === "Space" || event.key === " ") return "Space";
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(5);
  if (/^Numpad[0-9]$/.test(event.code)) return event.code;
  if (/^F\d{1,2}$/.test(event.code)) return event.code;
  if (NAMED_CODES.has(event.code)) return event.code;
  if (/^F\d{1,2}$/.test(event.key)) return event.key;
  if (event.key.length === 1 && /^[a-zA-Z0-9]$/.test(event.key)) return event.key.toUpperCase();
  return null;
}

/** Keeps a shortcut the user picked. The old macOS default is Finder's search, so that one moves. */
export function resolveShortcut(value: unknown, version: number, mac = isMacPlatform()): string {
  const fallback = defaultShortcut(mac);
  if (typeof value !== "string" || value.length > 80 || !value.includes("+")) return fallback;
  if (mac && version < 6 && value === WINDOWS_SHORTCUT) return MAC_SHORTCUT;
  return value;
}

/** Version 7 stored a corner. Sides stay on that side; top and bottom are chosen later by dragging. */
function migrateDock(value: Partial<Settings> & { anchor?: unknown }, version: number): { dock: Dock; hinge: Hinge } {
  const legacy = oneOf(value.anchor, ANCHORS, "top-left");
  const legacyDock: Dock = legacy.endsWith("right") ? "right" : "left";
  const legacyHinge: Hinge = legacy.startsWith("bottom") ? "end" : "start";
  if (version < 8) return { dock: legacyDock, hinge: legacyHinge };
  return {
    dock: oneOf(value.dock, DOCKS, legacyDock),
    hinge: oneOf(value.hinge, HINGES, legacyHinge),
  };
}

export type { Anchor, CompletionEffect, DeadlineStyle, Dock, Hinge, Settings, Surface, ThemeMode, WindowMaterial };
