// Every setting a coach makes on the web has to change what the client's phone starts
// (docs/user-flows.md, table E). Each test is one row of that table: the workout the phone
// builds (programWeekSession, as startSessionFromProgramDay calls it) with the setting, and
// what the client sees because of it. A new builder setting gets a row here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBlockDeclaration, setEntryValue, updatePluginBlock, type PluginBlockData } from "./blockPlugin";
import { estimatesFrom } from "./programPlan";
import { WEIGHT_FINDER_ID, FIND_YOUR_WEIGHTS_PACK, withHandoffs, type CoachProgram, type ProgramBlock, type ProgramDay, type ProgramSet, type ProgramStrength, type ProgramWeek } from "./CoachProgram";
import { programWeekSession } from "./programDaySession";
import { blockGroup, getExercises, type MobilityBlockData, type CardioBlockData, type WorkoutSession } from "./workout";
import type { WeekType } from "./weekTypes";

const set = (k: number, over: Partial<ProgramSet> = {}): ProgramSet => ({ id: `s${k}`, orderIndex: k, setType: "normal", reps: 8, weight: 60, ...over });
const sets = (n: number, over: Partial<ProgramSet> = {}) => Array.from({ length: n }, (_, k) => set(k, over));
const squat = (over: Partial<ProgramStrength> = {}): ProgramStrength => ({ type: "strength", id: "sq", orderIndex: 0, exerciseName: "Back squat", sets: sets(4), ...over });

function program(blocks: ProgramBlock[], over: Partial<CoachProgram> = {}, weeks = 4, perWeek: (n: number) => Partial<ProgramWeek> = () => ({})): CoachProgram {
  const day: ProgramDay = { id: "d1", orderIndex: 0, blocks };
  return {
    id: "p", name: "P", lengthWeeks: weeks, startMode: "manual", archived: false, createdAtMs: 0, updatedAtMs: 0,
    weeks: Array.from({ length: weeks }, (_, i) => ({ id: `w${i + 1}`, weekNumber: i + 1, days: [day], ...perWeek(i + 1) })),
    ...over,
  };
}
const run = (p: CoachProgram, week: number, opts: Parameters<typeof programWeekSession>[3] = {}) => programWeekSession(p, p.weeks[week - 1]!.days[0]!, week, opts);
const lift = (s: WorkoutSession, name = "Back squat") => getExercises(s).find((e) => e.exerciseName === name)!;
const work = (s: WorkoutSession, name?: string) => lift(s, name).sets.filter((x) => x.setType !== "warmup");
const e1rm = (kg: number) => () => kg;
const weekOf = (type: WeekType) => ({ type });

