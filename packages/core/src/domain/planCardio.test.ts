import { describe, expect, it } from "vitest";
import { cardioText, cardioWords, drillText, drillWords, readCardioCell, readDrillCell } from "./planCardio";

const cardio = (t: string) => { const r = readCardioCell(t); if (!r.ok) throw new Error(r.error); return r.cell; };
const drill = (t: string) => { const r = readDrillCell(t); if (!r.ok) throw new Error(r.error); return r.cell; };

describe("cardio cells (canvas row TF)", () => {
  it("intervals with rest after each, and how hard", () => {
    const c = cardio("8x500m /3:30 @2:00/500m");
    expect(c.pieces).toHaveLength(8);
    expect(c.pieces[0]).toEqual({ distanceM: 500, restSec: 210 });
    expect(c.pieces[7]).toEqual({ distanceM: 500 });
    expect(c.target).toEqual({ pace: { sec: 120, perM: 500 } });
    expect(cardioWords(c)).toEqual(["8 × 500 m, 3:30 rest after each", "@ 2:00 /500 m"]);
    expect(cardioText(c)).toBe("8x500m /3:30 @2:00/500m");
  });
  it("a pyramid, pieces that differ, steady and timed", () => {
    const p = cardio("250m /1:30, 500m /3:00, 750m /4:30, 1000m /6:00, 750m /4:30, 500m /3:00, 250m");
    expect(p.pieces.map((x) => x.restSec)).toEqual([90, 180, 270, 360, 270, 180, undefined]);
    expect(cardioText(p)).toBe("250m /1:30, 500m /3:00, 750m /4:30, 1km /6:00, 750m /4:30, 500m /3:00, 250m");
    expect(cardioWords(cardio("3000m, 2500m, 2000m /5:00"))).toEqual(["3000 m, 2500 m, 2000 m, 5:00 rest after each"]);
    expect(cardioWords(cardio("10km @zone2 hr130-145"))).toEqual(["10 km", "zone 2, heart rate 130-145"]);
    expect(cardioWords(cardio("30:00 @rpe6"))).toEqual(["30 min", "RPE 6"]);
    expect(cardioWords(cardio("6x1:00 /2:00"))).toEqual(["6 × 1:00, 2:00 rest after each"]);
    // In a word, with or without the @ (30.34: "20 min easy" for the bike was refused).
    expect(cardio("20 min easy")).toEqual({ pieces: [{ durationSec: 1200 }], target: { feel: "easy" } });
    expect(cardioWords(cardio("20 min easy"))).toEqual(["20 min", "easy"]);
    expect(cardioText(cardio("20 min easy"))).toBe("20:00 @easy");
    expect(cardio(cardioText(cardio("5km @zone2 steady"))).target).toEqual({ zone: 2, feel: "steady" });
    expect(cardio("30:00 @hard").target).toEqual({ feel: "hard" });
    expect(readCardioCell("8x500 /3:30").ok).toBe(false);
    expect(cardio("—").pieces).toEqual([]);
  });
});

describe("drill cells", () => {
  it("reps or holds, each side, a range of time, minutes", () => {
    expect(drill("2x10/side")).toEqual({ sets: 2, reps: 10, perSide: true });
    expect(drill("0:30-2:00/side")).toEqual({ sets: 1, holdSec: 30, holdMaxSec: 120, perSide: true });
    expect(drill("5min")).toEqual({ sets: 1, minutes: 5 });
    expect(drill("1x5-10/side")).toEqual({ sets: 1, reps: 5, repsMax: 10, perSide: true });
    expect(drillWords(drill("1x15/side"))).toBe("15 each side");
    expect(drillWords(drill("0:20-0:30/side"))).toBe("0:20-0:30 each side");
    expect(drillText(drill("2x10/side"))).toBe("2x10/side");
    expect(readDrillCell("3x10 @20").ok).toBe(false);
  });
});

describe("cardio and drill rows in the table", () => {
  it("week 1 sets the row, later weeks keep their own; the workout's day follows", async () => {
    const { otherCell, typeOtherCell } = await import("./planTable");
    const { dayForWeek, createCoachProgram, addCardioBlock, addMobilityBlock, addDay } = await import("./CoachProgram");
    const { setLength, templateOf } = await import("./programBuilder");
    let p = setLength(createCoachProgram("Pete"), 3);
    p = addDay(p, templateOf(p).id, "Mon");
    p = setLength(p, 3);
    const w = templateOf(p).id, d = templateOf(p).days[0]!.id;
    p = addCardioBlock(p, w, d, "Rowing machine");
    const row = templateOf(p).days[0]!.blocks.at(-1)!.id;
    const ok = (r: ReturnType<typeof typeOtherCell>) => { if (!r.ok) throw new Error(r.error); return r.program; };
    p = ok(typeOtherCell(p, row, 1, "8x500m /3:30"));
    p = ok(typeOtherCell(p, row, 2, "4x1000m /5:00"));
    expect(otherCell(p, row, 1)!.words).toEqual(["8 × 500 m, 3:30 rest after each"]);
    expect(otherCell(p, row, 2)).toMatchObject({ typed: true, words: ["4 × 1000 m, 5:00 rest after each"] });
    expect(otherCell(p, row, 3)).toMatchObject({ typed: false, text: "8x500m /3:30" });
    const day = (n: number) => dayForWeek(templateOf(p).days[0]!, n).blocks.find((b) => b.id === row) as { pieces?: unknown[] } | undefined;
    expect(day(2)!.pieces).toHaveLength(4);
    expect(day(3)!.pieces).toHaveLength(8);
    p = ok(typeOtherCell(p, row, 3, "—"));
    expect(day(3)).toBeUndefined();
    void addMobilityBlock;
  });
});
