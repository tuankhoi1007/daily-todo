import { describe, expect, it } from "vitest";
import { UPCOMING_MIN, upcomingPreview } from "./preview";

const plain = (count: number) => Array.from({ length: count }, () => ({ deadlineAt: null }));

describe("upcomingPreview", () => {
  it("fills the room and leaves space for the button", () => {
    expect(upcomingPreview(plain(73), 10 * 38 + 36)).toBe(10);
    expect(upcomingPreview(plain(73), 10 * 38 + 35)).toBe(9);
  });

  it("keeps the minimum when there is little or no room", () => {
    expect(upcomingPreview(plain(73), 0)).toBe(UPCOMING_MIN);
    expect(upcomingPreview(plain(73), -200)).toBe(UPCOMING_MIN);
    expect(upcomingPreview(plain(3), 0)).toBe(3);
  });

  it("shows everything when it fits without the button", () => {
    expect(upcomingPreview(plain(8), 8 * 38)).toBe(8);
  });

  it("counts taller deadline rows", () => {
    const rows = Array.from({ length: 73 }, () => ({ deadlineAt: "2026-12-26T10:00:00" }));
    expect(upcomingPreview(rows, 10 * 38 + 36)).toBe(9);
  });
});
