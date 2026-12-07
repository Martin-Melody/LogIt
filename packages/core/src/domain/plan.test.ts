import { describe, expect, it } from "vitest";
import type { WorkoutSplit } from "./WorkoutSplit";
import type { Mesocycle } from "./mesocycle";
import type { CoachProgram, ProgramStrength } from "./CoachProgram";
import { dayForWeek, getProgramProgress, roundStep, weekAt } from "./CoachProgram";
import { setLength, templateOf } from "./programBuilder";
import { WEEK_TYPES } from "./weekTypes";
import { asOwnPlan, blockCellsFromPlan, inOrderNext, planSchedule, roundEstimates, splitToPlan } from "./plan";
import { setCellSets, typeCell } from "./planTable";
import { programWeekToSplit } from "./programToSplit";
import { programToday, weekLine } from "./programToday";
import { planExercise } from "./programPlan";

const T0 = Date.parse("2026-12-07T08:00:00");
const DAY = 86_400_000;

const rotation: WorkoutSplit = {
  id: "split-ab", name: "A / B", archived: false, createdAtMs: 1, updatedAtMs: 2,
  days: [
    { id: "d-a", orderIndex: 0, name: "A", blocks: [
      { type: "strength", id: "b-squat", orderIndex: 0, exerciseName: "Squat", exerciseId: "core_squat", targets: { sets: 5, reps: 5, weight: 60, emptyBar: true } },
      { type: "strength", id: "b-bench", orderIndex: 1, exerciseName: "Bench Press", targets: { sets: 4, reps: 8 }, groupId: "g1" },
      { type: "strength", id: "b-row", orderIndex: 2, exerciseName: "Barbell Row", targets: { sets: 4, reps: 8 }, groupId: "g1" },
      { type: "mobility", id: "b-plank", orderIndex: 3, drillName: "Plank", metric: "hold", perSide: false, targets: { sets: 2, holdSec: 45 } },
    ], groups: [{ id: "g1", rounds: 4, roundRestMs: 90_000, memberRestMs: 15_000, label: "Push pull" }] },
    { id: "d-rest", orderIndex: 1, rest: true, blocks: [] },
    { id: "d-b", orderIndex: 2, name: "B", blocks: [
      { type: "strength", id: "b-dead", orderIndex: 0, exerciseName: "Deadlift", targets: { sets: 1, reps: 5 } },
      { type: "cardio", id: "b-bike", orderIndex: 1, activityName: "Bike" },
    ] },
  ],
};

const strength = (p: CoachProgram, week: number, id: string) =>
  p.weeks.find((w) => w.weekNumber === week)!.days.flatMap((d) => d.blocks).find((b) => b.id === id) as ProgramStrength;

describe("a split as a plan", () => {
  it("keeps ids, rest days, groups and targets, runs in order and repeats", () => {
    const p = splitToPlan(rotation);
    expect(p.id).toBe("split-ab");
    expect(planSchedule(p)).toBe("in-order");
    expect(p.repeats).toBe(true);
    expect(p.weeks).toHaveLength(1);
    const [a, rest, b] = p.weeks[0]!.days;
    expect([a!.id, rest!.id, b!.id]).toEqual(["d-a", "d-rest", "d-b"]);
    expect(rest!.rest).toBe(true);
    const squat = strength(p, 1, "b-squat");
    expect(squat.sets).toHaveLength(5);
    expect(squat.sets[0]).toMatchObject({ setType: "normal", reps: 5, weight: 60 });
    expect(squat.emptyBar).toBe(true);
    // A group's rounds are its members' sets.
    expect(strength(p, 1, "b-bench").sets).toHaveLength(4);
    expect(strength(p, 1, "b-bench").supersetGroup).toBe("g1");
    expect(a!.groups).toEqual([{ id: "g1", name: "Push pull", roundRestSec: 90, memberRestSec: 15 }]);
    expect(a!.blocks.find((x) => x.id === "b-plank")).toMatchObject({ type: "mobility", sets: 2, targetSec: 45, metric: "hold" });
  });

  it("goes back to the same split", () => {
    const back = programWeekToSplit(splitToPlan(rotation));
    const shape = (s: WorkoutSplit) => s.days.filter((d) => !d.rest).map((d) => d.blocks.map((b) => (b.type === "strength" ? `${b.exerciseName} ${b.targets?.sets}x${b.targets?.reps}${b.targets?.weight ? `@${b.targets.weight}` : ""}${b.groupId ? " grouped" : ""}` : b.type)));
    expect(shape(back)).toEqual(shape(rotation));
    expect(back.days.map((d) => d.rest ?? false)).toEqual([false, true, false]);
    expect(back.schedule).toBeUndefined();
    expect(back.days[0]!.groups?.[0]).toMatchObject({ rounds: 4, label: "Push pull", roundRestMs: 90_000, memberRestMs: 15_000 });
    expect(back.days[0]!.blocks[0]).toMatchObject({ targets: { emptyBar: true } });
  });

  it("a weekday split stays on its weekdays", () => {
    const weekdays: WorkoutSplit = { ...rotation, schedule: "weekdays", days: rotation.days.filter((d) => !d.rest).map((d, i) => ({ ...d, weekday: i === 0 ? 1 : 4 })) };
    const p = splitToPlan(weekdays);
    expect(planSchedule(p)).toBe("weekdays");
    expect(p.weeks[0]!.days.map((d) => d.weekday)).toEqual([1, 4]);
  });
});

