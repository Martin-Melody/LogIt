// How a lifter's own block is going, or went (B25 "How it's going", B10 "Your block is done"): workouts each
// week, and each main lift's estimated max from the first two weeks to the last two. Deload and other easier
// weeks are left out of the numbers (they're easy on purpose).

import type { Mesocycle } from "./mesocycle";
import { loggedExercises } from "./loggedSets";
import { bestWorkingSet } from "./sessionHistory";
import { estimated1RM } from "./oneRepMax";
import { isEasierWeek } from "./weekTypes";
import { workoutWeek, type WorkoutSession } from "./workout";

const WEEK = 7 * 86_400_000;

export type BlockLift = { name: string; startKg: number; nowKg: number; changeKg: number };
export type BlockSoFar = {
  /** Workouts done each week so far (index 0 = week 1). */
  workouts: number[];
  lifts: BlockLift[];
  /** Records set during the block: a lift's best estimate beaten. */
  sessions: number;
};

/** The block's workouts: saved with its week (blockId), or, for older ones, done on its split in its dates. */
export function blockSessions(b: Mesocycle, sessions: readonly WorkoutSession[]): WorkoutSession[] {
  if (!b.startedAtMs) return [];
  const end = b.endedAtMs ?? b.startedAtMs + b.weeks.length * WEEK;
  return sessions.filter((s) => s.endedAtMs != null && (workoutWeek(s)?.blockId === b.id
    || (!workoutWeek(s)?.blockId && s.startedAtMs >= b.startedAtMs! && s.startedAtMs < end
      && (b.plan.kind === "none" || (b.plan.kind === "split" && s.source?.kind === "split" && s.source.parentId === b.plan.splitId)))));
}

const weekOf = (b: Mesocycle, s: WorkoutSession) => workoutWeek(s)?.blockId === b.id ? workoutWeek(s)!.number : Math.floor((s.startedAtMs - b.startedAtMs!) / WEEK) + 1;

export function blockSoFar(b: Mesocycle, all: readonly WorkoutSession[], maxLifts = 4): BlockSoFar {
  const done = blockSessions(b, all);
  const workouts = b.weeks.map((_, i) => done.filter((s) => weekOf(b, s) === i + 1).length);
  // Normal weeks only, in order; the first two against the last two.
  const normal = done.filter((s) => !isEasierWeek(workoutWeek(s)));
  const weeks = [...new Set(normal.map((s) => weekOf(b, s)))].sort((a, c) => a - c);
  const first = new Set(weeks.slice(0, 2));
  const last = new Set(weeks.slice(-2));
  const best = new Map<string, { start: number; now: number; count: number }>();
  for (const s of normal) {
    const w = weekOf(b, s);
    for (const ex of loggedExercises(s)) {
      const top = bestWorkingSet(ex.sets);
      if (!top || top.weight <= 0) continue;
      const e = estimated1RM(top.weight, top.reps);
      const cur = best.get(ex.exerciseName) ?? { start: 0, now: 0, count: 0 };
      if (first.has(w)) cur.start = Math.max(cur.start, e);
      if (last.has(w)) cur.now = Math.max(cur.now, e);
      cur.count++;
      best.set(ex.exerciseName, cur);
    }
  }
  const round = (kg: number) => Math.round(kg / 2.5) * 2.5;
  const lifts = [...best.entries()]
    .filter(([, v]) => v.start > 0 && v.now > 0 && weeks.length >= 2)
    .sort((a, c) => c[1].count - a[1].count)
    .slice(0, maxLifts)
    .map(([name, v]) => ({ name, startKg: round(v.start), nowKg: round(v.now), changeKg: round(v.now) - round(v.start) }));
  return { workouts, lifts, sessions: done.length };
}

/** Hard (working) sets a week across the block's normal weeks. */
export function hardSetsPerWeek(b: Mesocycle, all: readonly WorkoutSession[]): number {
  const normal = blockSessions(b, all).filter((s) => !isEasierWeek(workoutWeek(s)));
  const weeks = new Set(normal.map((s) => weekOf(b, s))).size;
  if (!weeks) return 0;
  const sets = normal.reduce((n, s) => n + loggedExercises(s).reduce((m, e) => m + e.sets.filter((x) => x.completed && x.setType !== "warmup").length, 0), 0);
  return Math.round(sets / weeks);
}

/** The headline of a block for a list (B15): its most-trained lift's change. */
export function blockHeadline(so: BlockSoFar): { name: string; changeKg: number } | null {
  const top = so.lifts[0];
  return top ? { name: top.name, changeKg: top.changeKg } : null;
}
