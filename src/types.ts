export const ANCHORS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type Anchor = (typeof ANCHORS)[number];

export const COMPLETION_EFFECTS = ["liquid", "spark", "glowslide"] as const;
export type CompletionEffect = (typeof COMPLETION_EFFECTS)[number];

export const SINK_TINTS = ["color", "plain"] as const;
export type SinkTint = (typeof SINK_TINTS)[number];

export const MATERIALS = ["clear", "acrylic", "mica", "blur"] as const;
export type WindowMaterial = (typeof MATERIALS)[number];

export const THEMES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEMES)[number];

export const SURFACES = ["glass", "island"] as const;
export type Surface = (typeof SURFACES)[number];

export type View = "today" | "history" | "settings";
/**
 * hidden = click-through until the cursor touches the screen edge,
 * edge = slim tab, compact = quick tick card, leaving = animating out.
 */
export type Phase = "hidden" | "edge" | "compact" | "expanded" | "guide" | "leaving";

export interface Task {
  id: string;
  title: string;
  note: string;
  date: string;
  done: boolean;
  doneAt: string | null;
  sortOrder: number;
  carriedFrom: string | null;
  carryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  version: number;
  anchor: Anchor;
  /** Where the tab sits along its side: 0 top end, 1 bottom end. Null follows the anchor corner. */
  edgeOffset: number | null;
  monitorName: string | null;
  effect: CompletionEffect;
  /** How a finished task looks once Glow & Slide has dropped it into the done group. */
  sinkTint: SinkTint;
  sound: boolean;
  collapseOnBlur: boolean;
  autoHide: boolean;
  /** Faint line on the screen edge where the hidden tab sits. */
  edgeHint: boolean;
  material: WindowMaterial;
  theme: ThemeMode;
  /** glass keeps the clear pane. island is a dark pill with a music-style color bloom. */
  surface: Surface;
  accentFrom: string;
  accentTo: string;
  shortcut: string;
  autostart: boolean;
  doneCollapsed: boolean;
  /** False until the first-run guide is finished or skipped. */
  tourSeen: boolean;
}

export interface DayStat {
  date: string;
  done: number;
  total: number;
}
