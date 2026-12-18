import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deloadNextWeek, deloadProposal, cellKey, copyWeek, fillCellToEnd, insertWeek, setBlockCell, startDraft, easierWeekDue, repeatIfDue, blockToday, easierSpans, easierSpansText, blockWeekNumber, currentBlock, easierWeek, everyNthWeek, mondayOf, newMesocycle, nextMonday, pauseBlock, replanWeeks, resumeBlock, runAgain, setBlockWeek, shouldPauseForBreak, weeksAway, templateWeeks } from "./mesocycle";
import type { WorkoutSplit } from "./WorkoutSplit";

const DAY = 86_400_000;
const MON = new Date("2026-11-30T00:00:00").getTime(); // a Monday
const kinds = (w: ({ kind: string } | null)[]) => w.map((x) => x?.kind ?? "normal");

describe("block templates (B4)", () => {
  it("plans each shape", () => {
    expect(kinds(templateWeeks("build-deload", 5))).toEqual(["normal", "normal", "normal", "normal", "deload"]);
    expect(kinds(templateWeeks("strength", 5))).toEqual(["normal", "normal", "normal", "heavy", "deload"]);
    expect(kinds(templateWeeks("find-first", 5))).toEqual(["find", "normal", "normal", "normal", "deload"]);
    expect(kinds(templateWeeks("build-deload", 4, "when-needed"))).toEqual(["normal", "normal", "normal", "normal"]);
  });
  it("keeps a week changed by hand when the length changes", () => {
    const b = setBlockWeek(newMesocycle({ plan: { kind: "none" }, nowMs: MON }), 2, { kind: "test", lastSetAmrap: true, progression: "moves" }, MON);
    expect(kinds(replanWeeks(b, 6).weeks)).toEqual(["normal", "test", "normal", "normal", "normal", "deload"]);
  });
});

describe("which week it is", () => {
  const b = newMesocycle({ plan: { kind: "none" }, startAtMs: MON, nowMs: MON });
  it("counts calendar weeks from the start, and is done after the last", () => {
    expect(blockToday(b, MON + 2 * DAY)).toMatchObject({ number: 1, status: "running" });
    expect(blockToday(b, MON + 29 * DAY)).toMatchObject({ number: 5, status: "running", type: { kind: "deload" }, week: { kind: "deload", number: 5, of: 5, blockId: b.id } });
    expect(blockToday(b, MON + 36 * DAY).status).toBe("done");
  });
  it("counts passes through a rotation's training days", () => {
    const split = { id: "s", name: "PPL", schedule: "rotation", days: [
      { id: "p", orderIndex: 0, blocks: [] }, { id: "l", orderIndex: 1, blocks: [] }, { id: "r", orderIndex: 2, rest: true, blocks: [] },
    ] } as unknown as WorkoutSplit;
    const r = newMesocycle({ plan: { kind: "split", splitId: "s" }, startAtMs: MON, nowMs: MON });
    const done = (n: number) => Array.from({ length: n }, (_, i) => ({ startedAtMs: MON + i * DAY, endedAtMs: MON + i * DAY + 1, source: { kind: "split", parentId: "s" } }));
    expect(blockWeekNumber(r, MON + 40 * DAY, split, done(3))).toBe(2);
    expect(blockWeekNumber(r, MON + 40 * DAY, split, done(4))).toBe(3);
  });
  it("waits after a break and picks up where it was (B8)", () => {
    const s = newMesocycle({ plan: { kind: "split", splitId: "x" }, startAtMs: MON, nowMs: MON });
    expect(shouldPauseForBreak(s, MON + 15 * DAY, MON + 24 * DAY)).toBe(false);
    expect(shouldPauseForBreak(s, MON + 15 * DAY, MON + 26 * DAY)).toBe(true);
    const paused = pauseBlock(s, MON + 16 * DAY, "break");
    expect(blockToday(paused, MON + 40 * DAY)).toMatchObject({ number: 3, status: "paused" });
    const back = resumeBlock(paused, MON + 40 * DAY);
    expect(blockToday(back, MON + 40 * DAY)).toMatchObject({ number: 3, status: "running" });
    expect(back.startedAtMs).toBe(mondayOf(MON + 40 * DAY) - 14 * DAY);
  });
});

