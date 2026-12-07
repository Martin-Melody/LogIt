import { describe, expect, it } from "vitest";
import { cellText, cellWords, readCell, type CellSet } from "./planCell";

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

describe("kinds of set in a cell (round 2, canvas row ST)", () => {
  const words = (text: string) => cellWords(sets(text));
  it("to failure, each side and RIR apply to every set", () => {
    expect(sets("3x8-12F").map((s) => s.setType)).toEqual(["failure", "failure", "failure"]);
    expect(sets("3x10/side").every((s) => s.perSide)).toBe(true);
    expect(sets("3x8 @2rir")[0]).toMatchObject({ rpe: 8, rir: true });
    expect(words("3x8-12F")).toEqual(["3 × 8-12, to failure"]);
    expect(words("3x10/side")).toEqual(["3 × 10 each side"]);
    expect(words("3x12 @2rir")).toEqual(["3 × 12 @ 2 in reserve"]);
  });
  it("rest-pause: RP on the last set, or the exact mini-sets", () => {
    const rp = sets("4x12 @rpe8 RP");
    expect(rp.map((s) => s.setType)).toEqual(["normal", "normal", "normal", "normal", "rest-pause", "rest-pause"]);
    expect(words("4x12 @rpe8 RP")).toEqual(["4 × 12 @ RPE 8, last set rest-pause"]);
    expect(sets("8+4+2").map((s) => [s.setType, s.reps])).toEqual([["normal", 8], ["rest-pause", 4], ["rest-pause", 2]]);
    expect(words("8+4+2")).toEqual(["8 + 4 + 2 rest-pause"]);
  });
  it("drop sets work out the lighter weights when the load is known", () => {
    const d = sets("3x8 @32.5 +2 drops @-20%");
    expect(d.map((s) => [s.setType, s.weight])).toEqual([["normal", 32.5], ["normal", 32.5], ["normal", 32.5], ["dropset", 26], ["dropset", 21]]);
    expect(words("3x8 @32.5 +2 drops @-20%")).toEqual(["3 × 8 @ 32.5 kg, last set 2 drops of 20%"]);
    expect(sets("1x10 @75% +1 drop").at(-1)).toMatchObject({ setType: "dropset", percent1RM: 60, dropPct: 20 });
  });
  it("myo-reps and clusters", () => {
    expect(sets("15 myo 4x5").map((s) => [s.setType, s.reps])).toEqual([["normal", 15], ...Array(4).fill(["myo-reps", 5])]);
    expect(words("15 myo 4x5")).toEqual(["15, then 4 × 5 myo-reps"]);
    expect(sets("5x(2+2+2) @85%")[0]).toMatchObject({ reps: 6, cluster: [2, 2, 2], percent1RM: 85 });
    expect(words("5x(2+2+2) @85%")).toEqual(["5 clusters of 2+2+2 @ 85%"]);
  });
  it("back-off sets are off the first set; added weight on bodyweight", () => {
    const b = sets("1x3 @80%, 4x5 @-10%");
    expect(b.at(-1)).toMatchObject({ offTopPct: 10, percent1RM: 72 });
    expect(words("1x3 @rpe8, 4x5 @-10%")).toEqual(["3 @ RPE 8", "then 4 × 5 at 10% less"]);
    expect(readCell("4x5 @-10%")).toMatchObject({ ok: false });
    expect(sets("3x8 @BW+10")[0]).toMatchObject({ weight: 10, plusBodyweight: true });
    expect(words("3x8-12 @bw+10")).toEqual(["3 × 8-12 @ BW + 10 kg"]);
  });
  it("every short form reads back as typed", () => {
    for (const t of ["3x8-12F", "3x10/side", "3x8 @2RIR", "4x12 @RPE8 RP", "8+4+2", "3x8 @32.5 +2 drops", "10 @75% +1 drop @-25%", "15 myo 4x5", "5x(2+2+2) @85%", "3 @RPE8, 4x5 @-10%", "3x8 @BW+10"])
      expect(cellText(sets(t)).replace(/×/g, "x").replace(/ @ /g, " @")).toBe(t);
  });
  it("F and myo also read as words, so the phone's chips can just add them", () => {
    expect(sets("3x8 @80 F").map((s) => s.setType)).toEqual(["failure", "failure", "failure"]);
    expect(sets("1x15 myo 4x5")).toHaveLength(5);
  });
});
