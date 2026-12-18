// How a lifter's own block is going, or went (B25 "How it's going", B10 "Your block is done"): workouts each
// week, and each main lift's estimated max from the first two weeks to the last two. Deload and other easier
// weeks are left out of the numbers (they're easy on purpose).

import type { Mesocycle } from "./mesocycle";
import { loggedExercises } from "./loggedSets";
import { estimated1RM } from "./oneRepMax";
import { isEasierWeek } from "./weekTypes";
import { workoutWeek, type WorkoutSession } from "./workout";
import { bestWorkingSet, historyPRs, type AssistedOf, type HistoryPR } from "./sessionHistory";
import type { StartingLift } from "./startingLift";
import type { MuscleGroup } from "./exercise";
import type { WorkoutSplit } from "./WorkoutSplit";
import { plannedSetCount } from "./WorkoutSplit";

const WEEK = 7 * 86_400_000;

export type BlockLift = { name: string; startKg: number; nowKg: number; changeKg: number };
export type BlockSoFar = {
  /** Workouts done each week so far (index 0 = week 1). */
  workouts: number[];
  lifts: BlockLift[];
  /** Records set during the block: a lift's best estimate beaten. */
  sessions: number;
};

/** The block's workouts: saved with its week (blockId), or, for older ones, done on its split (or program) in its dates. */
export function blockSessions(b: Mesocycle, sessions: readonly WorkoutSession[]): WorkoutSession[] {
  if (!b.startedAtMs) return [];
  const end = b.endedAtMs ?? b.startedAtMs + b.weeks.length * WEEK;
  return sessions.filter((s) => s.endedAtMs != null && (workoutWeek(s)?.blockId === b.id
    || (!workoutWeek(s)?.blockId && s.startedAtMs >= b.startedAtMs! && s.startedAtMs < end
      && (b.plan.kind === "none" || (b.plan.kind === "split" && s.source?.kind === "split" && s.source.parentId === b.plan.splitId)
        // A season on a program (F2): that program's workouts (30.102 counted none).
        || (b.plan.kind === "program" && s.source?.kind === "program" && s.source.parentId === b.plan.programId)))));
}

const weekOf = (b: Mesocycle, s: WorkoutSession) => workoutWeek(s)?.blockId === b.id ? workoutWeek(s)!.number : Math.floor((s.startedAtMs - b.startedAtMs!) / WEEK) + 1;

