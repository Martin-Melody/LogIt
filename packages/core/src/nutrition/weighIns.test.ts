import { describe, expect, it } from "vitest";
import type { WeightEntry } from "../domain/nutrition";
import { formatWeighIn, fromDisplayWeight } from "../domain/units";
import { smoothWeightSeries } from "./trend";
import { trendInRange, weighInWeeks } from "./weighIns";

let seq = 0;
function entry(dateIso: string, weightKg: number, deleted = false): WeightEntry {
  seq += 1;
  return { id: `wt_${seq}`, dateIso, weightKg, createdAtMs: seq, updatedAtMs: seq, ...(deleted ? { deletedAtMs: seq } : {}) };
}

describe("formatWeighIn", () => {
  it("keeps two decimals and drops a trailing zero, never below one decimal", () => {
    expect(formatWeighIn(82.35, "kg")).toBe("82.35 kg");
    expect(formatWeighIn(82.4, "kg")).toBe("82.4 kg");
    expect(formatWeighIn(82, "kg")).toBe("82.0 kg");
    expect(formatWeighIn(82.35, "kg", { withUnit: false })).toBe("82.35");
  });

  it("gives back the pounds that were typed", () => {
    expect(formatWeighIn(fromDisplayWeight(181.4, "lbs"), "lbs")).toBe("181.4 lb");
    expect(formatWeighIn(fromDisplayWeight(181.45, "lbs"), "lbs")).toBe("181.45 lb");
  });
});

describe("weighInWeeks", () => {
  // 2026-12-08 is a Tuesday; its week starts Monday 7 Dec.
  const today = "2026-12-08";

  it("groups Mon–Sun, newest week and newest day first", () => {
    const weeks = weighInWeeks(
      [entry("2026-11-30", 82.8), entry("2026-12-06", 82.0), entry("2026-12-07", 82.5), entry("2026-12-08", 82.3), entry("2026-11-24", 83)],
      today,
    );
    expect(weeks.map((w) => [w.startIso, w.endIso, w.which])).toEqual([
      ["2026-12-07", "2026-12-13", "this"],
      ["2026-11-30", "2026-12-06", "last"],
      ["2026-11-23", "2026-11-29", "older"],
    ]);
    expect(weeks[0].entries.map((e) => e.dateIso)).toEqual(["2026-12-08", "2026-12-07"]);
  });

  it("averages each week and compares with the week before", () => {
    const [thisWeek, lastWeek, older] = weighInWeeks(
      [entry("2026-12-07", 82.4), entry("2026-12-08", 82.2), entry("2026-11-30", 82.8), entry("2026-12-02", 82.6), entry("2026-11-24", 83)],
      today,
    );
    expect(thisWeek.avgKg).toBeCloseTo(82.3);
    expect(thisWeek.changeKg).toBeCloseTo(-0.4);
    expect(lastWeek.changeKg).toBeCloseTo(-0.3);
    expect(older.changeKg).toBeNull();
  });

  it("leaves out deleted weigh-ins and the weeks they empty", () => {
    const weeks = weighInWeeks([entry("2026-12-07", 82.4), entry("2026-11-30", 90, true)], today);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].changeKg).toBeNull();
  });

  it("is empty with no weigh-ins", () => {
    expect(weighInWeeks([], today)).toEqual([]);
  });
});

describe("trendInRange", () => {
  const entries = Array.from({ length: 120 }, (_, i) => entry(new Date(Date.UTC(2026, 7, 10 + i)).toISOString().slice(0, 10), 85 - i * 0.02));
  const trend = smoothWeightSeries(entries);
  const today = entries.at(-1)!.dateIso;

  it("keeps the points inside the range and the rest of the trend as is", () => {
    const month = trendInRange(trend, "1M", today);
    expect(month.points[0].dateIso >= "2026-11-07").toBe(true);
    expect(month.points.length).toBe(31);
    expect(month.currentKg).toBe(trend.currentKg);
    expect(month.weeklyRateKg).toBe(trend.weeklyRateKg);
  });

  it("doesn't restart the smoothing at the range's first day", () => {
    const month = trendInRange(trend, "1M", today);
    const sameDay = trend.points.find((p) => p.dateIso === month.points[0].dateIso)!;
    expect(month.points[0].smoothedKg).toBe(sameDay.smoothedKg);
  });

  it("All and a range longer than the history give everything", () => {
    expect(trendInRange(trend, "All", today).points).toHaveLength(120);
    expect(trendInRange(trend, "1Y", today).points).toHaveLength(120);
  });
});
