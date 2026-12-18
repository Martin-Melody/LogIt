import { describe, expect, it } from "vitest";
import { attempts, bigThreeNow, fitSeason, movePart, planSeason, resizePart, seasonFromPlugin, seasonView, weeksToMeet, withMeetTotal } from "./season";
import { currentBlock, mondayOf } from "./mesocycle";

const WEEK = 7 * 86_400_000;
const jan4 = Date.parse("2027-01-04T12:00:00Z"), apr17 = Date.parse("2027-04-17T12:00:00Z");

describe("seasons (B34, B35)", () => {
  it("fits Build, Strength, Peak and Meet week back from the date", () => {
    expect(fitSeason(15)).toEqual({ build: 6, strength: 5, peak: 3, meet: 1 });
    expect(fitSeason(9)).toEqual({ build: 0, strength: 5, peak: 3, meet: 1 });
    expect(fitSeason(6)).toEqual({ build: 0, strength: 3, peak: 2, meet: 1 });
    expect(fitSeason(2)).toBeNull();
  });
  it("plans the blocks back to back, the season tag on each, and follows along", () => {
    const blocks = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "Season", id: "se" })!;
    expect(blocks.map((b) => [b.season!.part, b.weeks.length])).toEqual([["build", 6], ["strength", 5], ["peak", 3], ["meet", 1]]);
    expect(blocks[1]!.startedAtMs).toBe(mondayOf(jan4) + 6 * WEEK);
    expect(blocks[2]!.weeks.map((w) => w?.name ?? w?.kind)).toEqual(["heavy", "Heavy single", "Taper"]);
    const inStrengthsLastWeek = mondayOf(jan4) + 10 * WEEK + 86_400_000;
    expect(currentBlock(blocks, inStrengthsLastWeek)?.season?.part).toBe("strength");
    const v = seasonView(blocks, "se", inStrengthsLastWeek)!;
    expect([v.week, v.of, v.now]).toEqual([11, 15, "strength"]);
  });
  it("resizes a part from the others, keeping Peak at two weeks or more (B41)", () => {
    expect(resizePart({ build: 0, strength: 5, peak: 3, meet: 1 }, "strength", 6)).toEqual({ parts: { build: 0, strength: 6, peak: 2, meet: 1 }, note: "Peak drops to 2 weeks to fit." });
    expect(resizePart({ build: 0, strength: 6, peak: 2, meet: 1 }, "strength", 7)).toBeNull();
  });
  it("refits the blocks after a resize, never touching a done part", async () => {
    const { refitSeason } = await import("./season");
    const blocks = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "se" })!;
    const at = mondayOf(jan4) + 7 * WEEK + 86_400_000;
    const v = seasonView(blocks, "se", at)!;
    const r = refitSeason(v, { build: 6, strength: 6, peak: 2, meet: 1 }, at)!;
    expect(r.map((b) => b.weeks.length)).toEqual([6, 6, 2, 1]);
    expect(r[3]!.startedAtMs).toBe(blocks[3]!.startedAtMs);
    expect(refitSeason(v, { build: 5, strength: 6, peak: 3, meet: 1 }, at)).toBeNull();
  });
  it("never pauses a season's block for a break", async () => {
    const { shouldPauseForBreak } = await import("./mesocycle");
    const blocks = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "se" })!;
    expect(shouldPauseForBreak(blocks[1]!, jan4, mondayOf(jan4) + 9 * WEEK)).toBe(false);
  });
  it("puts attempts at about 91, 96 and 100% of the expected max", () => {
    expect(attempts(138)).toEqual([125, 132.5, 137.5]);
  });
});

describe("season planner plugins", () => {
  it("takes parts that add up, with its own weeks for a part, and says who planned it", () => {
    const r = seasonFromPlugin({ parts: { build: 8, strength: 4, peak: 2, meet: 1 }, weeks: { peak: [{ kind: "own", name: "Heavy", progression: "moves" }, "x"], strength: [null] }, reasoning: "Long build" }, 15);
    expect(r?.parts).toEqual({ build: 8, strength: 4, peak: 2, meet: 1 });
    expect(r?.weeksFor.peak).toEqual([{ kind: "own", name: "Heavy", progression: "moves" }, null]);
    expect(r?.weeksFor.strength).toBeUndefined();
    const blocks = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "x", parts: r!.parts, weeksFor: r!.weeksFor, plannedBy: "Long build" })!;
    expect(blocks.map((b) => b.weeks.length)).toEqual([8, 4, 2, 1]);
    expect(blocks[2]!.weeks[0]).toMatchObject({ name: "Heavy" });
    expect(blocks[0]!.season?.plannedBy).toBe("Long build");
  });
  it("turns down parts that don't fit the season", () => {
    expect(seasonFromPlugin({ parts: { build: 8, strength: 4, peak: 2, meet: 1 } }, 14)).toBeNull();
    expect(seasonFromPlugin({ parts: { build: 9, strength: 4, peak: 2, meet: 0 } }, 15)).toBeNull();
    expect(seasonFromPlugin({ parts: { build: 8.5, strength: 3.5, peak: 2, meet: 1 } }, 15)).toBeNull();
    expect(seasonFromPlugin(null, 15)).toBeNull();
  });
});

