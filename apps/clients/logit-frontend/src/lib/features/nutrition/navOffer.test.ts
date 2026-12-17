import { describe, expect, it } from "vitest";
import { daysRunning } from "./navOffer";

describe("daysRunning", () => {
  it("counts back from today, or from yesterday while today is empty, and stops at a gap", () => {
    const days = new Set(["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"]);
    expect(daysRunning(days, "2026-12-16")).toBe(4);
    expect(daysRunning(days, "2026-12-17")).toBe(4);
    expect(daysRunning(days, "2026-12-18")).toBe(0);
    expect(daysRunning(new Set(["2026-12-28", "2026-12-31", "2027-01-01"]), "2027-01-01")).toBe(2);
  });
});
