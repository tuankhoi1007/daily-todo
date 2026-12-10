import type { Anchor } from "../types";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Frame extends Rect {
  radius: number;
}

export type WindowMode = "edge" | "compact" | "expanded" | "guide";

/** Transparent room around the glass so its soft shadow is not clipped. */
export const PAD = 8;
const MARGIN_Y = 12;
const MAX_COMPACT_ROWS = 6;

const SIZES: Record<WindowMode, { width: number; height: number; radius: number }> = {
  edge: { width: 40, height: 112, radius: 20 },
  compact: { width: 300, height: 0, radius: 22 },
  expanded: { width: 380, height: 600, radius: 26 },
  guide: { width: 332, height: 456, radius: 26 },
};

/** Height of the quick-add row at the top of the hover card. */
const COMPACT_ADD_ROW = 44;

/** Content height of the hover card for a given number of task rows. */
export function compactHeight(rows: number): number {
  const visible = Math.min(MAX_COMPACT_ROWS, Math.max(0, rows));
  return Math.max(SIZES.edge.height, 54 + COMPACT_ADD_ROW + visible * 40 + 8);
}

/** Window height of the edge tab, glass plus PAD, inside a work area. */
function tabHeight(work: Rect): number {
  return Math.min(SIZES.edge.height + PAD * 2, Math.max(1, work.height - MARGIN_Y * 2));
}

/** How far the edge tab can travel down the screen side, in logical pixels. */
function tabTravel(work: Rect): number {
  return Math.max(0, work.height - MARGIN_Y * 2 - tabHeight(work));
}

/** Where along the side the tab sits: 0 is the top end, 1 the bottom end. */
function resolvedOffset(anchor: Anchor, offset: number | null | undefined): number {
  if (typeof offset !== "number" || !Number.isFinite(offset)) return anchor.startsWith("bottom") ? 1 : 0;
  return Math.min(1, Math.max(0, offset));
}

/**
 * Logical-pixel window frame (glass plus PAD on every side) for one mode.
 * The edge tab can sit anywhere along the left or right side (`offset`).
 * Every mode hugs that side and shares the tab's top line (top half) or its
 * bottom line (bottom half), so the smaller modes always sit inside the
 * larger ones. That keeps the cursor inside the window when the edge tab
 * grows into the hover card.
 */
export function layoutFrame(
  mode: WindowMode,
  anchor: Anchor,
  work: Rect,
  rows = 1,
  offset: number | null = null,
): Frame {
  const base = SIZES[mode];
  const contentHeight = mode === "compact" ? compactHeight(rows) : base.height;
  const width = Math.min(base.width + PAD * 2, Math.max(1, work.width));
  const height = Math.min(contentHeight + PAD * 2, Math.max(1, work.height - MARGIN_Y * 2));
  const tabTop = work.y + MARGIN_Y + resolvedOffset(anchor, offset) * tabTravel(work);
  let x = work.x;
  let y = anchor.startsWith("bottom") ? tabTop + tabHeight(work) - height : tabTop;
  if (anchor.endsWith("right")) x = work.x + work.width - width;
  x = clamp(x, work.x, work.x + work.width - width);
  y = clamp(y, work.y, work.y + work.height - height);
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    radius: base.radius,
  };
}

const HOT_EDGE_PX = 3;
/** A tab this close to a screen end also opens from that corner. */
const CORNER_REACH = 40;

/**
 * Physical-pixel strip on the monitor's outer edge along the edge tab.
 * A tab parked near a screen end stretches the strip into that corner.
 */
export function hotZone(anchor: Anchor, edge: Rect, screen: Rect, scale: number, work?: Rect): Rect {
  const width = Math.max(1, Math.round(HOT_EDGE_PX * scale));
  const x = anchor.endsWith("right") ? screen.x + screen.width - width : screen.x;
  const area = work ?? { x: screen.x / scale, y: screen.y / scale, width: screen.width / scale, height: screen.height / scale };
  const tabTop = Math.round(edge.y * scale);
  const tabBottom = Math.round((edge.y + edge.height) * scale);
  const nearTop = edge.y - area.y <= CORNER_REACH;
  const nearBottom = area.y + area.height - (edge.y + edge.height) <= CORNER_REACH;
  const top = nearTop ? screen.y : tabTop;
  const bottom = nearBottom ? screen.y + screen.height : tabBottom;
  return { x, y: top, width, height: Math.max(1, bottom - top) };
}

/**
 * Where the widget comes to rest after a drag: the nearer screen side, at
 * the height it was dropped. A window in the top half keeps its top line,
 * one in the bottom half its bottom line, like the modes share them.
 */
export function restingPlace(window: Rect, work: Rect): { anchor: Anchor; offset: number } {
  const centerX = window.x + window.width / 2;
  const centerY = window.y + window.height / 2;
  const side = centerX < work.x + work.width / 2 ? "left" : "right";
  const vertical = centerY < work.y + work.height / 2 ? "top" : "bottom";
  const tabTop = vertical === "top" ? window.y : window.y + window.height - tabHeight(work);
  const travel = tabTravel(work);
  const raw = travel > 0 ? (tabTop - work.y - MARGIN_Y) / travel : 0;
  return { anchor: `${vertical}-${side}`, offset: Math.round(Math.min(1, Math.max(0, raw)) * 1000) / 1000 };
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}