describe("a block as a plan", () => {
  const block: Mesocycle = {
    id: "meso-1", plan: { kind: "split", splitId: "split-ab" }, planner: { id: "build-deload" },
    weeks: [null, null, WEEK_TYPES.heavy ?? null, WEEK_TYPES.deload],
    startedAtMs: T0, endsWith: "ask", createdAtMs: 5, updatedAtMs: 9,
    cells: { "3|d-a|b-squat": { sets: 3, reps: 3, weight: 80 } },
  };

  it("its weeks, their types and the numbers typed into them", () => {
    const p = splitToPlan(rotation, block);
    expect(p.id).toBe("meso-1");
    expect(p.name).toBe("A / B block");
    expect(p.weeks).toHaveLength(4);
    expect(p.weeks[3]!.type?.kind).toBe("deload");
    expect(p.repeats).toBeUndefined();
    expect(p).toMatchObject({ startMode: "fixed-date", startDateMs: T0 });
    // Week 3's typed squat: its own sets, pinned; the other weeks follow week 1.
    expect(strength(p, 3, "b-squat").sets.map((s) => [s.reps, s.weight, s.pinned])).toEqual([[3, 80, true], [3, 80, true], [3, 80, true]]);
    expect(strength(p, 2, "b-squat").sets).toHaveLength(5);
    expect(strength(p, 2, "b-squat").sets.some((s) => s.pinned)).toBe(false);
    // Same day and exercise ids in every week, as the builder needs.
    expect(new Set(p.weeks.map((w) => w.days.map((d) => d.id).join()))).toEqual(new Set(["d-a,d-rest,d-b"]));
  });
});

describe("in order", () => {
  const gzclp: CoachProgram = { ...splitToPlan({ ...rotation, days: ["A1", "A2", "B1", "B2"].map((n, i) => ({ id: n, orderIndex: i, name: n, blocks: [{ type: "strength" as const, id: `x${n}`, orderIndex: 0, exerciseName: "Squat", targets: { sets: 5, reps: 3 } }] })) }), id: "gzclp" };
  const did = (dayId: string, daysAgo: number, week?: number) => ({ startedAtMs: T0 - daysAgo * DAY, source: { kind: "program", parentId: "gzclp", dayId, ...(week ? { week: { number: week } } : {}) } });

  it("the next day after the last one done, whatever the calendar says", () => {
    expect(inOrderNext(gzclp, [])?.day.id).toBe("A1");
    // A missed week doesn't skip B1.
    expect(inOrderNext(gzclp, [did("A1", 20), did("A2", 18)])?.day.id).toBe("B1");
  });

  it("starts again after the last day when it repeats, and finishes when it doesn't", () => {
    const all = [did("A1", 9), did("A2", 7), did("B1", 5), did("B2", 3)];
    expect(inOrderNext(gzclp, all)).toMatchObject({ round: 2, done: 0 });
    expect(inOrderNext(gzclp, all)?.day.id).toBe("A1");
    expect(inOrderNext({ ...gzclp, repeats: false }, all)).toBeNull();
  });

  it("a plan with weeks goes through every week's days in turn", () => {
    const twoWeeks: CoachProgram = { ...gzclp, repeats: false, lengthWeeks: 2, weeks: [gzclp.weeks[0]!, { ...gzclp.weeks[0]!, id: "w2", weekNumber: 2 }] };
    expect(inOrderNext(twoWeeks, [did("A1", 9), did("A2", 7), did("B1", 5), did("B2", 3)])).toMatchObject({ weekNumber: 2, done: 4, total: 8 });
    expect(inOrderNext(twoWeeks, [did("A1", 9, 2)])).toMatchObject({ weekNumber: 2, day: { id: "A2" } });
  });

  it("a coach's program in order is on Home as the next day, not this calendar week's first", () => {
    const program: CoachProgram = { ...gzclp, startMode: "manual", clientStartedAtMs: T0 - 30 * DAY };
    const today = programToday(program, [did("A1", 20), did("A2", 18)], T0);
    expect(today?.next?.day.id).toBe("B1");
    expect(today?.daysThisWeek).toBe(4);
    expect(today?.doneThisWeek).toBe(0);
  });
});

describe("work from a share of their max", () => {
  it("% loads and the 5/3/1 wave use it", () => {
    const p = splitToPlan(rotation);
    const squat = strength(p, 1, "b-squat");
    const pct: CoachProgram = { ...p, weeks: p.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === "b-squat" ? { ...squat, sets: squat.sets.map((s) => ({ ...s, weight: undefined, percent1RM: 80 })) } : b)) })) })) };
    const e1rm = () => 100;
    expect(planExercise(pct, "b-squat", { e1rm })[0]?.weight).toBe(80);
    expect(planExercise({ ...pct, workFromPct: 90 }, "b-squat", { e1rm })[0]?.weight).toBe(72.5);
    const wave: CoachProgram = { ...pct, rule: { kind: "wave" } };
    expect(planExercise(wave, "b-squat", { e1rm })[0]?.weight).toBe(77.5);
    expect(planExercise({ ...wave, workFromPct: 100 }, "b-squat", { e1rm })[0]?.weight).toBe(85);
  });
});

