import { describe, expect, it } from "vitest";
import { compactHeight, hotZone, layoutFrame, nearestAnchor, PAD } from "./layout";

const work = { x: 0, y: 0, width: 1920, height: 1080 };
const modes = ["edge", "compact", "expanded"] as const;

describe("layoutFrame", () => {
  it("hugs the right side and shares the bottom line in every mode", () => {
    const frames = modes.map((mode) => layoutFrame(mode, "bottom-right", work, 3));
    for (const frame of frames) {
      expect(frame.x + frame.width).toBe(1920);
      expect(frame.y + frame.height).toBe(frames[0].y + frames[0].height);
    }
    expect(frames[0].width).toBe(40 + PAD * 2);
    expect(frames[2].width).toBe(380 + PAD * 2);
    expect(frames[2].height).toBe(600 + PAD * 2);
  });

  it("keeps the edge tab inside the hover card so hover survives the resize", () => {
    for (const anchor of ["top-left", "top-right", "bottom-left", "bottom-right"] as const) {
      const edge = layoutFrame("edge", anchor, work);
      const card = layoutFrame("compact", anchor, work, 1);
      expect(card.x).toBeLessThanOrEqual(edge.x);
      expect(card.y).toBeLessThanOrEqual(edge.y);
      expect(card.x + card.width).toBeGreaterThanOrEqual(edge.x + edge.width);
      expect(card.y + card.height).toBeGreaterThanOrEqual(edge.y + edge.height);
    }
  });

  it("grows the hover card with its rows up to a cap", () => {
    expect(compactHeight(2)).toBeGreaterThan(compactHeight(1));
    expect(compactHeight(40)).toBe(compactHeight(6));
  });

  it("parks the guide on the same corner as the edge tab", () => {
    for (const anchor of ["top-left", "top-right", "bottom-left", "bottom-right"] as const) {
      const edge = layoutFrame("edge", anchor, work);
      const guide = layoutFrame("guide", anchor, work);
      if (anchor.endsWith("left")) expect(guide.x).toBe(edge.x);
      else expect(guide.x + guide.width).toBe(edge.x + edge.width);
      if (anchor.startsWith("top")) expect(guide.y).toBe(edge.y);
      else expect(guide.y + guide.height).toBe(edge.y + edge.height);
    }
  });

  it("shrinks to stay inside a small work area", () => {
    const fitted = layoutFrame("expanded", "bottom-right", { x: 10, y: 20, width: 300, height: 400 });
    expect(fitted.x).toBeGreaterThanOrEqual(10);
    expect(fitted.y).toBeGreaterThanOrEqual(20);
    expect(fitted.x + fitted.width).toBeLessThanOrEqual(310);
    expect(fitted.y + fitted.height).toBeLessThanOrEqual(420);
  });
});

describe("hotZone", () => {
  it("runs from the top-left corner down to the bottom of the edge tab", () => {
    const edge = layoutFrame("edge", "top-left", work);
    const zone = hotZone("top-left", edge, work, 1.5);
    expect(zone.x).toBe(0);
    expect(zone.y).toBe(0);
    expect(zone.width).toBeGreaterThan(0);
    expect(zone.y + zone.height).toBe(Math.round((edge.y + edge.height) * 1.5));
  });

  it("sits on the right monitor edge and reaches the bottom corner", () => {
    const edge = layoutFrame("edge", "bottom-right", work);
    const zone = hotZone("bottom-right", edge, work, 1);
    expect(zone.x + zone.width).toBe(1920);
    expect(zone.y).toBe(edge.y);
    expect(zone.y + zone.height).toBe(1080);
  });
});

describe("nearestAnchor", () => {
  it("picks the quadrant that contains the window center", () => {
    expect(nearestAnchor(10, 10, work)).toBe("top-left");
    expect(nearestAnchor(1900, 10, work)).toBe("top-right");
    expect(nearestAnchor(10, 1000, work)).toBe("bottom-left");
    expect(nearestAnchor(1900, 1000, work)).toBe("bottom-right");
  });
});
