import { describe, expect, it } from "vitest";
import { orderBetween } from "./order";

describe("orderBetween", () => {
  it("starts a list at 1000", () => {
    expect(orderBetween(null, null)).toBe(1000);
  });

  it("inserts before the first item and after the last", () => {
    expect(orderBetween(null, 500)).toBe(-500);
    expect(orderBetween(1000, null)).toBe(2000);
  });

  it("inserts halfway between neighbors, including a tiny gap", () => {
    expect(orderBetween(1000, 2000)).toBe(1500);
    expect(orderBetween(1, 1.0001)).toBeCloseTo(1.00005);
  });
});