describe("coach settings reach the client's workout", () => {
  it("R1 typed sets, reps, weight and rest", () => {
    const s = run(program([squat({ sets: sets(3, { reps: 5, weight: 100, restSec: 180 }) })]), 1);
    expect(work(s).map((x) => [x.reps, x.weight, x.restDurationMs])).toEqual([[5, 100, 180000], [5, 100, 180000], [5, 100, 180000]]);
  });

  it("R2 a load as % of their max, in a program that doesn't progress", () => {
    const s = run(program([squat({ sets: sets(3, { weight: undefined, percent1RM: 75, reps: 5 }) })]), 1, { e1rm: e1rm(140) });
    expect(work(s)[0]!.weight).toBeGreaterThan(100);
  });

  it("R3 linear: the weight goes up each week", () => {
    const p = program([squat({ sets: sets(3, { reps: 5, weight: 100 }) })], { rule: { kind: "linear", stepKg: 5 } });
    expect([1, 2, 3].map((n) => work(run(p, n))[0]!.weight)).toEqual([100, 105, 110]);
  });

  it("R4 adaptive: from their estimate, lighter with more reps in reserve", () => {
    const ex = squat({ sets: sets(3, { reps: 5, weight: undefined }) });
    const two = work(run(program([ex], { rule: { kind: "adaptive", repsInReserve: 1 } }), 1, { e1rm: e1rm(150) }))[0]!.weight;
    const four = work(run(program([ex], { rule: { kind: "adaptive", repsInReserve: 4 } }), 1, { e1rm: e1rm(150) }))[0]!.weight;
    expect(two).toBeGreaterThan(four);
    expect(four).toBeGreaterThan(0);
  });

  it("R5 a deload week: half the sets, the weight where it was, then it carries on", () => {
    const p = program([squat({ sets: sets(4, { reps: 5, weight: 100 }) })], { rule: { kind: "linear", stepKg: 5 } }, 4,
      (n) => (n === 3 ? weekOf({ kind: "deload", setsTimes: 0.5, progression: "pauses" }) : {}));
    const w3 = work(run(p, 3)), w4 = work(run(p, 4));
    expect(w3).toHaveLength(2);
    expect(w3[0]!.weight).toBe(105);
    expect(w4[0]!.weight).toBe(110);
  });

  it("R6 a deload with nothing to plan from still halves the sets", () => {
    const p = program([squat({ sets: sets(4, { reps: 5, weight: undefined }) })], { rule: { kind: "adaptive" } }, 2,
      (n) => (n === 1 ? weekOf({ kind: "deload", setsTimes: 0.5, progression: "pauses" }) : {}));
    expect(work(run(p, 1))).toHaveLength(2);
  });

  it("R7 intro and heavy weeks change the load and reps", () => {
    const p = program([squat({ sets: sets(3, { reps: 8, weight: 100 }) })], {}, 2,
      (n) => (n === 1 ? weekOf({ kind: "intro", loadPct: -10, progression: "moves" }) : weekOf({ kind: "heavy", loadPct: 5, repsDelta: -2, progression: "moves" })));
    expect(work(run(p, 1))[0]).toMatchObject({ weight: 90, reps: 8 });
    expect(work(run(p, 2))[0]).toMatchObject({ weight: 105, reps: 6 });
  });

  it("R8 a test week: the last set is as many as they can", () => {
    const p = program([squat({ sets: sets(3, { reps: 5, weight: 100 }) })], {}, 1, () => weekOf({ kind: "test", lastSetAmrap: true, progression: "moves" }));
    expect(work(run(p, 1)).map((x) => x.setType)).toEqual(["normal", "normal", "amrap"]);
  });

  it("R9 a new phase starts its own progression", () => {
    const p = program([squat({ sets: sets(3, { reps: 5, weight: 100 }) })], {
      rule: { kind: "linear", stepKg: 5 },
      phases: [{ id: "a", name: "Base", weeks: { from: 1, to: 2 } }, { id: "b", name: "Build", weeks: { from: 3, to: 4 } }],
    });
    expect([1, 2, 3].map((n) => work(run(p, n))[0]!.weight)).toEqual([100, 105, 100]);
  });

  it("R10 a Find your weights week runs each lift as the Weight finder", () => {
    const root = join(__dirname, "../../../../plugins/first-party");
    const decl = parseBlockDeclaration(JSON.parse(readFileSync(join(root, "app.getlogit.weight-finder/block.json"), "utf8")), WEIGHT_FINDER_ID);
    const p = program([squat()], { phases: [{ id: "f", name: "Find your weights", weeks: { from: 1, to: 1 }, findsWeights: true, blockPluginId: WEIGHT_FINDER_ID, pack: FIND_YOUR_WEIGHTS_PACK }] });
    const pluginBlock = (id: string) => (id === WEIGHT_FINDER_ID ? decl : null);
    expect(run(p, 1, { pluginBlock }).blocks.map((b) => b.type)).toEqual([`plugin:${WEIGHT_FINDER_ID}`]);
    expect(run(p, 2, { pluginBlock }).blocks.map((b) => b.type)).toEqual(["strength"]);
  });

  it("R10b what the Weight finder found plans the next week, before the coach checks it", () => {
    const root = join(__dirname, "../../../../plugins/first-party");
    const decl = parseBlockDeclaration(JSON.parse(readFileSync(join(root, "app.getlogit.weight-finder/block.json"), "utf8")), WEIGHT_FINDER_ID);
    const p = program([squat({ sets: sets(3, { reps: 5, weight: undefined }) })], {
      rule: { kind: "adaptive" },
      phases: [{ id: "f", name: "Find your weights", weeks: { from: 1, to: 1 }, findsWeights: true, blockPluginId: WEIGHT_FINDER_ID, pack: FIND_YOUR_WEIGHTS_PACK }],
    });
    let s = run(p, 1, { pluginBlock: (id) => (id === WEIGHT_FINDER_ID ? decl : null) });
    const b = s.blocks[0]!;
    const entry = (b.data as PluginBlockData).entries[0]!.id;
    s = updatePluginBlock(s, b.id, decl, setEntryValue(entry, "kg", 120));
    s = updatePluginBlock(s, b.id, decl, setEntryValue(entry, "reps", 5));
    // Ticked as done, like pressing Done on the jump.
    s = { ...s, startedAtMs: Date.now() - 86_400_000, endedAtMs: Date.now(), blocks: s.blocks.map((x) => (x.id === b.id ? { ...x, data: { ...(x.data as PluginBlockData), entries: (x.data as PluginBlockData).entries.map((e) => (e.id === entry ? { ...e, done: true } : e)) } } : x)) };
    const est = estimatesFrom([s]);
    expect(work(run(p, 2, { e1rm: (n) => est.get(n.toLowerCase()) ?? null }))[0]!.weight).toBeGreaterThan(90);
  });

  it("R11 the coach's checked numbers after finding weights plan the next weeks", () => {
    const p = program([squat({ sets: sets(3, { reps: 5, weight: undefined }) })], {
      rule: { kind: "adaptive" },
      handoffs: [{ phaseId: "f", checkedAtMs: 1, e1rm: { "back squat": 200 } }],
    });
    const low = work(run(p, 1, { e1rm: e1rm(100) }))[0]!.weight;
    const checked = work(run(p, 1, { e1rm: withHandoffs(p, e1rm(100)) }))[0]!.weight;
    expect(checked).toBeGreaterThan(low);
  });

  it("R12 an exercise's own numbers for some weeks", () => {
    const p = program([squat({ byWeeks: [{ weeks: { from: 3, to: 4 }, sets: sets(2, { reps: 3, weight: 120 }) }] })]);
    expect(work(run(p, 1))).toHaveLength(4);
    expect(work(run(p, 3)).map((x) => [x.reps, x.weight])).toEqual([[3, 120], [3, 120]]);
  });

  it("R13 an exercise for some weeks only", () => {
    const p = program([squat(), squat({ id: "rdl", orderIndex: 1, exerciseName: "RDL", weeks: { from: 3, to: 4 } })]);
    expect(getExercises(run(p, 1)).map((e) => e.exerciseName)).toEqual(["Back squat"]);
    expect(getExercises(run(p, 3)).map((e) => e.exerciseName)).toEqual(["Back squat", "RDL"]);
  });

  it("R14 warm-ups planned in or left out", () => {
    const withWarm = (w: "on" | "off") => lift(run(program([squat({ warmups: w, sets: [set(9, { setType: "warmup", weight: 40 }), ...sets(2)] })]), 1)).sets;
    expect(withWarm("off").some((x) => x.setType === "warmup")).toBe(false);
    const on = lift(run(program([squat({ warmups: "on" })]), 1)).sets;
    expect(on.some((x) => x.setType === "warmup")).toBe(true);
  });

  it("R15 a superset with its rests", () => {
    const day: ProgramDay = {
      id: "d1", orderIndex: 0,
      blocks: [squat({ supersetGroup: "A" }), squat({ id: "row", orderIndex: 1, exerciseName: "Row", supersetGroup: "A" })],
      groups: [{ id: "A", kind: "superset", memberRestSec: 15, roundRestSec: 90 }],
    };
    const p = { ...program([]), weeks: [{ id: "w1", weekNumber: 1, days: [day] }] };
    const g = blockGroup(run(p, 1).blocks[0]!)!;
    expect(g).toMatchObject({ memberRestMs: 15000, roundRestMs: 90000 });
  });

  it("R16 a circuit that adds a round every two weeks", () => {
    const circuit: ProgramBlock = { type: "circuit", id: "c", orderIndex: 0, rounds: 3, progression: "add-round", roundRestSec: 60, members: [{ id: "m", exerciseName: "Burpee", reps: 10 }] };
    const p = program([circuit]);
    expect(lift(run(p, 1), "Burpee").sets).toHaveLength(3);
    expect(lift(run(p, 3), "Burpee").sets).toHaveLength(4);
  });

  it("R17 a mobility drill's sets, hold goal and progression", () => {
    const mob: ProgramBlock = { type: "mobility", id: "m", orderIndex: 0, drillName: "Couch stretch", sets: 2, targetSec: 45, progressionId: "x.prog", metric: "hold" };
    const b = run(program([mob]), 1).blocks[0]!.data as MobilityBlockData;
    expect(b.sets.map((x) => x.targetSec)).toEqual([45, 45]);
    expect(b.algorithmId).toBe("x.prog");
  });

  it("R18 cardio targets show as the plan", () => {
    const c: ProgramBlock = { type: "cardio", id: "c", orderIndex: 0, activityName: "Bike", targetDurationSec: 1200, effort: "Zone 2" };
    expect((run(program([c]), 1).blocks[0]!.data as CardioBlockData).planned).toBe("20 min · Zone 2");
  });

  it("R19 a block newer than the client's app is left out, not broken", () => {
    const p = program([squat(), squat({ id: "new", orderIndex: 1, exerciseName: "Future lift", minAppVersion: "9.0.0" })]);
    expect(getExercises(run(p, 1, { appVersion: "1.1.0" })).map((e) => e.exerciseName)).toEqual(["Back squat"]);
  });

  it("R20 a plugin rule's numbers win for its exercise", () => {
    const p = program([squat({ rule: { kind: "plugin", pluginId: "x.rule", name: "X" } })]);
    const cells = new Map([["sq", { source: "rule" as const, weight: 77.5, reps: "6", sets: 2 }]]);
    expect(work(run(p, 1, { cells })).map((x) => [x.reps, x.weight])).toEqual([[6, 77.5], [6, 77.5]]);
  });

  it("R21 the coach's note on an exercise, drill or activity", () => {
    const s = run(program([squat({ note: "Pause at the bottom" }), { type: "cardio", id: "c", orderIndex: 1, activityName: "Bike", note: "Easy pace" }]), 1);
    expect((s.blocks[0]!.data as { coach?: { note?: string } }).coach?.note).toBe("Pause at the bottom");
    expect((s.blocks[1]!.data as CardioBlockData).coach?.note).toBe("Easy pace");
  });

  it("R22 a set's target RPE", () => {
    const s = run(program([squat({ sets: [set(0, { rpe: 7 }), set(1, { rpe: 8 }), set(2)] })]), 1);
    expect(work(s).map((x) => x.targetRpe)).toEqual([7, 8, undefined]);
  });

  it("R23 tempo", () => {
    const s = run(program([squat({ sets: sets(2, { tempo: "3-1-1-0" }) })]), 1);
    expect((s.blocks[0]!.data as { coach?: { tempo?: string } }).coach?.tempo).toBe("3-1-1-0");
  });

  it("R24 a mobility drill done for minutes", () => {
    const mob: ProgramBlock = { type: "mobility", id: "m", orderIndex: 0, drillName: "Shoulder CARs", minutes: 5 };
    const d = run(program([mob]), 1).blocks[0]!.data as MobilityBlockData;
    expect(d.coach?.minutes).toBe(5);
    expect(d.sets.map((x) => [x.targetSec, d.metric])).toEqual([[300, "hold"]]);
  });

  // Not yet on the client's phone: the workout can't log left and right apart for weights.
  it.todo("R25 left and right logged apart for a weighted exercise");
});
