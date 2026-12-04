import { describe, expect, it } from "vitest";
import { blockPctAt, blockWeeks, combineLighter, lighterBlockFor, type TrainingBlockTag } from "./trainingBlockTag";

const DAY = 86_400_000;
const START = Date.parse("2026-12-03T00:00:00Z");
const tag = (o: Partial<TrainingBlockTag>): TrainingBlockTag =>
  ({ id: "t", exerciseName: "Bench Press", startMs: START, reason: "injury", createdAtMs: 0, loadPct: 70, ...o });

describe("lighter blocks", () => {
  it("holds its % until it ends, and plans nothing outside it", () => {
    const t = tag({ endMs: START + 28 * DAY });
    expect(blockPctAt(t, START + DAY)).toBe(70);
    expect(blockPctAt(t, START + 27 * DAY)).toBe(70);
    expect(blockPctAt(t, START + 29 * DAY)).toBeNull();
    expect(blockPctAt(t, START - DAY)).toBeNull();
    expect(blockPctAt(tag({ loadPct: undefined }), START + DAY)).toBeNull();
    expect(blockPctAt(tag({}), START + 400 * DAY)).toBe(70); // no end: until "I'm back"
  });

  it("builds back up a step a week, 100 by the end", () => {
    const t = tag({ endMs: START + 28 * DAY, rampToFull: true });
    expect([0, 7, 14, 21].map((d) => blockPctAt(t, START + d * DAY + 1))).toEqual([70, 75, 85, 90]);
  });

  it("covers its lifts or every lift, and the lightest wins", () => {
    const tags = [tag({ id: "a", exerciseId: "bench" }), tag({ id: "b", allLifts: true, exerciseName: "All lifts", loadPct: 90 })];
    expect(lighterBlockFor(tags, { id: "bench", name: "Bench Press" }, START + DAY)).toEqual({ pct: 70, tagId: "a" });
    expect(lighterBlockFor(tags, { id: "row", name: "Barbell Row" }, START + DAY)).toEqual({ pct: 90, tagId: "b" });
    expect(lighterBlockFor([tags[0]!], { name: "bench press" }, START + DAY)).toEqual({ pct: 70, tagId: "a" });
  });

  it("today's effort and a block: the lighter one", () => {
    expect(combineLighter(90, { pct: 70, tagId: "a" })).toEqual({ pct: 70, tagId: "a" });
    expect(combineLighter(60, { pct: 70, tagId: "a" })).toEqual({ pct: 60 });
    expect(combineLighter(100, null)).toBeNull();
  });
});

describe("blockWeeks", () => {
  it("counts the end day in: two weeks from a Monday to the Monday two weeks on", () => {
    const start = Date.UTC(2026, 11, 7);
    const endOfDay = (d: number) => Date.UTC(2026, 11, d) + 86_400_000 - 1;
    expect(blockWeeks({ startMs: start, endMs: endOfDay(21) })).toBe(2);
    expect(blockWeeks({ startMs: start, endMs: endOfDay(20) })).toBe(2);
    expect(blockWeeks({ startMs: start, endMs: endOfDay(13) })).toBe(1);
  });
});
