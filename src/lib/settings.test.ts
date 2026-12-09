import { describe, expect, it } from "vitest";
import { sanitizeSettings } from "./settings";

describe("sanitizeSettings tour", () => {
  it("shows the guide on a fresh install", () => {
    expect(sanitizeSettings(null).tourSeen).toBe(false);
  });

  it("skips the guide for someone who already used the app", () => {
    expect(sanitizeSettings({ version: 4 }).tourSeen).toBe(true);
  });

  it("keeps a saved choice after the guide exists", () => {
    expect(sanitizeSettings({ version: 5, tourSeen: true }).tourSeen).toBe(true);
    expect(sanitizeSettings({ version: 5, tourSeen: false }).tourSeen).toBe(false);
  });
});