describe("after a block", () => {
  it("runs again from Monday as round 2", () => {
    const b = newMesocycle({ plan: { kind: "none" }, startAtMs: MON, nowMs: MON });
    const again = runAgain(b, MON + 36 * DAY);
    expect(again).toMatchObject({ round: 2, startedAtMs: nextMonday(MON + 36 * DAY) });
    expect(again.id).not.toBe(b.id);
  });
  it("an easier week becomes every 5th week, ending on it (B60, B46)", () => {
    const one = easierWeek(MON);
    expect(one.startedAtMs).toBe(MON + 7 * DAY);
    const every = everyNthWeek(one, 5, MON);
    expect(blockToday(every, MON + 8 * DAY)).toMatchObject({ number: 5, type: { kind: "deload" } });
    expect(every.endsWith).toBe("repeat");
  });
  it("the current block is the running one, or one starting within a week", () => {
    const old = { ...newMesocycle({ plan: { kind: "none" }, startAtMs: MON - 60 * DAY, nowMs: MON }), endedAtMs: MON - 20 * DAY };
    const soon = newMesocycle({ plan: { kind: "none" }, nowMs: MON });
    expect(currentBlock([old, soon], MON)?.id).toBe(soon.id);
    expect(currentBlock([old], MON)).toBeNull();
  });
});

describe("repeat and the easier-week offer", () => {
  it("starts the next round straight after the last week", () => {
    const b = { ...newMesocycle({ plan: { kind: "none" }, startAtMs: MON, nowMs: MON }), endsWith: "repeat" as const };
    expect(repeatIfDue(b, MON + 20 * DAY)).toBeNull();
    const r = repeatIfDue(b, MON + 36 * DAY)!;
    expect(r.next.startedAtMs).toBe(MON + 35 * DAY);
    expect(r.next.round).toBe(2);
    expect(r.ended.endedAtMs).toBe(MON + 35 * DAY - 1);
  });
  it("offers an easier week after five weeks of 3+ workouts", () => {
    const at = MON + 35 * DAY + DAY;
    const s = Array.from({ length: 5 }, (_, w) => [0, 2, 4].map((d) => ({ startedAtMs: MON + w * 7 * DAY + d * DAY, endedAtMs: 1 }))).flat();
    expect(easierWeekDue(s, at)).toBe(true);
    expect(easierWeekDue(s.slice(1), at)).toBe(false);
  });
});

describe("the web desk's edits (B14, B61)", () => {
  const b = newMesocycle({ plan: { kind: "split", splitId: "s" }, startAtMs: MON, nowMs: MON });
  it("types a cell, fills it to the end, and the same change on every day", () => {
    const one = setBlockCell(b, 4, [{ dayId: "d1", blockId: "row" }, { dayId: "d3", blockId: "row2" }], { sets: 4, reps: 6, weight: 72.5 }, MON);
    expect(one.cells?.[cellKey(4, "d3", "row2")]).toEqual({ sets: 4, reps: 6, weight: 72.5 });
    expect(Object.keys(fillCellToEnd(one, 4, "d1", "row", MON).cells ?? {})).toContain(cellKey(5, "d1", "row"));
    expect(setBlockCell(one, 4, [{ dayId: "d1", blockId: "row" }], null, MON).cells?.[cellKey(4, "d1", "row")]).toBeUndefined();
  });
  it("copies a week, and inserts one moving the rest down", () => {
    const typed = setBlockCell(setBlockWeek(b, 2, { kind: "heavy", loadPct: 5, progression: "moves" }, MON), 2, [{ dayId: "d", blockId: "x" }], { reps: 3 }, MON);
    const copied = copyWeek(typed, 2, [3, 4], MON);
    expect(kinds(copied.weeks)).toEqual(["normal", "heavy", "heavy", "heavy", "deload"]);
    expect(copied.cells?.[cellKey(4, "d", "x")]).toEqual({ reps: 3 });
    const ins = insertWeek(typed, 2, MON);
    expect(kinds(ins.weeks)).toEqual(["normal", "normal", "heavy", "normal", "normal", "deload"]);
    expect(ins.cells?.[cellKey(3, "d", "x")]).toEqual({ reps: 3 });
  });
  it("starts a draft on its planned Monday", () => {
    const draft = { ...newMesocycle({ plan: { kind: "none" }, startAtMs: null, nowMs: MON }), plannedStartMs: MON + 35 * DAY };
    expect(currentBlock([draft], MON)).toBeNull();
    expect(startDraft(draft, MON).startedAtMs).toBe(MON + 35 * DAY);
  });
});

