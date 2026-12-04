// The week planner (training blocks phase 5; B30, B31, B44): one week at a time, on top of the block's sets.
// At the start of a block week it looks at last week: a muscle under the bottom of its aim gets a set or two
// on its main lift, one well over the top gives one back from an accessory. Only on days you already train;
// never in a week that's easier on purpose. It also spots a lift that has stopped while another lift for the
// same muscle is moving, and offers to move a set (always asks).

import type { MuscleGroup } from "./exercise";
import type { WorkoutSplit } from "./WorkoutSplit";
import { plannedSetCount } from "./WorkoutSplit";
import { splitDayName } from "./splitSchedule";
import type { WorkoutSession } from "./workout";
import { loggedExercises } from "./loggedSets";
import { DEFAULT_SET_TARGETS, type SetTarget } from "./weeklySets";
import type { MusclesOf } from "./blockReview";

const WEEK = 7 * 86_400_000;
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type WeekChange = { muscle: MuscleGroup; delta: number; why: string; at: { key: string; exercise: string; day: string }[] };
export type WeekPlanResult = { changes: WeekChange[]; byKey: Record<string, number> };

/** Hard sets per muscle in the week starting at `fromMs` (main muscles only, done sets). */
export function setsInWeek(sessions: readonly WorkoutSession[], fromMs: number, musclesOf: MusclesOf): Map<MuscleGroup, number> {
  const out = new Map<MuscleGroup, number>();
  for (const s of sessions) {
    if (s.endedAtMs == null || s.startedAtMs < fromMs || s.startedAtMs >= fromMs + WEEK) continue;
    for (const ex of loggedExercises(s)) {
      const n = ex.sets.filter((x) => x.completed && x.setType !== "warmup").length;
      for (const m of musclesOf(ex.exerciseName) ?? []) out.set(m, (out.get(m) ?? 0) + n);
    }
  }
  return out;
}

/** This week's changes from last week's sets against each muscle's aim. `maxPerMuscle` sets up or down. */
export function planWeek(
  split: WorkoutSplit,
  lastWeek: Map<MuscleGroup, number>,
  musclesOf: MusclesOf,
  opts: { aims?: (m: MuscleGroup) => SetTarget | undefined; maxPerMuscle?: number; keep?: (exerciseName: string) => boolean } = {},
): WeekPlanResult {
  const max = opts.maxPerMuscle ?? 2;
  const aim = (m: MuscleGroup) => opts.aims?.(m) ?? DEFAULT_SET_TARGETS[m];
  const spots = split.days.filter((d) => !d.rest).flatMap((d) => d.blocks.filter((b) => b.type === "strength").map((b) => ({
    key: `${d.id}|${b.id}`, exercise: (b as { exerciseName: string }).exerciseName, day: typeof d.weekday === "number" ? DAY_SHORT[d.weekday]! : splitDayName(split, d),
    sets: plannedSetCount(d, b) ?? 3, muscles: musclesOf((b as { exerciseName: string }).exerciseName) ?? [], order: b.orderIndex,
  }))).filter((s) => !opts.keep?.(s.exercise));
  const changes: WeekChange[] = [];
  const muscles = new Set(spots.flatMap((s) => s.muscles));
  for (const m of muscles) {
    const done = lastWeek.get(m) ?? 0;
    const a = aim(m);
    if (!a) continue;
    const mine = spots.filter((s) => s.muscles.includes(m));
    if (!mine.length) continue;
    if (done < a.lo) {
      const delta = Math.min(max, a.lo - done);
      // The muscle's main lifts first (most sets), one set each.
      const at = [...mine].sort((x, y) => y.sets - x.sets).slice(0, delta);
      changes.push({ muscle: m, delta: at.length, why: `${m[0]!.toUpperCase() + m.slice(1)}, ${done} of ${a.lo} last week`, at: at.map((s) => ({ key: s.key, exercise: s.exercise, day: s.day })) });
    } else if (done > a.hi + 1) {
      // Over the top: an accessory (fewest sets, latest in the day) gives one back.
      const at = [...mine].sort((x, y) => x.sets - y.sets || y.order - x.order).filter((s) => s.sets > 1).slice(0, 1);
      if (at.length) changes.push({ muscle: m, delta: -1, why: `${m[0]!.toUpperCase() + m.slice(1)}, ${done} last week, over ${a.lo}–${a.hi}`, at: at.map((s) => ({ key: s.key, exercise: s.exercise, day: s.day })) });
    }
  }
  const byKey: Record<string, number> = {};
  for (const c of changes) for (const a of c.at) byKey[a.key] = (byKey[a.key] ?? 0) + Math.sign(c.delta);
  return { changes, byKey };
}

/** A lift that has stopped while another for the same muscle moves (B44): move one set across. */
export function stalledLift(
  split: WorkoutSplit,
  stories: { exerciseName: string; status: string; statusDetail: string }[],
  musclesOf: MusclesOf,
): { stuck: { name: string; key: string; sets: number }; moving: { name: string; key: string; sets: number; detail: string }; muscle: MuscleGroup } | null {
  const status = new Map(stories.map((s) => [s.exerciseName.trim().toLowerCase(), s]));
  const spots = split.days.filter((d) => !d.rest).flatMap((d) => d.blocks.filter((b) => b.type === "strength").map((b) => ({
    key: `${d.id}|${b.id}`, name: (b as { exerciseName: string }).exerciseName, sets: plannedSetCount(d, b) ?? 3,
  })));
  for (const s of spots) {
    const st = status.get(s.name.trim().toLowerCase());
    if (!st || st.status !== "plateaued" || s.sets < 2) continue;
    for (const m of musclesOf(s.name) ?? []) {
      const other = spots.find((o) => o.name !== s.name && (musclesOf(o.name) ?? []).includes(m) && status.get(o.name.trim().toLowerCase())?.status === "progressing");
      if (other) return { stuck: s, moving: { ...other, detail: status.get(other.name.trim().toLowerCase())!.statusDetail }, muscle: m };
    }
  }
  return null;
}
