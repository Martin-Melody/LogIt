import { describe, expect, it } from "vitest";
import { adaptiveProgression, isCompound, setToSetDrop } from "./adaptiveProgression";
import { strengthEstimate } from "../../domain/strengthEstimate";
import type { ExerciseHistoryEntry, PrecedingExercise, ProgressionInput } from "../../domain/progression";
import type { SetEntry } from "../../domain/workout";
import { startingLiftEntry } from "../../domain/startingLift";

const DAY = 86_400_000;
const NOW = Date.now();
let id = 0;

function sets(...pairs: [number, number][]): SetEntry[] {
  return pairs.map(([weight, reps], i) => ({ id: `s${++id}`, setType: "normal", weight, reps, orderIndex: i }));
}

function entry(daysAgo: number, pairs: [number, number][], extra: Partial<ExerciseHistoryEntry> = {}): ExerciseHistoryEntry {
  return { sessionId: `sess${++id}`, performedAtMs: NOW - daysAgo * DAY, sets: sets(...pairs), ...extra };
}

const BENCH = { name: "Bench press", primaryMuscles: ["chest"], secondaryMuscles: ["triceps", "shoulders"] } as ProgressionInput["exercise"];
const CURL = { name: "Curl", primaryMuscles: ["biceps"], secondaryMuscles: ["forearms"] } as ProgressionInput["exercise"];

function input(overrides: Partial<ProgressionInput>): ProgressionInput {
  return { exercise: BENCH, history: [], state: null, userPreferences: null, ...overrides };
}