describe("deload when needed (B12)", () => {
  const b = newMesocycle({ plan: { kind: "split", splitId: "s" }, startAtMs: MON, deload: "when-needed", length: 8, nowMs: MON });
  const t = blockToday(b, MON + 15 * DAY);
  it("proposes one when two main lifts stop, and makes next week a deload", () => {
    const lifts = [{ exerciseName: "Squat", status: "regressing", statusDetail: "−2.5" }, { exerciseName: "Bench Press", status: "plateaued", statusDetail: "same 3 weeks" }];
    expect(deloadProposal(t, lifts, ["Squat", "Bench Press"], null, MON + 15 * DAY)?.lifts.map((l) => l.status)).toEqual(["Down", "Flat"]);
    expect(deloadProposal(t, lifts.slice(0, 1), ["Squat"], null, MON + 15 * DAY)).toBeNull();
    expect(deloadNextWeek(b, 3, MON).weeks[3]?.kind).toBe("deload");
    expect(deloadProposal({ ...t, block: { ...b, deloadSnoozedUntil: MON + 20 * DAY } }, lifts, ["Squat", "Bench Press"], null, MON + 15 * DAY)).toBeNull();
  });
  it("after six weeks without an easier week", () => {
    expect(deloadProposal(blockToday(b, MON + 43 * DAY), [], [], null, MON + 43 * DAY)?.reason).toMatch(/6 weeks/);
  });
});

describe("easier weeks as bands (B21)", () => {
  it("finds deloads and a taper by the calendar and says what they were", () => {
    const start = mondayOf(Date.UTC(2027, 0, 4));
    const a = { ...newMesocycle({ plan: { kind: "split", splitId: "s" }, template: "build-deload", length: 5, startAtMs: start, nowMs: start }) };
    const b = { ...newMesocycle({ plan: { kind: "split", splitId: "s" }, template: "build-deload", length: 5, startAtMs: start + 5 * 7 * 86_400_000, nowMs: start }) };
    const taper = { ...b, id: "t", startedAtMs: start + 10 * 7 * 86_400_000, weeks: [null, { kind: "own" as const, name: "Taper", setsTimes: 0.5, progression: "pauses" as const }] };
    const spans = easierSpans([a, b, taper]);
    expect(spans.map((s) => s.label)).toEqual(["Deload", "Deload", "Taper"]);
    expect(spans[0]!.fromMs).toBe(start + 4 * 7 * 86_400_000);
    expect(easierSpansText(spans, start + 20 * 7 * 86_400_000)).toBe("2 deloads and the taper");
    expect(easierSpansText(spans, start + 5 * 7 * 86_400_000)).toBe("1 deload");
    expect(easierSpansText(spans, start)).toBeNull();
  });
});

describe("weeksAway", () => {
  it("is one count, to the nearest week and never under one", () => {
    expect(weeksAway(10)).toBe(1);
    expect(weeksAway(25)).toBe(4);
    expect(weeksAway(28)).toBe(4);
    expect(weeksAway(31)).toBe(4);
    expect(weeksAway(0)).toBe(1);
  });
});

describe("block weeks over a clock change (Europe/Dublin)", () => {
  const prev = process.env.TZ;
  beforeAll(() => { process.env.TZ = "Europe/Dublin"; });
  afterAll(() => { process.env.TZ = prev; });

  it("a block started Monday 22 March 2027 is in week 3 on Monday 5 April, and repeats on a Monday", () => {
    const m = { ...newMesocycle({ plan: { kind: "none" }, template: "own", length: 2, nowMs: 0 }), startedAtMs: new Date(2027, 2, 22).getTime() };
    expect(blockWeekNumber(m, new Date(2027, 3, 5, 0, 30).getTime())).toBe(3);
    expect(blockToday(m, new Date(2027, 3, 1).getTime())!.weekStartMs).toBe(new Date(2027, 2, 29).getTime());
    expect(nextMonday(new Date(2027, 2, 25).getTime())).toBe(new Date(2027, 2, 29).getTime());
    expect(new Date(nextMonday(new Date(2026, 9, 21).getTime())).getHours()).toBe(0);
  });
});
