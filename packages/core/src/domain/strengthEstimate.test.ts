import { describe, expect, it } from "vitest";
import { repsLeft, rollingEstimate, setEstimateKg, sinceLastBreak } from "./strengthEstimate";

const DAY = 86_400_000;

describe("strengthEstimate", () => {
  it("counts reps left and caps long sets at 15", () => {
    expect(setEstimateKg(100, 5, repsLeft(8))).toBeCloseTo(100 * (1 + 7 / 30));
    expect(setEstimateKg(30, 20)).toBeCloseTo(30 * 1.5);
    expect(repsLeft(undefined)).toBe(0);
    expect(repsLeft(5)).toBe(3);
  });

  it("rolls the best of the last four sessions within six weeks", () => {
    const pts = [100, 104, 90, 92, 93, 95].map((value, i) => ({ date: i * 7 * DAY, value }));
    // One off day (90) holds at 104 until 104 is four sessions old.
    expect(rollingEstimate(pts)).toEqual([100, 104, 104, 104, 104, 95]);
    // Past six weeks, an older best stops counting.
    expect(rollingEstimate([{ date: 0, value: 120 }, { date: 50 * DAY, value: 100 }])).toEqual([120, 100]);
  });

  it("finds the first session after the latest break of 3+ weeks", () => {
    expect(sinceLastBreak([0, 7, 60, 67].map((d) => ({ date: d * DAY })))).toBe(2);
    expect(sinceLastBreak([0, 7, 14].map((d) => ({ date: d * DAY })))).toBe(0);
  });
});