describe("LogIt Adaptive", () => {
  it("doesn't plan later sets lighter than they were done last time (a beginner's 3 × 8 × 20, no reps-left answers)", async () => {
    // As the split day asks: Full Body A, squat 3 × 8, lateral raise 2 × 10.
    const squat = await adaptiveProgression.suggest(input({ history: [entry(1, [[20, 8], [20, 8], [20, 8]])], plannedTargets: { sets: 3, reps: 8 } }));
    expect(squat.sets.map((s) => s.weight)).toEqual([20, 20, 20]);
    expect(squat.change?.text).toBe("Same weight");
    // Not 10 × 4 then 10 × 1.5.
    const raise = await adaptiveProgression.suggest(input({ exercise: CURL, history: [entry(1, [[4, 10], [4, 10]])], plannedTargets: { sets: 2, reps: 10 } }));
    expect(raise.sets.map((s) => s.weight)).toEqual([4, 4]);
  });

  it("moves on for someone who ticks the plan and never says how hard (round 10, T2)", async () => {
    // Ticked untouched three times: before, 20 × 8 for good while they got stronger.
    const ticked = (daysAgo: number, w: number, reps: number) => {
      const e = entry(daysAgo, [[w, reps], [w, reps], [w, reps]]);
      e.sets.forEach((x) => (x.target = { reps, weight: w }));
      return e;
    };
    const out = await adaptiveProgression.suggest(input({ history: [ticked(2, 20, 8)], plannedTargets: { sets: 3, reps: 8 } }));
    expect(out.sets[0]!.weight * (1 + out.sets[0]!.reps / 30)).toBeGreaterThan(20 * (1 + 8 / 30));
    expect(out.reasoning?.summary?.join(" ")).toMatch(/20 × 8 as planned \(counted as 1 more in the tank\)/);
    // A miss last time is planned from what was done, not from an older session's extra rep.
    const missed = entry(2, [[22.5, 6], [22.5, 5], [22.5, 5]]);
    missed.sets.forEach((x) => (x.target = { reps: 8, weight: 22.5 }));
    const after = await adaptiveProgression.suggest(input({ history: [missed, ticked(4, 22.5, 6)], plannedTargets: { sets: 3, reps: 6 } }));
    expect(after.sets[0]).toMatchObject({ weight: 22.5, reps: 6 });
  });

  it("plans day one from a typed-in best lift about 10% lighter (decision D4, bug hunt 14.3)", async () => {
    const lift = startingLiftEntry({ exerciseName: "Bench press", weightKg: 100, reps: 5, enteredAtMs: NOW - DAY });
    const out = await adaptiveProgression.suggest(input({ history: [lift], plannedTargets: { sets: 3, reps: 5 } }));
    // 100 × 5 at full effort was 100, 97.5, 95.
    expect(out.sets[0]!.weight).toBe(90);
    expect(out.sets.every((s) => s.weight <= 90)).toBe(true);
    expect(out.reasoning?.summary?.join(" ")).toMatch(/about 10% lighter/);
    // A logged session takes over at full strength.
    const logged = await adaptiveProgression.suggest(input({ history: [entry(1, [[100, 5], [100, 5], [100, 5]])], plannedTargets: { sets: 3, reps: 5 } }));
    expect(logged.sets[0]!.weight).toBeGreaterThanOrEqual(100);
  });

  it("the Why sheet shows the strength estimate, not the 10% lighter plan (squat 180 × 3 typed at setup)", async () => {
    const lift = startingLiftEntry({ exerciseName: "Squat", weightKg: 180, reps: 3, enteredAtMs: NOW - DAY });
    const out = await adaptiveProgression.suggest(input({ history: [lift], plannedTargets: { sets: 3, reps: 5 } }));
    // 180 × 3 is 198 by Epley; the plan is 10% under that, but the number called the estimate is not.
    expect(out.reasoning?.summary?.[0]).toMatch(/Your strength estimate is 197\.5 kg, from 180 × 3/);
  });

  it("doesn't ask again for sets that just fell short (Martin's incline curls, 2026-12-08)", async () => {
    const done = (daysAgo: number, pairs: [number, number][], targets: [number, number][]) => {
      const e = entry(daysAgo, pairs);
      e.sets.forEach((x, i) => (x.target = { weight: targets[i]![0], reps: targets[i]![1] }));
      return e;
    };
    const history = [
      done(5, [[20, 9], [17.5, 9], [17.5, 5], [15, 5]], [[20, 9], [17.5, 8], [17.5, 8], [15, 8]]),
      done(7, [[20, 8], [20, 6], [20, 4], [15, 8]], [[20, 5], [20, 7], [20, 5], [15, 8]]),
      done(12, [[22.5, 4], [20, 6], [17.5, 8], [15, 7]], [[22.5, 5], [20, 5], [17.5, 8], [15, 7]]),
      done(14, [[20, 9], [17.5, 9], [17.5, 7], [15, 6]], [[20, 5], [17.5, 8], [17.5, 6], [15, 5]]),
    ];
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history, plannedTargets: { sets: 4 } }));
    // Was 20 × 10, 20 × 8, 17.5 × 8, 17.5 × 8: set 2 rounded 7.5 reps up, and sets 3 and 4 ignored the 5s.
    // Later sets from how much strength each keeps (91%, 85%, 71% here), one rep past what set 2 did at 17.5
    // (2026-12-10); set 3 still capped by last time's 5.
    expect(out.sets.map((x) => [x.weight, x.reps])).toEqual([[20, 10], [17.5, 10], [15, 8], [12.5, 12]]);
    const why = out.reasoning?.summary?.join(" ");
    expect(why).toMatch(/Set 3 fell short last time/);
    expect(why).not.toMatch(/well under what you can do/);
  });

  it("says so after three sessions short of the plan, and not before (decision D4, bug hunt 10.2)", async () => {
    const short = (daysAgo: number) => {
      const e = entry(daysAgo, [[100, 4], [100, 4], [100, 4]]);
      e.sets.forEach((x) => (x.target = { reps: 5, weight: 100 }));
      return e;
    };
    const two = await adaptiveProgression.suggest(input({ history: [short(2), short(5)], plannedTargets: { sets: 3, reps: 5 } }));
    expect(two.notes).toBeUndefined();
    const three = await adaptiveProgression.suggest(input({ history: [short(2), short(5), short(9)], plannedTargets: { sets: 3, reps: 5 } }));
    expect(three.notes).toMatch(/Short of the plan 3 sessions running/);
  });

  it("counts reps said to be left as done: 4 of 5 with 1 left made the plan (Martin, 2026-12-15)", async () => {
    const oneLeft = (daysAgo: number, rpe: number) => {
      const e = entry(daysAgo, [[100, 4], [100, 4], [100, 4]]);
      e.sets.forEach((x) => Object.assign(x, { target: { reps: 5, weight: 100 }, rpe }));
      return e;
    };
    const made = await adaptiveProgression.suggest(input({ history: [oneLeft(2, 9), oneLeft(5, 9), oneLeft(9, 9)], plannedTargets: { sets: 3, reps: 5 } }));
    expect(made.notes).toBeUndefined();
    // Not when the coach's @9 meant to leave that rep.
    const coach = [oneLeft(2, 9), oneLeft(5, 9), oneLeft(9, 9)];
    coach.forEach((e) => e.sets.forEach((x) => (x.targetRpe = 9)));
    expect((await adaptiveProgression.suggest(input({ history: coach, plannedTargets: { sets: 3, reps: 5 } }))).notes).toMatch(/Short of the plan 3 sessions running/);
    // Nor at full effort.
    const failed = await adaptiveProgression.suggest(input({ history: [oneLeft(2, 10), oneLeft(5, 10), oneLeft(9, 10)], plannedTargets: { sets: 3, reps: 5 } }));
    expect(failed.notes).toMatch(/Short of the plan 3 sessions running/);
  });

  it("doesn't cap a set that was short of reps but said it had them left", async () => {
    const last = (rpe?: number) => {
      const e = entry(2, [[20, 10], [20, 8]]);
      e.sets.forEach((x) => Object.assign(x, { target: { reps: 10, weight: 20 } }, x.reps === 8 && rpe ? { rpe } : {}));
      return e;
    };
    const why = async (rpe?: number) => (await adaptiveProgression.suggest(input({ exercise: CURL, history: [last(rpe), entry(5, [[20, 9], [20, 9]])], plannedTargets: { sets: 2 } }))).reasoning?.summary?.join(" ");
    expect(await why()).toMatch(/Set 2 fell short last time/);
    expect(await why(8)).not.toMatch(/fell short last time/);
  });

  it("doesn't call it a stall when only later sets missed (Martin's curls, 2026-12-10)", async () => {
    // The first set made its aim every time; sets 3 and 4 missed plans that asked too much of a tired set.
    const later = (daysAgo: number) => {
      const e = entry(daysAgo, [[100, 5], [100, 4], [100, 2]]);
      e.sets.forEach((x) => (x.target = { reps: 5, weight: 100 }));
      return e;
    };
    const out = await adaptiveProgression.suggest(input({ history: [later(2), later(5), later(9), later(12)], plannedTargets: { sets: 3, reps: 5 } }));
    expect(out.notes).toBeUndefined();
  });

  it("lighter later sets stay on the machine's step even from a weight off it (J5, 7 kg stack)", async () => {
    // 32 kg last time (another gym's stack), this machine goes up in 7s.
    const history = [1, 3, 5, 8].map((d) => entry(d, [[32, 10], [32, 7], [32, 5]]));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history, plannedTargets: { sets: 3 }, incrementOverride: 7 }));
    for (const s of out.sets.slice(1)) if (s.weight !== out.sets[0]!.weight) expect(s.weight % 7).toBe(0);
    expect(out.sets.some((s) => s.weight !== out.sets[0]!.weight)).toBe(true);
  });

  it("a set planned lighter from a weight off the step grid lands on the grid (round 30, Dev's 5.5 kg curl)", async () => {
    // 8 kg dumbbells, reps falling 10, 7, 4: the drop is learned before the shares are.
    const history = [1, 3].map((d) => entry(d, [[8, 10], [8, 7], [8, 4]]));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history, plannedTargets: { sets: 3 }, incrementOverride: 2.5 }));
    for (const s of out.sets) if (s.weight !== out.sets[0]!.weight) expect(s.weight % 2.5).toBe(0);
  });

  it("a set capped after falling short lands on the grid too (round 30, Dev: 8 × 8, 8 × 6 planned 5.5 kg)", async () => {
    const done = entry(6, [[8, 8], [8, 6]]);
    done.sets = done.sets.map((x, i) => ({ ...x, rpe: i ? 10 : 8, target: { weight: 8, reps: 8 } }));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history: [done], plannedTargets: { sets: 2 }, incrementOverride: 2.5 }));
    for (const s of out.sets) expect(s.weight % 2.5).toBe(s.weight === out.sets[0]!.weight ? s.weight % 2.5 : 0);
    expect(out.sets[1]!.weight).not.toBe(5.5);
  });

  it("a later set at the same weight never asks more reps than a capped set before it (round 30, Dev: 45 × 7, 5, 7)", async () => {
    const done = entry(2, [[45, 6], [45, 4], [42.5, 5]]);
    done.sets = done.sets.map((x) => ({ ...x, target: { weight: 45, reps: 6 } }));
    const out = await adaptiveProgression.suggest(input({ history: [done, entry(4, [[40, 5], [45, 5], [45, 4]])], plannedTargets: { sets: 3 } }));
    for (let i = 1; i < out.sets.length; i++) {
      if (out.sets[i]!.weight === out.sets[i - 1]!.weight) expect(out.sets[i]!.reps as number).toBeLessThanOrEqual(out.sets[i - 1]!.reps as number);
    }
  });

  it("a small dumbbell isn't halved for a set that fell short: same weight, fewer reps (round 30, 5 kg raise → 2.5)", async () => {
    const done = entry(6, [[5, 8], [5, 6]]);
    done.sets = done.sets.map((x, i) => ({ ...x, rpe: i ? 10 : 8, target: { weight: 5, reps: 8 } }));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history: [done], plannedTargets: { sets: 2 }, incrementOverride: 2.5 }));
    expect(out.sets.every((s) => s.weight >= 4)).toBe(true);
  });

  it("plans later sets from the strength each usually keeps, not a set number of reps (Martin's curls, 2026-12-10)", async () => {
    // His sessions before 10 Dec: set 3 at 17.5 kg never made more than 8, at 15 kg it made 9.
    const history = [
      entry(2, [[20, 9], [20, 5], [15, 9], [15, 8]]),
      entry(4, [[20, 9], [17.5, 9], [17.5, 5], [15, 5]]),
      entry(9, [[20, 8], [20, 6], [20, 4], [15, 8]]),
      entry(11, [[22.5, 4], [20, 6], [17.5, 8], [15, 7]]),
      entry(16, [[20, 9], [17.5, 9], [17.5, 7], [15, 6]]),
    ];
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history, plannedTargets: { sets: 4 } }));
    // Was 20 × 9, 17.5 × 8, 17.5 × 8, 15 × 8: "reps drop 2.5 a set" made set 3 at 17.5 look like 8.
    expect(out.sets.map((x) => [x.weight, x.reps])).toEqual([[20, 9], [17.5, 10], [15, 10], [15, 8]]);
    expect(out.sets.every((x) => x.share! > 0 && x.share! <= 1)).toBe(true);
    expect(out.reasoning?.summary?.join(" ")).toMatch(/keep about 9\d%, 8\d% and 7\d% of your first set's strength/);
  });

  it("adds reps before weight to bodyweight work (decision D4, bug hunt 4.17)", async () => {
    const pushUp = { name: "Push-Up", primaryMuscles: ["chest", "triceps"], secondaryMuscles: ["shoulders"], exerciseType: "bodyweight" } as ProgressionInput["exercise"];
    const out = await adaptiveProgression.suggest(input({ exercise: pushUp, history: [entry(2, [[0, 10], [0, 8], [0, 8]])] }));
    expect(out.sets.every((s) => s.weight === 0)).toBe(true);
    // Weighted dips keep their own range: added weight is already the way forward there.
    const dips = { ...pushUp, name: "Dip" };
    const weighted = await adaptiveProgression.suggest(input({ exercise: dips, history: [entry(2, [[10, 8], [10, 8], [10, 8]])] }));
    expect(weighted.sets[0]!.weight).toBeGreaterThan(10);
  });

  it("plans every set from the strength estimate, not from last session's light sets", async () => {
    // Martin's example: 7 × 95, 9 × 68, 6 × 60.
    const out = await adaptiveProgression.suggest(input({ history: [entry(3, [[95, 7], [68, 9], [60, 6]])] }));
    // The same reps on every set until this lifter's own drop is known (agent round 23).
    expect(out.sets.map((s) => [s.weight, s.reps])).toEqual([[95, 7], [95, 7], [95, 7]]);
    expect(out.change?.text).toBe("Same weight");
    expect(out.reasoning?.summary?.join(" ")).toMatch(/68 kg and 60 kg sets were well under/);
  });

  it("a low rep range with no known drop: one weight, one rep count, not 155 × 4, 155 × 3, 150 × 3 (round 27, J4)", async () => {
    const out = await adaptiveProgression.suggest(input({ history: [entry(3, [[84, 5]])], plannedTargets: { sets: 3, reps: 3, repsMax: 6 } as ProgressionInput["plannedTargets"] }));
    expect(new Set(out.sets.map((s) => s.weight)).size).toBe(1);
    expect(new Set(out.sets.map((s) => s.reps)).size).toBe(1);
  });

  it("at the same weight, one rep past the best set there: 20 × 5, 5, 3 isn't followed by 20 × 7 (round 27, J1)", async () => {
    const e = entry(1, [[20, 5], [20, 5], [20, 3]]);
    e.sets.forEach((x, i) => (x.rpe = [7, 7, 10][i]));
    const out = await adaptiveProgression.suggest(input({ history: [e], plannedTargets: { sets: 3, reps: 5, repsMax: 8 } as ProgressionInput["plannedTargets"] }));
    expect(out.sets.map((x) => [x.weight, x.reps])).toEqual([[20, 6], [20, 6], [20, 6]]);
  });

  it("goes up when you beat the planned reps", async () => {
    const out = await adaptiveProgression.suggest(input({ history: [entry(2, [[95, 9], [95, 8], [95, 7]]), entry(6, [[95, 7], [95, 6], [95, 5]])] }));
    expect(out.sets[0]!.weight).toBe(100); // e1RM 123.5 → 7 reps at ≈ 100
    expect(out.change).toMatchObject({ kind: "increase", text: "+5 kg" });
  });

  it("counts the reps you said were left, so doing the plan with reps to spare moves it on", async () => {
    const easy = entry(2, [[12.5, 7], [12.5, 6], [12.5, 5]]);
    easy.sets.forEach((x) => (x.rpe = 8)); // "2 left" on every set
    const est = strengthEstimate([easy], NOW);
    expect(est?.kg).toBeCloseTo(12.5 * (1 + 9 / 30), 5);
    expect(est?.from).toMatchObject({ reps: 7, left: 2 });
    const out = await adaptiveProgression.suggest(input({ history: [easy], userPreferences: { increment: 2.5 } }));
    const before = await adaptiveProgression.suggest(input({ history: [entry(2, [[12.5, 7], [12.5, 6], [12.5, 5]])], userPreferences: { increment: 2.5 } }));
    expect(out.sets[0]!.weight * (1 + out.sets[0]!.reps / 30)).toBeGreaterThan(before.sets[0]!.weight * (1 + before.sets[0]!.reps / 30));
    expect(out.reasoning?.summary?.join(" ")).toMatch(/12\.5 × 7 with 2 left/);
    const failed = entry(2, [[12.5, 7]]);
    failed.sets[0]!.rpe = 10; // nothing left: no credit
    expect(strengthEstimate([failed], NOW)?.kg).toBeCloseTo(12.5 * (1 + 7 / 30), 5);
  });

  it("with light dumbbells (12.5 → 15 is a 20% jump) the reps keep climbing until the next weight fits", async () => {
    const top = (pairs: [number, number][]) => { const e = entry(2, pairs); e.sets.forEach((x) => (x.rpe = 8)); return e; };
    const stuck = await adaptiveProgression.suggest(input({ history: [top([[12.5, 8], [12.5, 7], [12.5, 6]])] }));
    expect(stuck.sets[0]).toMatchObject({ weight: 12.5 });
    expect(stuck.sets[0]!.reps).toBeGreaterThan(8); // a couple over the 5–8 range, not stuck at 8
    const next = await adaptiveProgression.suggest(input({ history: [top([[12.5, 10], [12.5, 9], [12.5, 8]])] }));
    expect(next.sets[0]!.weight).toBe(15);
    expect(next.sets[0]!.reps).toBeGreaterThanOrEqual(5); // never a weight it can't do the range's fewest with
  });

  it("with a 25% jump (10 → 12.5 kg) the reps keep going past the range until it fits", async () => {
    const top = (pairs: [number, number][]) => { const e = entry(2, pairs); e.sets.forEach((x) => (x.rpe = 8)); return e; };
    const out = await adaptiveProgression.suggest(input({ history: [top([[10, 10], [10, 9], [10, 8]])] }));
    expect(out.sets[0]).toMatchObject({ weight: 10 });
    expect(out.sets[0]!.reps).toBeGreaterThan(10);
    expect(out.sets[0]!.reps).toBeLessThanOrEqual(11); // the 5–8 range plus 3 at most, not 20
    // Done 11 there: the next dumbbell, at the range's fewest.
    const done = await adaptiveProgression.suggest(input({ history: [top([[10, 11], [10, 11], [10, 11]])] }));
    expect(done.sets[0]).toMatchObject({ weight: 12.5, reps: 5 });
  });

  it("after a step up, a set that would fall under the range is lighter by what the estimate allows, not a step per rep", async () => {
    const top = (pairs: [number, number][]) => { const e = entry(2, pairs); e.sets.forEach((x) => (x.rpe = 8)); return e; };
    const out = await adaptiveProgression.suggest(input({ history: [top([[12.5, 10], [12.5, 9], [12.5, 8]])] }));
    expect(out.sets[0]!.weight).toBe(15);
    expect(Math.min(...out.sets.map((x) => x.weight))).toBeGreaterThanOrEqual(12.5); // was 15, 12.5, 10
  });

  it("keeps a dumbbell off the step grid (4 kg) instead of dropping to 2.5 kg", async () => {
    const e = entry(2, [[4, 10], [4, 9]]); e.sets.forEach((x) => (x.rpe = 8));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history: [e] }));
    expect(out.sets[0]!.weight).toBe(4);
    expect(out.sets[0]!.reps).toBeGreaterThanOrEqual(10);
     const later = entry(2, [[4, 15], [4, 14]]); later.sets.forEach((x) => (x.rpe = 8));
    expect((await adaptiveProgression.suggest(input({ exercise: CURL, history: [later] }))).sets[0]!.weight).toBe(5); // not 6.5
  });

  it("a lift whose reps got past what the estimate counts goes up a step, instead of 12.5 × 15 for good", async () => {
    const e = entry(2, [[12.5, 15], [12.5, 14], [12.5, 13]]); e.sets.forEach((x) => (x.rpe = 8));
    const out = await adaptiveProgression.suggest(input({ exercise: CURL, history: [e] }));
    expect(out.sets[0]).toMatchObject({ weight: 15, reps: 8 });
  });

  it("doesn't let one off day drag the estimate down", () => {
    const est = strengthEstimate([entry(1, [[80, 5]]), entry(4, [[95, 7]]), entry(8, [[92.5, 7]])], NOW);
    expect(est?.from).toMatchObject({ weight: 95, reps: 7 });
  });

  it("takes the estimate 5% lower after three weeks off", () => {
    const est = strengthEstimate([entry(30, [[95, 7]])], NOW);
    expect(est?.layoff).toBe(true);
    expect(est?.kg).toBeCloseTo(95 * (1 + 7 / 30) * 0.95, 5);
  });

  it("uses the isolation range for single-muscle lifts and leaves reps in the tank when asked", async () => {
    expect(isCompound(BENCH)).toBe(true);
    expect(isCompound(CURL)).toBe(false);
    const out = await adaptiveProgression.suggest(
      input({ exercise: CURL, history: [entry(3, [[15, 12], [15, 11], [15, 10]])], userPreferences: { repsInReserve: 2 } }),
    );
    expect(out.sets[0]!.reps).toBe(10); // 8–12, 3 sets, dropping 1 a set
    expect(out.reasoning?.summary?.join(" ")).toMatch(/8–12 reps with 2 reps left in the tank/);
  });

  it("follows the split day's reps and sets", async () => {
    const out = await adaptiveProgression.suggest(
      input({ history: [entry(3, [[100, 5], [100, 5]])], plannedTargets: { reps: 5, sets: 4 } }),
    );
    expect(out.sets).toHaveLength(4);
    expect(out.sets.every((s) => s.reps === 5)).toBe(true);
  });

  it("learns how many reps you lose set to set", () => {
    const history = [entry(2, [[100, 8], [100, 6], [100, 4]]), entry(5, [[100, 8], [100, 6], [100, 4]])];
    expect(setToSetDrop(history)).toEqual({ drop: 2, samples: 4, learned: true });
    expect(setToSetDrop(history.slice(0, 1)).learned).toBe(false);
  });

  it("drops a set's weight rather than planning it under the range", async () => {
    const history = [entry(2, [[100, 8], [100, 6], [100, 4]]), entry(5, [[100, 8], [100, 6], [100, 4]])];
    const out = await adaptiveProgression.suggest(input({ history, plannedTargets: { sets: 4 } }));
    const reps = out.sets.map((s) => s.reps as number);
    expect(Math.min(...reps)).toBeGreaterThanOrEqual(5);
    expect(out.sets[3]!.weight).toBeLessThan(out.sets[0]!.weight);
  });

  it("only trims for earlier exercises once it knows your fatigue pattern", async () => {
    const press: PrecedingExercise = { name: "Incline press", primaryMuscles: ["chest", "shoulders"], secondaryMuscles: ["triceps"], completedSets: 3, effortFactor: 1 };
    const fresh = (d: number) => entry(d, [[95, 7], [95, 6], [95, 5]], { sessionPosition: 0 });
    const later = (d: number) => entry(d, [[95, 6], [95, 5], [95, 4]], { sessionPosition: 2 });

    const unknown = await adaptiveProgression.suggest(input({ history: [fresh(2)], sessionContext: { precedingExercises: [press] } }));
    expect(unknown.reasoning?.computed.fatigueDiscountPct).toBe(0);

    const known = await adaptiveProgression.suggest(
      input({ history: [fresh(2), later(5), fresh(9), later(12), fresh(16), later(19)], sessionContext: { precedingExercises: [press] } }),
    );
    expect(known.reasoning?.computed.fatigueDiscountPct).toBeGreaterThan(0);
    expect(known.sets[0]!.weight).toBeLessThan(95);
  });

  it("asks for a starting weight the first time", async () => {
    const out = await adaptiveProgression.suggest(input({ history: [] }));
    expect(out.change).toMatchObject({ kind: "first", detail: "Pick a weight you can do 5–8 reps with." });
  });

  it("a first time with a planned weight says to start there (the empty bar), not to pick one", async () => {
    const out = await adaptiveProgression.suggest(input({ history: [], plannedTargets: { sets: 3, weight: 20 } }));
    expect(out.sets[0]!.weight).toBe(20);
    expect(out.change?.detail).toBe("Start at 20 kg; next time is planned from how the reps go.");
  });

  it("hands bodyweight exercises to Linear Progression", async () => {
    const out = await adaptiveProgression.suggest(
      input({ exercise: { name: "Pull-up", primaryMuscles: ["back"], exerciseType: "bodyweight" }, history: [entry(3, [[0, 8], [0, 7]])] }),
    );
    expect(out.reasoning?.summary?.[0]).toMatch(/simple way/);
    expect((out.nextState as { linear?: unknown }).linear).toBeDefined();
  });
});

