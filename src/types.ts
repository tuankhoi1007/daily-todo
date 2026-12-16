/** Legacy corner names, read only when migrating settings from version 7 and earlier. */
export const ANCHORS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type Anchor = (typeof ANCHORS)[number];

export const DOCKS = ["left", "right", "top", "bottom"] as const;
export type Dock = (typeof DOCKS)[number];

/** Which end of the widget stays put when a side dock grows. Start is the top. */
export const HINGES = ["start", "end"] as const;
export type Hinge = (typeof HINGES)[number];

export const DEADLINE_STYLES = ["battery", "glass", "hourglass"] as const;
export type DeadlineStyle = (typeof DEADLINE_STYLES)[number];

export function isHorizontalDock(dock: Dock): boolean {
  return dock === "top" || dock === "bottom";
}

export const COMPLETION_EFFECTS = ["liquid", "spark", "glowslide"] as const;
export type CompletionEffect = (typeof COMPLETION_EFFECTS)[number];

export const SINK_TINTS = ["color", "plain"] as const;
export type SinkTint = (typeof SINK_TINTS)[number];

/**
 * clear: no native blur, a thick tint keeps text legible.
 * blur: native blur with a light tint, so the blurred desktop shows through (macOS-like).
 * acrylic: native blur under a heavy tint, for busy backgrounds.
 */
export const MATERIALS = ["clear", "blur", "acrylic"] as const;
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
  /** When the task should be finished. Null means the user did not set one. */
  deadlineAt: string | null;
}

export interface Settings {
  version: number;
  /** Screen edge the widget hugs. Left and right keep the vertical tab. */
  dock: Dock;
  /** For a side dock, start pins the top line and end pins the bottom line. */
  hinge: Hinge;
  /** Where along the edge: 0 is the start (top or left), 1 the end. Null uses the dock default. */
  edgeOffset: number | null;
  /** How a task with a deadline draws the time it has left. */
  deadlineStyle: DeadlineStyle;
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