export function blockSoFar(b: Mesocycle, all: readonly WorkoutSession[], maxLifts = 4): BlockSoFar {
  const done = blockSessions(b, all);
  const workouts = b.weeks.map((_, i) => done.filter((s) => weekOf(b, s) === i + 1).length);
  // Normal weeks only. Each lift's first two weeks against its last two (four weeks or more), else its first
  // week against its latest, else (still in its first week) its first workout against its latest, so a lift
  // shows movement as soon as it's done twice rather than when a week ends.
  const normal = done.filter((s) => !isEasierWeek(workoutWeek(s))).sort((a, c) => a.startedAtMs - c.startedAtMs);
  const hits = new Map<string, { week: number; e: number }[]>();
  for (const s of normal) {
    const week = weekOf(b, s);
    for (const ex of loggedExercises(s)) {
      const top = bestWorkingSet(ex.sets);
      if (!top || top.weight <= 0) continue;
      hits.set(ex.exerciseName, [...(hits.get(ex.exerciseName) ?? []), { week, e: estimated1RM(top.weight, top.reps) }]);
    }
  }
  const round = (kg: number) => Math.round(kg / 2.5) * 2.5;
  const lifts = [...hits.entries()].flatMap(([name, h]) => {
    const weeks = [...new Set(h.map((x) => x.week))].sort((a, c) => a - c);
    let start: number, now: number;
    if (weeks.length >= 2) {
      const n = weeks.length >= 4 ? 2 : 1;
      const first = new Set(weeks.slice(0, n)), last = new Set(weeks.slice(-n));
      start = Math.max(...h.filter((x) => first.has(x.week)).map((x) => x.e));
      now = Math.max(...h.filter((x) => last.has(x.week)).map((x) => x.e));
    } else if (h.length >= 2) [start, now] = [h[0]!.e, h[h.length - 1]!.e];
    else return [];
    return [{ name, count: h.length, startKg: round(start), nowKg: round(now), changeKg: round(now) - round(start) }];
  })
    .sort((a, c) => c.count - a.count)
    .slice(0, maxLifts)
    .map(({ count: _c, ...l }) => l);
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

// ── The review at a block's end (B10), what worked (B42) and next block's sets (B43) ─────────────────


export type MusclesOf = (exerciseName: string) => MuscleGroup[] | undefined;

/** Records set during the block: heaviest yet, or most reps at the heaviest weight yet. */
export function blockRecords(b: Mesocycle, all: readonly WorkoutSession[], before: readonly StartingLift[] = [], assistedOf?: AssistedOf): HistoryPR[] {
  const ids = new Set(blockSessions(b, all).map((s) => s.id));
  const prs = historyPRs(all, before, assistedOf);
  return [...prs.entries()].filter(([id]) => ids.has(id)).flatMap(([, p]) => p).filter((p) => p.kind === "weight");
}

/** Hard sets a week for each muscle (main muscles only) across the block's normal weeks, and each muscle's
 * main lift (the exercise for it with the most sets) with how much its estimate moved. */
export function blockMuscles(b: Mesocycle, all: readonly WorkoutSession[], musclesOf: MusclesOf): Map<MuscleGroup, { sets: number; lift: string | null; changeKg: number | null }> {
  const normal = blockSessions(b, all).filter((s) => !isEasierWeek(workoutWeek(s)));
  const weeks = Math.max(1, new Set(normal.map((s) => weekOf(b, s))).size);
  const sets = new Map<MuscleGroup, number>();
  const byLift = new Map<MuscleGroup, Map<string, number>>();
  for (const s of normal) for (const ex of loggedExercises(s)) {
    const n = ex.sets.filter((x) => x.completed && x.setType !== "warmup").length;
    for (const m of musclesOf(ex.exerciseName) ?? []) {
      sets.set(m, (sets.get(m) ?? 0) + n);
      const l = byLift.get(m) ?? new Map<string, number>();
      l.set(ex.exerciseName, (l.get(ex.exerciseName) ?? 0) + n);
      byLift.set(m, l);
    }
  }
  const lifts = new Map(blockSoFar(b, all, 50).lifts.map((l) => [l.name, l.changeKg]));
  const out = new Map<MuscleGroup, { sets: number; lift: string | null; changeKg: number | null }>();
  for (const [m, n] of sets) {
    const main = [...(byLift.get(m) ?? new Map()).entries()].sort((a, c) => c[1] - a[1]).find(([name]) => lifts.has(name))?.[0] ?? null;
    out.set(m, { sets: Math.round(n / weeks), lift: main, changeKg: main ? lifts.get(main) ?? null : null });
  }
  return out;
}

export type Verdict = "more-helped" | "more-didnt" | "fewer-than-worked" | "no-pattern" | "same";
export type WorkedRow = { muscle: MuscleGroup; lift: string | null; prev: { sets: number; changeKg: number | null } | null; now: { sets: number; changeKg: number | null }; verdict: Verdict; text: string };

const cap = (m: string) => m[0]!.toUpperCase() + m.slice(1);

/** This block against the one before, per muscle (B42): did more sets go with more progress? */
export function whatWorked(now: Mesocycle, prev: Mesocycle | null, all: readonly WorkoutSession[], musclesOf: MusclesOf, history: Mesocycle[] = []): WorkedRow[] {
  const a = blockMuscles(now, all, musclesOf);
  const p = prev ? blockMuscles(prev, all, musclesOf) : new Map();
  // Every earlier block: did this muscle's lift move, and at how many sets?
  const earlier = history.filter((h) => h.id !== now.id && h.startedAtMs).map((h) => blockMuscles(h, all, musclesOf));
  const rows: WorkedRow[] = [];
  for (const [m, cur] of a) {
    if (cur.sets <= 0) continue;
    const before = p.get(m) ?? null;
    let verdict: Verdict = "no-pattern", text = "No clear pattern yet.";
    const worked = earlier.map((e) => e.get(m)).filter((x): x is NonNullable<typeof x> => !!x && (x.changeKg ?? 0) > 0);
    if (before && cur.changeKg != null && before.changeKg != null) {
      const d = cur.sets - before.sets;
      if (d >= 2 && cur.changeKg > before.changeKg) { verdict = "more-helped"; text = `${cap(m)}: ${d} more sets, ${before.changeKg > 0 ? `${Math.round((cur.changeKg / before.changeKg) * 10) / 10}× the gain` : "and it moved"}.`; }
      else if (d >= 2 && cur.changeKg <= before.changeKg) { verdict = "more-didnt"; text = `${cap(m)}: ${d} more sets, ${cur.changeKg <= 0 ? `${cur.lift ?? "its lift"} stopped moving` : "no more gain"}.`; }
      else if (Math.abs(d) < 2 && cur.changeKg <= 0 && worked.some((w) => w.sets > cur.sets)) { verdict = "fewer-than-worked"; text = `${cap(m)}: ${cur.sets} sets, no change. In your blocks with ${Math.max(...worked.map((w) => w.sets))}, ${cur.lift ?? "it"} went up.`; }
      else if (Math.abs(d) < 2) { verdict = "same"; text = `${cap(m)}: about the same sets as before.`; }
    }
    rows.push({ muscle: m, lift: cur.lift, prev: before ? { sets: before.sets, changeKg: before.changeKg } : null, now: { sets: cur.sets, changeKg: cur.changeKg }, verdict, text });
  }
  return rows.sort((x, y) => y.now.sets - x.now.sets);
}

export type NextSetsRow = { muscle: MuscleGroup; from: number; to: number; why: string };

/** Next block's sets per muscle from what worked (the Responsive planner, B43): at most `maxChange` a muscle,
 * inside the lifter's limits. With no block to compare, the weekly aims stand in (lo/hi of each muscle). */
export function nextBlockSets(rows: WorkedRow[], opts: { maxChange?: number; aims?: (m: MuscleGroup) => { lo: number; hi: number } | undefined; keep?: (m: MuscleGroup) => boolean } = {}): NextSetsRow[] {
  const max = opts.maxChange ?? 2;
  return rows.map((r) => {
    const from = r.now.sets;
    let to = from, why = "No clear pattern yet; keeps " + from;
    if (opts.keep?.(r.muscle)) return { muscle: r.muscle, from, to, why: "Your main lifts keep their sets" };
    if (r.verdict === "more-helped") { to = from + Math.min(max, 1); why = `More helped; ${to} is a step past the most you've done`; }
    else if (r.verdict === "more-didnt" && r.prev) { to = Math.max(r.prev.sets, from - max); why = `More didn't help; back to ${to}`; }
    else if (r.verdict === "fewer-than-worked") { to = from + max; why = `Not moving at ${from}; more worked before`; }
    else if (!r.prev) {
      const aim = opts.aims?.(r.muscle);
      if (aim && from < aim.lo) { to = Math.min(aim.lo, from + max); why = `Under your aim of ${aim.lo}–${aim.hi}`; }
      else if (aim && from > aim.hi) { to = Math.max(aim.hi, from - max); why = `Over your aim of ${aim.lo}–${aim.hi}`; }
    }
    return { muscle: r.muscle, from, to, why };
  });
}

/** Where next block's sets go (B43): each muscle's change on its main lift's days, a set at a time, as
 * `${dayId}|${plannedBlockId}` → change. */
export function placeSetChanges(split: WorkoutSplit, changes: { muscle: MuscleGroup; delta: number }[], musclesOf: MusclesOf): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { muscle, delta } of changes) {
    if (!delta) continue;
    const spots = split.days.filter((d) => !d.rest).flatMap((d) => d.blocks.filter((b) => b.type === "strength" && (musclesOf(b.exerciseName) ?? []).includes(muscle))
      .map((b) => ({ key: `${d.id}|${b.id}`, sets: plannedSetCount(d, b) ?? 3 })));
    if (!spots.length) continue;
    spots.sort((a, c) => c.sets - a.sets);
    for (let i = 0; i < Math.abs(delta); i++) {
      const s = spots[i % spots.length]!;
      out[s.key] = (out[s.key] ?? 0) + Math.sign(delta);
    }
  }
  return out;
}
