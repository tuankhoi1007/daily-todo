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

/** Content height of the hover card for a given number of task rows. */
export function compactHeight(rows: number): number {
  const visible = Math.min(MAX_COMPACT_ROWS, Math.max(1, rows));
  return Math.max(SIZES.edge.height, 54 + visible * 40 + 8);
}

/**
 * Logical-pixel window frame (glass plus PAD on every side) for one mode.
 * Every mode hugs the same screen side and shares the anchored top or bottom
 * line, so the smaller modes always sit inside the larger ones. That keeps
 * the cursor inside the window when the edge tab grows into the hover card.
 */
export function layoutFrame(mode: WindowMode, anchor: Anchor, work: Rect, rows = 1): Frame {
  const base = SIZES[mode];
  const contentHeight = mode === "compact" ? compactHeight(rows) : base.height;
  const width = Math.min(base.width + PAD * 2, Math.max(1, work.width));
  const height = Math.min(contentHeight + PAD * 2, Math.max(1, work.height - MARGIN_Y * 2));
  let x = work.x;
  let y = work.y + MARGIN_Y;
  if (anchor.endsWith("right")) x = work.x + work.width - width;
  if (anchor.startsWith("bottom")) y = work.y + work.height - height - MARGIN_Y;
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

/**
 * Physical-pixel strip on the monitor's outer edge, from the anchored corner
 * to the far end of the edge tab. Touching it reveals the hidden widget.
 */
export function hotZone(anchor: Anchor, edge: Rect, screen: Rect, scale: number): Rect {
  const width = Math.max(1, Math.round(HOT_EDGE_PX * scale));
  const x = anchor.endsWith("right") ? screen.x + screen.width - width : screen.x;
  const tabTop = Math.round(edge.y * scale);
  const tabBottom = Math.round((edge.y + edge.height) * scale);
  const top = anchor.startsWith("top") ? screen.y : tabTop;
  const bottom = anchor.startsWith("top") ? tabBottom : screen.y + screen.height;
  return { x, y: top, width, height: Math.max(1, bottom - top) };
}

export function nearestAnchor(centerX: number, centerY: number, work: Rect): Anchor {
  const vertical = centerY < work.y + work.height / 2 ? "top" : "bottom";
  const horizontal = centerX < work.x + work.width / 2 ? "left" : "right";
  return `${vertical}-${horizontal}`;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}
