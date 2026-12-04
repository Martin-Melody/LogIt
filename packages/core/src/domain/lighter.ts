/**
 * Lighter on purpose (mock-up "How hard was that?", boards 3 and 8, 3 Dec): a workout at 90%, or
 * a lift in a lighter block. Planned sets not done yet move to that share of their plan, rounded
 * down to 2.5 kg (5 lb); 100% puts them back. The sets remember the plan (`lighter.fromKg`) and
 * stay out of estimates and progressions (getExerciseHistory), so a light day never lowers the
 * next plan. Sets done, changed by hand, or with no weight (bodyweight) keep what they have.
 */
import type { SetEntry, StrengthBlockData, WorkoutSession } from "./workout";
import { fromDisplayWeight, toDisplayWeight, type WeightUnit } from "./units";

export type LighterPick = { pct: number; tagId?: string };

/** `kg` at `pct`%, rounded down to 2.5 kg or 5 lb. */
export function lighterKg(kg: number, pct: number, unit: WeightUnit): number {
  const step = unit === "lbs" ? 5 : 2.5;
  return fromDisplayWeight(Math.floor(toDisplayWeight((kg * pct) / 100, unit) / step + 1e-9) * step, unit);
}

/** A planned set nobody has done or changed yet. */
function untouched(s: SetEntry): boolean {
  return !!s.target && !s.completed && s.reps === 0 && s.weight === s.target.weight;
}

/** Each strength block's unlogged sets at the share `pick` gives it (null: as planned; undefined: leave it). */
export function lightenSession(
  session: WorkoutSession,
  pick: (data: StrengthBlockData) => LighterPick | null | undefined,
  unit: WeightUnit,
): WorkoutSession {
  let changed = false;
  const blocks = session.blocks.map((b) => {
    if (b.type !== "strength") return b;
    const data = b.data as StrengthBlockData;
    const want = pick(data);
    if (want === undefined) return b;
    const sets = data.sets.map((s) => {
      if (!untouched(s)) return s;
      const base = s.lighter?.fromKg ?? s.target!.weight;
      if (base <= 0) return s;
      const next: SetEntry = { ...s };
      if (!want || want.pct >= 100) {
        if (!s.lighter) return s;
        delete next.lighter;
        next.weight = base;
      } else {
        if (s.lighter?.pct === want.pct && s.lighter.tagId === want.tagId) return s;
        next.weight = lighterKg(base, want.pct, unit);
        next.lighter = { pct: want.pct, fromKg: base, ...(want.tagId ? { tagId: want.tagId } : {}) };
      }
      next.target = { ...s.target!, weight: next.weight };
      changed = true;
      return next;
    });
    return sets === data.sets ? b : { ...b, data: { ...data, sets } };
  });
  return changed ? { ...session, blocks } : session;
}

/** A coach's program day as it starts, its lifts in a lighter block at their share. Its sets come filled in with
 * the plan's numbers (no target), so lightenSession's "untouched" never matched them: the 70% showed on Home
 * but the workout planned the full weight (round 29). Only for a workout that hasn't started. */
export function lightenProgramDay(
  session: WorkoutSession,
  pick: (data: StrengthBlockData) => LighterPick | null | undefined,
  unit: WeightUnit,
): WorkoutSession {
  let changed = false;
  const blocks = session.blocks.map((b) => {
    if (b.type !== "strength") return b;
    const data = b.data as StrengthBlockData;
    const want = pick(data);
    if (!want || want.pct >= 100) return b;
    const sets = data.sets.map((s) => {
      if (s.completed || s.setType === "warmup" || !(s.weight > 0) || s.lighter) return s;
      changed = true;
      return { ...s, weight: lighterKg(s.weight, want.pct, unit), lighter: { pct: want.pct, fromKg: s.weight, ...(want.tagId ? { tagId: want.tagId } : {}) } };
    });
    return { ...b, data: { ...data, sets } };
  });
  return changed ? { ...session, blocks } : session;
}

/** Today's effort as the workout has it: the share its lighter sets (not a block's) were planned at. */
export function todaysEffort(session: WorkoutSession): number {
  for (const b of session.blocks) {
    if (b.type !== "strength") continue;
    const hit = (b.data as StrengthBlockData).sets.find((s) => s.lighter && !s.lighter.tagId);
    if (hit) return hit.lighter!.pct;
  }
  return 100;
}

/** How a done exercise was lighter: its first done set's share and plan, or null. */
export function blockLighter(data: StrengthBlockData): NonNullable<SetEntry["lighter"]> | null {
  return data.sets.find((s) => s.completed && s.lighter)?.lighter ?? null;
}

/** A done workout's Today's effort, and the exercise it started from ("Done at 90% from Lat Pulldown on"). */
export function sessionEffort(session: WorkoutSession): { pct: number; fromBlockId: string; fromStart: boolean } | null {
  const strength = [...session.blocks].filter((b) => b.type === "strength").sort((a, b) => a.orderIndex - b.orderIndex);
  const i = strength.findIndex((b) => (b.data as StrengthBlockData).sets.some((s) => s.completed && s.lighter && !s.lighter.tagId));
  if (i < 0) return null;
  const set = (strength[i]!.data as StrengthBlockData).sets.find((s) => s.completed && s.lighter && !s.lighter.tagId)!;
  return { pct: set.lighter!.pct, fromBlockId: strength[i]!.id, fromStart: i === 0 };
}
