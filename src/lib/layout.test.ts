import { describe, expect, it } from "vitest";
import { COMPACT_PICK_EXTRA, compactHeight, hotZone, layoutFrame, PAD, restingPlace } from "./layout";

const work = { x: 0, y: 0, width: 1920, height: 1080 };
const modes = ["edge", "compact", "expanded"] as const;

function contains(outer: { x: number; y: number; width: number; height: number }, inner: typeof outer): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

describe("layoutFrame", () => {
  it("hugs the right side and shares the bottom line in every mode", () => {
    const frames = modes.map((mode) => layoutFrame(mode, "right", work, 3, 1, { hinge: "end" }));
    for (const frame of frames) {
      expect(frame.x + frame.width).toBe(1920);
      expect(frame.y + frame.height).toBe(frames[0].y + frames[0].height);
    }
    expect(frames[0].width).toBe(40 + PAD * 2);
    expect(frames[2].width).toBe(380 + PAD * 2);
    expect(frames[2].height).toBe(600 + PAD * 2);
  });

  it("keeps the edge tab inside the hover card so hover survives the resize", () => {
    const places = [
      ["left", 0, "start"],
      ["right", 0, "start"],
      ["left", 1, "end"],
      ["right", 1, "end"],
    ] as const;
    for (const [dock, offset, hinge] of places) {
      const edge = layoutFrame("edge", dock, work, 1, offset, { hinge });
      const card = layoutFrame("compact", dock, work, 1, offset, { hinge });
      expect(contains(card, edge)).toBe(true);
    }
  });

  it("grows the hover card with its rows up to a cap", () => {
    expect(compactHeight(2)).toBeGreaterThan(compactHeight(1));
    expect(compactHeight(40)).toBe(compactHeight(6));
    expect(compactHeight(1, "left", COMPACT_PICK_EXTRA)).toBe(compactHeight(1) + COMPACT_PICK_EXTRA);
  });

  it("parks the guide on the same corner as the edge tab", () => {
    const places = [
      ["left", 0, "start"],
      ["right", 0, "start"],
      ["left", 1, "end"],
      ["right", 1, "end"],
    ] as const;
    for (const [dock, offset, hinge] of places) {
      const edge = layoutFrame("edge", dock, work, 1, offset, { hinge });
      const guide = layoutFrame("guide", dock, work, 1, offset, { hinge });
      expect(contains(guide, edge)).toBe(true);
      if (dock === "left") expect(guide.x).toBe(edge.x);
      else expect(guide.x + guide.width).toBe(edge.x + edge.width);
      if (hinge === "start") expect(guide.y).toBe(edge.y);
      else expect(guide.y + guide.height).toBe(edge.y + edge.height);
    }
  });

  it("shrinks to stay inside a small work area", () => {
    const fitted = layoutFrame("expanded", "right", { x: 10, y: 20, width: 300, height: 400 }, 1, 1, {
      hinge: "end",
    });
    expect(fitted.x).toBeGreaterThanOrEqual(10);
    expect(fitted.y).toBeGreaterThanOrEqual(20);
    expect(fitted.x + fitted.width).toBeLessThanOrEqual(310);
    expect(fitted.y + fitted.height).toBeLessThanOrEqual(420);
  });

  it("turns the top and bottom edges into a horizontal pill that larger modes contain", () => {
    for (const dock of ["top", "bottom"] as const) {
      for (const offset of [0, 0.5, 1]) {
        const edge = layoutFrame("edge", dock, work, 1, offset, { hinge: "start" });
        expect(edge.width).toBeGreaterThan(edge.height);
        for (const mode of ["compact", "expanded", "guide"] as const) {
          const frame = layoutFrame(mode, dock, work, 3, offset, { hinge: "start" });
          expect(contains(frame, edge)).toBe(true);
          expect(frame.y).toBeGreaterThanOrEqual(work.y);
          expect(frame.y + frame.height).toBeLessThanOrEqual(work.y + work.height);
        }
        if (dock === "top") expect(edge.y).toBe(0);
        else expect(edge.y + edge.height).toBe(work.height);
      }
    }
  });

  it("widens the edge chrome when deadline marks need a rail", () => {
    const plain = layoutFrame("edge", "left", work);
    const marked = layoutFrame("edge", "left", work, 1, null, { marks: 3 });
    expect(marked.width).toBeGreaterThan(plain.width);
    const island = layoutFrame("edge", "top", work, 1, 0.5, { marks: 2 });
    const bare = layoutFrame("edge", "top", work, 1, 0.5);
    expect(island.width).toBeGreaterThan(bare.width);
    expect(island.height).toBeGreaterThan(bare.height);
  });
});

