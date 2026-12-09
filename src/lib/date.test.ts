import { describe, expect, it } from "vitest";
import { carryLabel, daysBetween, localToday, msUntilNextLocalMidnight } from "./date";

describe("localToday", () => {
  it("uses the local calendar day around midnight", () => {
    expect(localToday(new Date(2026, 11, 9, 0, 30))).toBe("2026-12-09");
    expect(localToday(new Date(2026, 11, 8, 23, 30))).toBe("2026-12-08");
  });

  it("pads month and day", () => {
    expect(localToday(new Date(2026, 0, 2, 12))).toBe("2026-01-02");
  });

  it("does not follow the UTC date when the offset would cross midnight", () => {
    const justAfterMidnight = new Date(2026, 11, 9, 0, 5, 0);
    expect(localToday(justAfterMidnight)).toBe("2026-12-09");
    const offsetMinutes = -justAfterMidnight.getTimezoneOffset();
    if (offsetMinutes >= 60) {
      expect(localToday(justAfterMidnight)).not.toBe(justAfterMidnight.toISOString().slice(0, 10));
    }
  });
});

describe("msUntilNextLocalMidnight", () => {
  it("waits until the next local midnight", () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 9, 23, 0, 0, 0))).toBe(60 * 60 * 1000);
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 10, 0, 0, 0, 0))).toBe(24 * 60 * 60 * 1000);
  });
});

describe("carryLabel", () => {
  it("describes how long an open task has been carried", () => {
    expect(carryLabel("2026-12-08", "2026-12-09", false)).toBe("từ hôm qua");
    expect(carryLabel("2026-12-06", "2026-12-09", false)).toBe("trễ 3 ngày");
    expect(carryLabel("2026-12-08", "2026-12-09", true)).toBeNull();
    expect(carryLabel(null, "2026-12-09", false)).toBeNull();
    expect(daysBetween("2026-12-08", "2026-12-09")).toBe(1);
  });
});
