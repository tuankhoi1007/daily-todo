import { describe, expect, it } from "vitest";
import {
  deadlineMeter,
  deadlineTasks,
  deadlineChip,
  fromDatetimeLocal,
  markSlots,
  normalizeDeadline,
  presetDeadline,
  toDatetimeLocal,
} from "./deadline";

const now = new Date(2026, 11, 12, 15, 0, 0).getTime();

describe("deadlineMeter", () => {
  it("stays full when a day or more is left", () => {
    const meter = deadlineMeter(new Date(now + 26 * 60 * 60 * 1000).toISOString(), now);
    expect(meter.level).toBe(1);
    expect(meter.overdue).toBe(false);
    expect(meter.label).toBe("còn 1 ngày");
  });

  it("drains across the last day and names the hours that are left", () => {
    const meter = deadlineMeter(new Date(now + 2 * 60 * 60 * 1000).toISOString(), now);
    expect(meter.level).toBeCloseTo(2 / 24, 5);
    expect(meter.tone).toBe("urgent");
    expect(meter.label).toBe("còn 2 giờ");
  });

  it("empties and changes voice once the deadline has passed", () => {
    const meter = deadlineMeter(new Date(now - 15 * 60 * 1000).toISOString(), now);
    expect(meter.level).toBe(0);
    expect(meter.overdue).toBe(true);
    expect(meter.tone).toBe("overdue");
    expect(meter.label).toBe("quá hạn 15 phút");
  });
});

describe("deadline tasks", () => {
  it("keeps only open tasks and puts the soonest deadline first", () => {
    const tasks = deadlineTasks([
      { id: "later", title: "Sau", done: false, deadlineAt: new Date(now + 5 * 60 * 60 * 1000).toISOString() },
      { id: "done", title: "Xong", done: true, deadlineAt: new Date(now + 60 * 1000).toISOString() },
      { id: "none", title: "Không hạn", done: false, deadlineAt: null },
      { id: "soon", title: "Gấp", done: false, deadlineAt: new Date(now + 30 * 60 * 1000).toISOString() },
    ]);
    expect(tasks.map((task) => task.id)).toEqual(["soon", "later"]);
  });

  it("reserves one extra slot once more than four deadlines are open", () => {
    expect(markSlots(0)).toBe(0);
    expect(markSlots(3)).toBe(3);
    expect(markSlots(4)).toBe(4);
    expect(markSlots(6)).toBe(5);
  });
});

describe("deadline presets", () => {
  const afternoon = new Date(2026, 11, 12, 15, 30, 0);

  it("offers an hour from now, the end of today, and tomorrow morning", () => {
    expect(new Date(presetDeadline("hour", afternoon)).getHours()).toBe(16);
    const tonight = new Date(presetDeadline("tonight", afternoon));
    expect(tonight.getDate()).toBe(12);
    expect(tonight.getHours()).toBe(23);
    expect(tonight.getMinutes()).toBe(59);
    const morning = new Date(presetDeadline("morning", afternoon));
    expect(morning.getDate()).toBe(13);
    expect(morning.getHours()).toBe(9);
  });

  it("moves the end of today forward once that moment has passed", () => {
    const late = new Date(2026, 11, 12, 23, 59, 30);
    expect(new Date(presetDeadline("tonight", late)).getDate()).toBe(13);
  });

  it("labels today as a clock time and another day with its date", () => {
    const afternoon = new Date(2026, 11, 12, 15, 30, 0);
    expect(deadlineChip(presetDeadline("hour", afternoon), afternoon)).toBe("16:30");
    expect(deadlineChip(presetDeadline("tonight", afternoon), afternoon)).toBe("23:59");
    expect(deadlineChip(presetDeadline("morning", afternoon), afternoon)).toBe("13/12 09:00");
  });

  it("drops a deadline that is not a real instant", () => {
    expect(normalizeDeadline(null)).toBeNull();
    expect(normalizeDeadline("")).toBeNull();
    expect(normalizeDeadline("nope")).toBeNull();
    expect(normalizeDeadline(presetDeadline("hour", afternoon))).toBe(presetDeadline("hour", afternoon));
  });

  it("round-trips a local date-time input", () => {
    const iso = presetDeadline("morning", afternoon);
    expect(fromDatetimeLocal(toDatetimeLocal(iso))).toBe(iso.slice(0, 17) + iso.slice(17));
    const back = fromDatetimeLocal(toDatetimeLocal(iso));
    expect(back && Math.abs(Date.parse(back) - Date.parse(iso))).toBeLessThan(60_000);
  });
});