describe("moving a block whole (B41)", () => {
  const parts = { build: 7, strength: 4, peak: 3, meet: 1 };
  it("the block before takes the weeks, the one after gives them", () => {
    expect(movePart(parts, "strength", 1)).toEqual({ build: 8, strength: 4, peak: 2, meet: 1 });
    expect(movePart(parts, "strength", -2)).toEqual({ build: 5, strength: 4, peak: 5, meet: 1 });
  });
  it("can't squeeze Peak under 2, or move the first block or Peak (meet week is fixed)", () => {
    expect(movePart(parts, "strength", 2)).toBeNull();
    expect(movePart(parts, "build", 1)).toBeNull();
    expect(movePart(parts, "peak", -1)).toBeNull();
  });
});

describe("training for a meet (F2)", () => {
  it("plans a season on a program, ending on the meet day", () => {
    const blocks = planSeason({ plan: { kind: "program", programId: "p1" }, dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "meet", total: { squat: 185, bench: 125, deadlift: 220 } }, name: "Meet", id: "m" })!;
    expect(blocks.every((b) => b.plan.kind === "program" && b.plan.programId === "p1")).toBe(true);
    expect(blocks.at(-1)!.season!.part).toBe("meet");
    expect(mondayOf(blocks.at(-1)!.startedAtMs!)).toBe(mondayOf(apr17));
    // No split and no program: whatever's logged.
    expect(planSeason({ dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "meet" }, name: "M", id: "m" })![0]!.plan).toEqual({ kind: "none" });
  });
  it("adds up the total, and finds the competition lifts by name", async () => {
    const { totalKg, bigThreeNames, seasonPlannerInput } = await import("./season");
    expect(totalKg({ squat: 185, bench: 125, deadlift: 220 })).toBe(530);
    expect(bigThreeNames(["Front Squat", "Pause Squat", "Squat", "Close-Grip Bench Press", "Bench Press", "Romanian Deadlift", "Deadlift"])).toEqual({ squat: "Squat", bench: "Bench Press", deadlift: "Deadlift" });
    expect(bigThreeNames(["Goblet Squat", "Bench Press"])).toEqual({ bench: "Bench Press" });
    expect(seasonPlannerInput(12, { kind: "meet", total: { squat: 185, bench: 125, deadlift: 220 } }, jan4, apr17).aim).toEqual({ kind: "meet", totalKg: 530 });
  });
});