describe("LogIt Adaptive — weight on top of bodyweight is planned from the whole load", () => {
  const DIPS = { name: "Dips", primaryMuscles: ["chest", "triceps"], secondaryMuscles: ["shoulders"], exerciseType: "bodyweight" } as ProgressionInput["exercise"];
  // Martin's dips, 4–14 Dec 2026, newest first. The simple way planned BW+25 × 5, BW+10 × 5, BW+5 × 6, 7, 7; he did 9.
  const history = (bodyweightKg?: number) => [
    entry(4, [[22.5, 8], [7.5, 8], [5, 5], [5, 6], [5, 6]], { bodyweightKg }),
    entry(7, [[22.5, 7], [7.5, 7], [5, 6], [0, 5]], { bodyweightKg }),
    entry(11, [[20, 8], [5, 9], [5, 5], [-5, 7]], { bodyweightKg }),
    entry(14, [[17.5, 8], [5, 7], [5, 4], [-10, 8]], { bodyweightKg }),
  ];

  it("aims the first set at what the estimate carries, and no later set asks more reps than the first", async () => {
    const out = await adaptiveProgression.suggest(input({ exercise: DIPS, history: history(89.4) }));
    expect(out.bodyweightLoad).toBe(true);
    expect(out.bodyKg).toBe(90);
    expect(out.sets[0]).toMatchObject({ weight: 22.5, reps: 8 });
    const reps = out.sets.map((s) => s.reps as number), weights = out.sets.map((s) => s.weight);
    for (let i = 1; i < reps.length; i++) {
      expect(reps[i]).toBeLessThanOrEqual(reps[0]!);
      expect(weights[i]).toBeLessThanOrEqual(weights[i - 1]!);
    }
    // Said as the lifter reads it, never "112.5 kg".
    expect(out.reasoning?.summary?.join(" ")).toContain("from BW+22.5 × 8");
    expect(out.reasoning?.summary?.join(" ")).not.toContain("112.5");
  });

  it("a set far past its aim moves the next plan up", async () => {
    const after = [entry(0, [[25, 9], [10, 5], [5, 5], [5, 5], [0, 6]], { bodyweightKg: 90 }), ...history(89.4)];
    const out = await adaptiveProgression.suggest(input({ exercise: DIPS, history: after }));
    expect(out.sets[0]!.weight).toBeGreaterThan(25);
  });

  it("stays the simple way without a bodyweight, or with nothing ever added", async () => {
    const unknown = await adaptiveProgression.suggest(input({ exercise: DIPS, history: history() }));
    expect(unknown.reasoning?.summary?.[0]).toMatch(/simple way/);
    const pullUps = await adaptiveProgression.suggest(input({ exercise: DIPS, history: [entry(3, [[0, 8], [0, 7]], { bodyweightKg: 90 })] }));
    expect(pullUps.reasoning?.summary?.[0]).toMatch(/simple way/);
  });
});

