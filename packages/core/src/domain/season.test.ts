import { describe, expect, it } from "vitest";
import { attempts, fitSeason, movePart, planSeason, resizePart, seasonFromPlugin, seasonView } from "./season";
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
