import type { Dock, Hinge } from "../types";
import { isHorizontalDock } from "../types";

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

export interface LayoutOptions {
  hinge?: Hinge;
  /** Deadline slots on the edge rail. Zero keeps the v1 side tab. */
  marks?: number;
  /** Added compact height for deadline rows on a top or bottom dock. */
  extra?: number;
}

/** Transparent room around the glass so its soft shadow is not clipped. */
export const PAD = 8;
const MARGIN = 12;
const MAX_COMPACT_ROWS = 6;

/** Must be this much closer to the top or bottom before a side tab turns into an island. */
const EDGE_BIAS = 72;

const VERTICAL_EDGE = { width: 40, height: 112, radius: 20 };
const HORIZONTAL_EDGE = { width: 232, height: 44, radius: 22 };

/** Width, height and corner radius of the edge chrome, before the shadow pad. */
export function edgeContentSize(dock: Dock, marks = 0): { width: number; height: number; radius: number } {
  const slots = Math.max(0, marks);
  if (isHorizontalDock(dock)) {
    const height = slots > 0 ? 60 : HORIZONTAL_EDGE.height;
    return {
      width: HORIZONTAL_EDGE.width + slots * 20,
      height,
      radius: height / 2,
    };
  }
  if (slots === 0) return VERTICAL_EDGE;
  return {
    width: 58,
    height: Math.max(VERTICAL_EDGE.height, 24 + slots * 20),
    radius: VERTICAL_EDGE.radius,
  };
}

/**
 * Extra hover-card height while the add box is showing deadline choices.
 * Three chip rows, the gap under the field, and a little slack so the last chip is not clipped.
 */
export const COMPACT_PICK_EXTRA = 116;

/** Content height of the hover card for a given number of task rows. */
export function compactHeight(rows: number, dock: Dock = "left", extra = 0): number {
  const visible = Math.min(MAX_COMPACT_ROWS, Math.max(0, rows));
  const floor = edgeContentSize(dock, 0).height;
  return Math.max(floor, 54 + 44 + visible * 40 + Math.max(0, extra) + 8);
}

function modeBox(mode: WindowMode, dock: Dock, marks: number): { width: number; height: number; radius: number } {
  if (mode === "edge") return edgeContentSize(dock, marks);
  const wide = isHorizontalDock(dock);
  if (mode === "compact") return { width: wide ? 420 : 300, height: 0, radius: wide ? 28 : 22 };
  if (mode === "guide") return { width: wide ? 360 : 332, height: 456, radius: 26 };
  return { width: wide ? 440 : 380, height: 600, radius: wide ? 32 : 26 };
}

/** 0 is the start of the edge. A missing offset parks a side tab at its hinge and an island in the center. */
export function resolvedOffset(dock: Dock, offset: number | null | undefined, hinge: Hinge): number {
  if (typeof offset === "number" && Number.isFinite(offset)) return clamp01(offset);
  if (isHorizontalDock(dock)) return 0.5;
  return hinge === "end" ? 1 : 0;
}

/**
 * Logical-pixel window frame (glass plus PAD on every side).
 * Left and right keep the v1 tab: modes share its top line in the top half
 * and its bottom line in the bottom half, so the cursor stays inside as the
 * tab grows. Top and bottom use a horizontal pill and grow inward, centered
 * on that pill.
 */
export function layoutFrame(
  mode: WindowMode,
  dock: Dock,
  work: Rect,
  rows = 1,
  offset: number | null = null,
  options: LayoutOptions = {},
): Frame {
  const hinge = options.hinge ?? "start";
  const marks = Math.max(0, options.marks ?? 0);
  const along = resolvedOffset(dock, offset, hinge);
  const edge = edgeContentSize(dock, marks);
  const box = modeBox(mode, dock, marks);
  const contentHeight = mode === "compact" ? compactHeight(rows, dock, options.extra ?? 0) : box.height;
  if (isHorizontalDock(dock)) return horizontalFrame(mode, dock, work, along, edge, box, contentHeight);
  return verticalFrame(mode, dock, work, along, hinge, edge, box, contentHeight);
}

const HOT_EDGE_PX = 3;
/** A tab this close to a screen end also opens from that corner. */
const CORNER_REACH = 40;

/**
 * Physical-pixel strip on the monitor's outer edge along the edge tab.
 * A tab parked near a screen end stretches the strip into that corner.
 */
export function hotZone(dock: Dock, edge: Rect, screen: Rect, scale: number, work?: Rect): Rect {
  const thickness = Math.max(1, Math.round(HOT_EDGE_PX * scale));
  const area = work ?? {
    x: screen.x / scale,
    y: screen.y / scale,
    width: screen.width / scale,
    height: screen.height / scale,
  };
  if (isHorizontalDock(dock)) {
    const workTop = Math.round(area.y * scale);
    const workBottom = Math.round((area.y + area.height) * scale);
    const y = dock === "bottom" ? workBottom - thickness : workTop;
    const tabLeft = Math.round(edge.x * scale);
    const tabRight = Math.round((edge.x + edge.width) * scale);
    const nearLeft = edge.x - area.x <= CORNER_REACH;
    const nearRight = area.x + area.width - (edge.x + edge.width) <= CORNER_REACH;
    const left = nearLeft ? Math.round(area.x * scale) : tabLeft;
    const right = nearRight ? Math.round((area.x + area.width) * scale) : tabRight;
    return { x: left, y, width: Math.max(1, right - left), height: thickness };
  }
  const width = thickness;
  const x = dock === "right" ? screen.x + screen.width - width : screen.x;
  const tabTop = Math.round(edge.y * scale);
  const tabBottom = Math.round((edge.y + edge.height) * scale);
  const nearTop = edge.y - area.y <= CORNER_REACH;
  const nearBottom = area.y + area.height - (edge.y + edge.height) <= CORNER_REACH;
  const top = nearTop ? screen.y : tabTop;
  const bottom = nearBottom ? screen.y + screen.height : tabBottom;
  return { x, y: top, width, height: Math.max(1, bottom - top) };
}

