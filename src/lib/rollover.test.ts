import { describe, expect, it } from "vitest";
import { ROLLOVER_SQL, rolloverTask } from "./rollover";

const today = "2026-12-09";

describe("rolloverTask", () => {
  it("carries an open task from a previous day and remembers the original date", () => {
    expect(
      rolloverTask(
        { date: "2026-12-08", done: false, carriedFrom: null, carryCount: 0, title: "Gửi báo cáo" },
        today,
      ),
    ).toEqual({
      date: today,
      done: false,
      carriedFrom: "2026-12-08",
      carryCount: 1,
      title: "Gửi báo cáo",
    });
  });

  it("keeps the original day when the task was already carried", () => {
    expect(
      rolloverTask(
        { date: "2026-12-08", done: false, carriedFrom: "2026-12-07", carryCount: 1 },
        today,
      ),
    ).toMatchObject({ date: today, carriedFrom: "2026-12-07", carryCount: 2 });
  });

  it("leaves finished tasks on the day they were completed", () => {
    const done = { date: "2026-12-08", done: true, carriedFrom: null, carryCount: 0 };
    expect(rolloverTask(done, today)).toBe(done);
  });

  it("leaves today's and future open tasks in place", () => {
    const current = { date: today, done: false, carriedFrom: null, carryCount: 0 };
    const future = { date: "2026-12-10", done: false, carriedFrom: null, carryCount: 0 };
    expect(rolloverTask(current, today)).toBe(current);
    expect(rolloverTask(future, today)).toBe(future);
  });
});

describe("ROLLOVER_SQL", () => {
  it("matches the pure rollover rules", () => {
    expect(ROLLOVER_SQL).toContain("WHERE done = 0 AND date < $1");
    expect(ROLLOVER_SQL).toContain("carried_from = COALESCE(carried_from, date)");
    expect(ROLLOVER_SQL).toContain("carry_count = carry_count + 1");
    expect(ROLLOVER_SQL).not.toContain("done = 1");
  });
});