describe("a program made your own", () => {
  it("one week repeats; days without weekdays run in order", () => {
    const p = { ...splitToPlan(rotation), schedule: undefined, repeats: undefined };
    expect(asOwnPlan(p)).toMatchObject({ schedule: "in-order", repeats: true });
    const weekdays = { ...p, weeks: p.weeks.map((w) => ({ ...w, days: w.days.map((d, i) => ({ ...d, weekday: i })) })) };
    expect(asOwnPlan(weekdays).schedule).toBe("weekdays");
  });
});

describe("a block on a split, edited as a plan", () => {
  const block: Mesocycle = { id: "m", plan: { kind: "split", splitId: "split-ab" }, planner: { id: "own" }, weeks: [null, null, null], endsWith: "ask", createdAtMs: 1, updatedAtMs: 1 };
  it("goes back as the block's cells: what differs from the split, one sets × reps × weight a week", () => {
    const p = splitToPlan(rotation, block);
    const r = typeCell(p, "b-squat", 3, "3x3 @80");
    if (!r.ok) throw new Error(r.error);
    const back = blockCellsFromPlan(r.program, rotation);
    expect(back).toEqual({ ok: true, cells: { "3|d-a|b-squat": { sets: 3, reps: 3, weight: 80 } } });
  });
  it("says what a block can't keep, and keeps nothing", () => {
    const r = typeCell(splitToPlan(rotation, block), "b-squat", 2, "5@65%, 5+@85%");
    if (!r.ok) throw new Error(r.error);
    const back = blockCellsFromPlan(r.program, rotation);
    expect(back.ok).toBe(false);
    expect(!back.ok && back.error).toMatch(/Squat, week 2/);
  });
});

describe("weeks that repeat (round 2, canvas row RW)", () => {
  const three: CoachProgram = { ...setLength(splitToPlan(rotation), 3), schedule: "weekdays", repeats: true, afterLast: { times: 4, each: "step" }, startMode: "fixed-date", startDateMs: 0 };
  const WEEK = 7 * 86_400_000;
  it("week 5 of a 3-week plan is week 2, round 2; past round 4 it's done", () => {
    expect(weekAt(three, 5)).toEqual({ week: 2, round: 2 });
    expect(weekAt(three, 12)).toEqual({ week: 3, round: 4 });
    expect(weekAt(three, 13)).toBeNull();
    expect(getProgramProgress(three, 4 * WEEK + 1)).toEqual({ status: "running", weekNumber: 2, round: 2 });
    expect(getProgramProgress(three, 12 * WEEK + 1)).toEqual({ status: "finished" });
    expect(weekAt({ ...three, afterLast: {} }, 300)).not.toBeNull();
  });
  it("the step: lower body 5 kg, upper 2.5 kg, on the max they work from as it was at the start", () => {
    expect(roundStep(three, "Squat")).toBe(5);
    expect(roundStep(three, "Bench Press")).toBe(2.5);
    const est = roundEstimates({ ...three, workFromPct: 0.9 }, 3, () => 130, () => 100);
    expect(est("Squat")).toBeCloseTo(100 + 10 / 0.9);
    expect(roundEstimates({ ...three, afterLast: { each: "same" } }, 3, () => 130, () => 100)("Squat")).toBe(130);
  });
  it("numbers typed for one round's week win over the week it repeats", () => {
    const r = typeCell(three, "b-squat", 2, "3x3");
    if (!r.ok) throw new Error(r.error);
    const only5 = setCellSets(r.program, "b-squat", 5, [{ id: "x", orderIndex: 0, setType: "normal", reps: 1 }]);
    const day = templateOf(only5).days.find((d) => d.blocks.some((b) => b.id === "b-squat"))!;
    const sq = (abs: number) => (dayForWeek(day, 2, abs).blocks.find((b) => b.id === "b-squat") as { sets: { reps?: number }[] }).sets.map((s) => s.reps);
    expect(sq(2)).toEqual([3, 3, 3]);
    expect(sq(8)).toEqual([3, 3, 3]);
    expect(sq(5)).toEqual([1]);
  });
});

describe("Home in a later round", () => {
  it("says the round and what went up", () => {
    expect(weekLine({ weekNumber: 2, totalWeeks: 3, round: 2, rounds: 4 })).toBe("round 2 of 4 · week 2 of 3");
    expect(weekLine({ weekNumber: 2, totalWeeks: 6, round: 1, rounds: 1 })).toBe("week 2 of 6");
    expect(weekLine({ weekNumber: 1, totalWeeks: 3, round: 5, rounds: null })).toBe("round 5 · week 1 of 3");
  });
});