describe("shifting a season after weeks off (F3)", () => {
  // The board's season: 8 weeks Build, 3 Peak, meet week; two weeks off, so the calendar says week 7.
  const parts = { build: 8, strength: 0, peak: 3, meet: 1 };
  const start = mondayOf(jan4);
  const meet = start + 11 * WEEK + 5 * 86_400_000;
  const blocks = planSeason({ splitId: "s", dateMs: meet, fromMs: jan4, nowMs: jan4, aim: { kind: "meet" }, name: "Meet", id: "m", parts })!;
  const at = start + 6 * WEEK + 2 * 86_400_000;
  const v = seasonView(blocks, "m", at)!;

  it("keeps the meet date: back to week 5, Build two weeks shorter, Peak and meet week as they were", async () => {
    const { shiftSeason } = await import("./season");
    expect(v.week).toBe(7);
    const r = shiftSeason(v, 2, "keep", at)!;
    expect(r.map((b) => [b.season!.part, b.weeks.length])).toEqual([["build", 6], ["peak", 3], ["meet", 1]]);
    expect(r[0]!.startedAtMs).toBe(start + 2 * WEEK);
    expect(r[2]!.startedAtMs).toBe(blocks[2]!.startedAtMs);
    expect(r[2]!.season!.dateMs).toBe(meet);
    expect(r[0]!.weeks.at(-1)?.kind).toBe("deload");
    const after = seasonView(r, "m", at)!;
    expect([after.week, after.of, after.weeksToGo]).toEqual([5, 10, v.weeksToGo]);
  });
  it("moves everything: back to week 5, the meet two weeks later", async () => {
    const { shiftSeason } = await import("./season");
    const r = shiftSeason(v, 2, "move", at)!;
    expect(r.map((b) => b.weeks.length)).toEqual([8, 3, 1]);
    expect(r[2]!.startedAtMs).toBe(mondayOf(blocks[2]!.startedAtMs! + 2 * WEEK + 86_400_000));
    expect(r.every((b) => b.season!.dateMs === meet + 2 * WEEK)).toBe(true);
    expect(seasonView(r, "m", at)!.week).toBe(5);
  });
  it("goes back into a part that was done, and leaves the parts before it alone", async () => {
    const { shiftSeason } = await import("./season");
    const four = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "se" })!; // 6, 5, 3, 1
    const inStrength = start + 6 * WEEK + 86_400_000; // Strength's week 1
    const sv = seasonView(four, "se", inStrength)!;
    const r = shiftSeason(sv, 2, "move", inStrength)!;
    expect(r.map((b) => b.season!.part)).toEqual(["build", "strength", "peak", "meet"]);
    expect(r[0]!.startedAtMs).toBe(start + 2 * WEEK);
    const after = seasonView([...four.filter((b) => !r.some((x) => x.id === b.id)), ...r], "se", inStrength)!;
    expect([after.week, after.now]).toEqual([5, "build"]);
  });
  it("can't keep the date when there's no room, or go back past the start", async () => {
    const { shiftSeason } = await import("./season");
    const short = planSeason({ splitId: "s", dateMs: start + 3 * WEEK, fromMs: jan4, nowMs: jan4, aim: { kind: "meet" }, name: "M", id: "x", parts: { build: 0, strength: 1, peak: 2, meet: 1 } })!;
    const inPeak = start + 2 * WEEK + 86_400_000;
    expect(shiftSeason(seasonView(short, "x", inPeak)!, 1, "keep", inPeak)).toBeNull();
    expect(shiftSeason(v, 7, "move", at)).toBeNull();
    expect(shiftSeason(v, 0, "move", at)).toBeNull();
  });
  it("a resize after a shift keeps the weeks off where they were", async () => {
    const { shiftSeason, refitSeason } = await import("./season");
    const four = planSeason({ splitId: "s", dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "se" })!;
    const inStrength = start + 8 * WEEK + 86_400_000; // Strength's week 3
    const r = shiftSeason(seasonView(four, "se", inStrength)!, 2, "move", inStrength)!; // Strength from week 1 again
    const all = [four[0]!, ...r];
    const sv = seasonView(all, "se", inStrength)!;
    expect(sv.week).toBe(7);
    const re = refitSeason(sv, { build: 6, strength: 4, peak: 4, meet: 1 }, inStrength)!;
    expect(re[1]!.startedAtMs).toBe(r[0]!.startedAtMs);
    expect(re[0]!.startedAtMs).toBe(four[0]!.startedAtMs);
  });
});

describe("weeks to the meet (round 30, Tom)", () => {
  it("is Monday to Monday, the same on any day of the week and for seasonView", () => {
    const meet = Date.parse("2027-03-13T12:00:00Z"); // Saturday
    for (const d of ["2026-12-14", "2026-12-17", "2026-12-20"]) expect(weeksToMeet(Date.parse(`${d}T12:00:00Z`), meet)).toBe(12);
    expect(weeksToMeet(meet + WEEK, meet)).toBe(0);
  });
});

describe("meet total after the fact (round 30, Tom)", () => {
  const aim = { kind: "meet" as const };
  const blocks = planSeason({ dateMs: apr17, fromMs: jan4, nowMs: jan4, aim, name: "Meet", id: "m" })!;
  it("puts the total on every block of a meet season, and clears it", () => {
    const total = { squat: 200, bench: 130, deadlift: 240 };
    const set = withMeetTotal(blocks, "m", total, jan4);
    expect(set).toHaveLength(blocks.length);
    expect(seasonView(set, "m", jan4)!.aim).toEqual({ kind: "meet", total });
    expect(seasonView(withMeetTotal(set, "m", null, jan4), "m", jan4)!.aim).toEqual({ kind: "meet" });
  });
  it("leaves other kinds of season alone", () => {
    const g = planSeason({ dateMs: apr17, fromMs: jan4, nowMs: jan4, aim: { kind: "date" }, name: "S", id: "d" })!;
    expect(withMeetTotal(g, "d", { squat: 1, bench: 1, deadlift: 1 }, jan4)).toEqual([]);
  });
});

describe("the big three's estimated max now (one expected max everywhere)", () => {
  const typed = (exerciseName: string, weightKg: number, reps: number) => ({ exerciseName, weightKg, reps, enteredAtMs: jan4 - 86_400_000 });
  it("counts the bests typed at setup, so the meet dialog shows a total straight away", () => {
    const now = bigThreeNow([], [typed("Squat", 180, 3), typed("Bench Press", 120, 3), typed("Deadlift", 220, 2)], jan4);
    // The same Epley numbers the best-lifts hint and the workout's Why sheet show: 180 × 3 = 198, 120 × 3 = 132, 220 × 2 = 234.7.
    expect(now.lifts).toEqual({ squat: 198, bench: 132, deadlift: 234.5 });
    expect(now.total).toBe(564.5);
  });
});