export interface RestingPlace {
  dock: Dock;
  hinge: Hinge;
  offset: number;
}

/**
 * Where the widget comes to rest after a drag. The nearest screen edge wins.
 * Near a corner the side still wins, so a left or right tab stays vertical
 * until it is clearly on the top or bottom edge.
 */
export function restingPlace(window: Rect, work: Rect, marks = 0): RestingPlace {
  const centerX = window.x + window.width / 2;
  const centerY = window.y + window.height / 2;
  const dist = {
    left: centerX - work.x,
    right: work.x + work.width - centerX,
    top: centerY - work.y,
    bottom: work.y + work.height - centerY,
  };
  const side: Dock = dist.left <= dist.right ? "left" : "right";
  const end: Dock = dist.top <= dist.bottom ? "top" : "bottom";
  const sideDist = Math.min(dist.left, dist.right);
  const endDist = Math.min(dist.top, dist.bottom);
  const dock: Dock = endDist + EDGE_BIAS < sideDist ? end : side;
  if (isHorizontalDock(dock)) {
    const hinge: Hinge = centerX < work.x + work.width / 2 ? "start" : "end";
    const edgeW = Math.min(edgeContentSize(dock, marks).width + PAD * 2, Math.max(1, work.width));
    const travel = Math.max(0, work.width - MARGIN * 2 - edgeW);
    const tabLeft = centerX - edgeW / 2;
    const raw = travel > 0 ? (tabLeft - work.x - MARGIN) / travel : 0.5;
    return { dock, hinge, offset: roundOffset(raw) };
  }
  const hinge: Hinge = centerY < work.y + work.height / 2 ? "start" : "end";
  const tabH = fittedEdge(edgeContentSize(dock, marks).height, work.height);
  const tabTop = hinge === "start" ? window.y : window.y + window.height - tabH;
  const travel = Math.max(0, work.height - MARGIN * 2 - tabH);
  const raw = travel > 0 ? (tabTop - work.y - MARGIN) / travel : hinge === "end" ? 1 : 0;
  return { dock, hinge, offset: roundOffset(raw) };
}

function verticalFrame(
  mode: WindowMode,
  dock: Dock,
  work: Rect,
  along: number,
  hinge: Hinge,
  edge: { width: number; height: number; radius: number },
  box: { width: number; height: number; radius: number },
  contentHeight: number,
): Frame {
  const tabH = fittedEdge(edge.height, work.height);
  const travel = Math.max(0, work.height - MARGIN * 2 - tabH);
  const tabTop = work.y + MARGIN + along * travel;
  const width = Math.min(box.width + PAD * 2, Math.max(1, work.width));
  const height = Math.min(contentHeight + PAD * 2, Math.max(1, work.height - MARGIN * 2));
  let x = dock === "right" ? work.x + work.width - width : work.x;
  let y = hinge === "end" ? tabTop + tabH - height : tabTop;
  x = clamp(x, work.x, work.x + work.width - width);
  y = clamp(y, work.y, work.y + work.height - height);
  return roundFrame(x, y, width, height, mode === "edge" ? edge.radius : box.radius);
}

function horizontalFrame(
  mode: WindowMode,
  dock: Dock,
  work: Rect,
  along: number,
  edge: { width: number; height: number; radius: number },
  box: { width: number; height: number; radius: number },
  contentHeight: number,
): Frame {
  const tabW = Math.min(edge.width + PAD * 2, Math.max(1, work.width));
  const tabH = fittedEdge(edge.height, work.height);
  const travel = Math.max(0, work.width - MARGIN * 2 - tabW);
  const tabLeft = work.x + MARGIN + along * travel;
  // Hug the screen edge the way a side tab hugs the left or right bezel.
  const tabTop = dock === "top" ? work.y : work.y + work.height - tabH;
  if (mode === "edge") return roundFrame(tabLeft, tabTop, tabW, tabH, edge.radius);
  let width = Math.min(Math.max(box.width + PAD * 2, tabW), Math.max(1, work.width));
  let height = Math.min(Math.max(contentHeight + PAD * 2, tabH), Math.max(1, work.height - MARGIN * 2));
  let x = tabLeft + tabW / 2 - width / 2;
  let y = dock === "top" ? tabTop : tabTop + tabH - height;
  x = clamp(x, work.x, work.x + work.width - width);
  y = clamp(y, work.y, work.y + work.height - height);
  x = contain(x, width, tabLeft, tabW, work.x, work.x + work.width - width);
  y = contain(y, height, tabTop, tabH, work.y, work.y + work.height - height);
  return roundFrame(x, y, width, height, box.radius);
}

function fittedEdge(content: number, workExtent: number): number {
  return Math.min(content + PAD * 2, Math.max(1, workExtent - MARGIN * 2));
}

/** Pulls `origin` so the span [anchor, anchor+anchorSize] stays inside [origin, origin+size], then clamps. */
function contain(origin: number, size: number, anchor: number, anchorSize: number, min: number, max: number): number {
  let value = origin;
  if (value > anchor) value = anchor;
  if (value + size < anchor + anchorSize) value = anchor + anchorSize - size;
  return clamp(value, min, max);
}

function roundFrame(x: number, y: number, width: number, height: number, radius: number): Frame {
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    radius,
  };
}

function roundOffset(value: number): number {
  return Math.round(clamp01(value) * 1000) / 1000;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}