describe("hotZone", () => {
  it("runs from the top-left corner down to the bottom of the edge tab", () => {
    const edge = layoutFrame("edge", "left", work);
    const zone = hotZone("left", edge, work, 1.5);
    expect(zone.x).toBe(0);
    expect(zone.y).toBe(0);
    expect(zone.width).toBeGreaterThan(0);
    expect(zone.y + zone.height).toBe(Math.round((edge.y + edge.height) * 1.5));
  });

  it("sits on the right monitor edge and reaches the bottom corner", () => {
    const edge = layoutFrame("edge", "right", work, 1, 1, { hinge: "end" });
    const zone = hotZone("right", edge, work, 1);
    expect(zone.x + zone.width).toBe(1920);
    expect(zone.y).toBe(edge.y);
    expect(zone.y + zone.height).toBe(1080);
  });

  it("lays a strip along the top edge under the island", () => {
    const edge = layoutFrame("edge", "top", work, 1, 0.5);
    const zone = hotZone("top", edge, work, 1, work);
    expect(zone.y).toBe(0);
    expect(zone.height).toBeGreaterThan(0);
    expect(zone.x).toBe(edge.x);
    expect(zone.width).toBe(edge.width);
  });
});

describe("free edge position", () => {
  it("parks the tab anywhere along the side, ends included", () => {
    const top = layoutFrame("edge", "left", work, 1, 0, { hinge: "start" });
    const middle = layoutFrame("edge", "left", work, 1, 0.5, { hinge: "start" });
    const bottom = layoutFrame("edge", "left", work, 1, 1, { hinge: "end" });
    expect(top.y).toBe(layoutFrame("edge", "left", work).y);
    expect(bottom.y).toBe(layoutFrame("edge", "left", work, 1, 1, { hinge: "end" }).y);
    expect(middle.y).toBeGreaterThan(top.y);
    expect(middle.y).toBeLessThan(bottom.y);
  });

  it("keeps a mid-screen tab inside the card and panel that grow from it", () => {
    for (const [offset, hinge] of [
      [0.3, "start"],
      [0.7, "end"],
    ] as const) {
      const edge = layoutFrame("edge", "right", work, 1, offset, { hinge });
      for (const mode of ["compact", "expanded"] as const) {
        const frame = layoutFrame(mode, "right", work, 4, offset, { hinge });
        expect(contains(frame, edge)).toBe(true);
        expect(frame.y).toBeGreaterThanOrEqual(work.y);
        expect(frame.y + frame.height).toBeLessThanOrEqual(work.y + work.height);
      }
    }
  });

  it("only stretches the hot strip into a corner the tab is near", () => {
    const middle = layoutFrame("edge", "left", work, 1, 0.5);
    const zone = hotZone("left", middle, work, 1, work);
    expect(zone.y).toBe(middle.y);
    expect(zone.height).toBe(middle.height);
  });
});

describe("restingPlace", () => {
  it("stays on the nearer side when the drop is clearly beside the screen", () => {
    const dropped = { x: 8, y: 400, width: 56, height: 128 };
    const left = restingPlace(dropped, work);
    expect(left.dock).toBe("left");
    expect(Math.abs(layoutFrame("edge", left.dock, work, 1, left.offset, { hinge: left.hinge }).y - dropped.y)).toBeLessThanOrEqual(1);
    const right = restingPlace({ ...dropped, x: 1800 }, work);
    expect(right.dock).toBe("right");
  });

  it("switches to a horizontal edge once the drop is clearly on the top or bottom", () => {
    const top = restingPlace({ x: 800, y: 12, width: 248, height: 62 }, work);
    expect(top.dock).toBe("top");
    const again = layoutFrame("edge", top.dock, work, 1, top.offset, { hinge: top.hinge });
    expect(Math.abs(again.x - 800)).toBeLessThanOrEqual(1);
    expect(again.y).toBe(0);
    const bottom = restingPlace({ x: 860, y: 1000, width: 248, height: 62 }, work);
    expect(bottom.dock).toBe("bottom");
  });

  it("keeps a corner drop on the side so the vertical tab survives", () => {
    const corner = restingPlace({ x: 0, y: 12, width: 56, height: 128 }, work);
    expect(corner.dock).toBe("left");
  });

  it("brings a window dropped off the work area back onto the nearest edge", () => {
    const below = restingPlace({ x: 900, y: 5000, width: 56, height: 128 }, work);
    expect(below.dock).toBe("bottom");
    const above = restingPlace({ x: 1800, y: -400, width: 56, height: 128 }, work);
    expect(above.dock).toBe("top");
    expect(above.offset).toBe(1);
  });

  it("keeps the bottom line of a panel dropped in the lower half of a side", () => {
    const panel = { x: 200, y: 400, width: 396, height: 616 };
    const place = restingPlace(panel, work);
    expect(place.dock).toBe("left");
    expect(place.hinge).toBe("end");
    const again = layoutFrame("expanded", place.dock, work, 1, place.offset, { hinge: place.hinge });
    expect(again.y + again.height).toBe(panel.y + panel.height);
  });
});
