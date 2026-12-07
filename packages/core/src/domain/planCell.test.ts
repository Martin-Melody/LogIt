import { describe, expect, it } from "vitest";
import { cellText, readCell, type CellSet } from "./planCell";

const sets = (text: string): CellSet[] => {
  const r = readCell(text);
  if (!r.ok) throw new Error(r.error);
  return r.sets;
};

describe("reading a plan cell", () => {
  it("sets and reps, ranges, and a + on the last set", () => {
    expect(sets("5x5")).toHaveLength(5);
    expect(sets("5×5")[0]).toEqual({ setType: "normal", reps: 5 });
    expect(sets("3x8-12")[2]).toEqual({ setType: "normal", repsMin: 8, repsMax: 12 });
    const plus = sets("3x5+");
    expect(plus.map((s) => s.setType)).toEqual(["normal", "normal", "amrap"]);
    expect(plus.every((s) => s.reps === 5)).toBe(true);
    expect(sets("5+")).toEqual([{ setType: "amrap", reps: 5 }]);
    expect(sets("3x8-12+").at(-1)).toEqual({ setType: "amrap", repsMin: 8, repsMax: 12 });
    expect(sets("1x+")).toEqual([{ setType: "amrap" }]);
  });

  it("loads: % of their max, kg, RPE and bodyweight", () => {
    expect(sets("3x5 @75%")[0]).toMatchObject({ percent1RM: 75 });
    expect(sets("3x5 @ 80")[0]).toMatchObject({ weight: 80 });
    expect(sets("3x5 80kg")[0]).toMatchObject({ weight: 80 });
    expect(sets("3x10 @8")[0]).toMatchObject({ weight: 8 });
    expect(sets("3x3-5 @RPE8")[0]).toMatchObject({ rpe: 8 });
    expect(sets("3x3-5 rpe 8.5")[0]).toMatchObject({ rpe: 8.5 });
    expect(sets("3x5 @80 RPE8")[0]).toMatchObject({ weight: 80, rpe: 8 });
    expect(sets("3x10 BW")[0]).toMatchObject({ weight: 0 });
    expect(sets("bw x 10")[0]).toMatchObject({ weight: 0, reps: 10 });
    expect(sets("3x5 @62,5")[0]).toMatchObject({ weight: 62.5 });
    expect(sets("3x5 @72,5%")[0]).toMatchObject({ percent1RM: 72.5 });
  });

  it("different sets separated by commas (5/3/1, pyramids)", () => {
    const w1 = sets("5@65%, 5@75%, 5+@85%");
    expect(w1.map((s) => [s.reps, s.percent1RM, s.setType])).toEqual([[5, 65, "normal"], [5, 75, "normal"], [5, 85, "amrap"]]);
    expect(sets("12,10,8").map((s) => s.reps)).toEqual([12, 10, 8]);
    expect(sets("1x3 @110, 2x5 @95").map((s) => s.weight)).toEqual([110, 95, 95]);
  });

  it("holds and carries", () => {
    expect(sets("3x0:45")[0]).toEqual({ setType: "normal", durationSec: 45 });
    expect(sets("3x45s")[0]).toEqual({ setType: "normal", durationSec: 45 });
    expect(sets("3x40m")[0]).toEqual({ setType: "normal", distanceM: 40 });
  });

  it("not this week, and errors that say how to fix it", () => {
    expect(readCell("")).toEqual({ ok: true, sets: [] });
    expect(readCell("—")).toEqual({ ok: true, sets: [] });
    expect(readCell("5x")).toEqual({ ok: false, error: "Reps missing. Try 5x8 or 5x8-12." });
    expect(readCell("3x5 @RPE11")).toMatchObject({ ok: false, error: "RPE goes from 1 to 10." });
    expect(readCell("3x5 @lots")).toMatchObject({ ok: false });
    expect(readCell("heavy")).toMatchObject({ ok: false });
    expect(readCell("30x5")).toMatchObject({ ok: false });
  });
});

describe("writing a plan cell", () => {
  it("round-trips what coaches type, in one tidy form", () => {
    const cases: [string, string][] = [
      ["5x5", "5×5"],
      ["3x8-12 @RPE8", "3×8-12 @ RPE8"],
      ["3x5+ @75%", "3×5+ @ 75%"],
      ["5@65%, 5@75%, 5+@85%", "5 @ 65%, 5 @ 75%, 5+ @ 85%"],
      ["5x10 @50%", "5×10 @ 50%"],
      ["3x10 bw", "3×10 @ BW"],
      ["3x0:45", "3×0:45"],
      ["1x3 @110, 2x5 @95", "3 @ 110, 2×5 @ 95"],
      ["12,10,8", "12, 10, 8"],
      ["—", "—"],
    ];
    for (const [typed, shown] of cases) {
      expect(cellText(sets(typed))).toBe(shown);
      expect(cellText(sets(shown))).toBe(shown);
    }
  });

  it("leaves warm-ups out", () => {
    expect(cellText([{ setType: "warmup", reps: 5, weight: 20 }, ...sets("3x5 @100")])).toBe("3×5 @ 100");
  });
});