describe("LogIt Adaptive — the lifter's own settings", () => {
  it("uses the exercise's own rep range, but a split day's reps still win", async () => {
    const history = [entry(3, [[100, 5], [100, 4], [100, 3]])];
    const own = await adaptiveProgression.suggest(input({ history, repRange: [3, 5] }));
    expect(own.sets.map((s) => s.reps)).toEqual([5, 5, 5]);
    // Once their own drop is known (enough same-weight sets), the sets follow it.
    const learned = await adaptiveProgression.suggest(input({ history: [entry(3, [[100, 5], [100, 4], [100, 3]]), entry(6, [[100, 5], [100, 4], [100, 3]])], repRange: [3, 5] }));
    expect(learned.sets.map((s) => s.reps)).toEqual([5, 4, 3]);
    const split = await adaptiveProgression.suggest(input({ history, repRange: [3, 5], plannedTargets: { reps: 8 } }));
    expect(split.sets.every((s) => s.reps === 8)).toBe(true);
  });

  it("pushes the first set when behind on a goal and asked to", async () => {
    const history = [entry(3, [[95, 7], [95, 6], [95, 5]])];
    const goal = { weightKg: 120, reps: 1, pace: "behind" as const, currentKg: 117, neededPerWeekKg: 1, ratePerWeekKg: 0.2 };
    const show = await adaptiveProgression.suggest(input({ history, goal: { ...goal, behindPace: "show" } }));
    const push = await adaptiveProgression.suggest(input({ history, goal: { ...goal, behindPace: "push" } }));
    expect(show.sets[0]!.weight).toBe(95);
    expect(push.sets[0]!.weight).toBe(97.5);
    expect(push.sets[1]!.weight).toBe(95);
    expect(push.reasoning?.summary?.join(" ")).toMatch(/behind on your goal/);
  });
});
