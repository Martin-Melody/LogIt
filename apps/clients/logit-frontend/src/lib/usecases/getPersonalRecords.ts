import { getWorkoutRepo } from "$lib/data/repoProvider";
import { listStartingLifts } from "$lib/features/onboarding/startingLifts";
import type { StrengthBlockData, WorkoutSession } from "@logit/core/domain/workout";
import type { StartingLift } from "@logit/core/domain/startingLift";

export type PersonalRecord = {
  exerciseName: string;
  weight: number;
  reps: number;
  achievedAtMs: number;
  /** The lift was typed in at setup, not logged. */
  beforeLogIt?: boolean;
};

/** Heaviest completed set per exercise. `before`: best lifts typed in at setup; one heavier than anything logged
 * is the record (round 30, call C), so a lighter logged set isn't one. A tie stays with what was logged. */
export function personalRecordsFrom(sessions: readonly WorkoutSession[], limit = 8, before: readonly StartingLift[] = []): PersonalRecord[] {
  const records = new Map<string, PersonalRecord>();

  for (const session of sessions) {
    for (const block of session.blocks) {
      if (block.type !== "strength") continue;
      const data = block.data as StrengthBlockData;
      for (const set of data.sets) {
        if (!set.completed || !set.weight || !set.reps) continue;
        const existing = records.get(data.exerciseName);
        if (!existing || set.weight > existing.weight) {
          records.set(data.exerciseName, {
            exerciseName: data.exerciseName,
            weight: set.weight,
            reps: set.reps,
            achievedAtMs: session.endedAtMs ?? session.startedAtMs,
          });
        }
      }
    }
  }

  const byName = new Map([...records].map(([n, r]) => [n.trim().toLowerCase(), r]));
  for (const l of before) {
    const have = byName.get(l.exerciseName.trim().toLowerCase());
    if (have && l.weightKg <= have.weight) continue;
    if (have) records.delete(have.exerciseName);
    records.set(l.exerciseName, { exerciseName: l.exerciseName, weight: l.weightKg, reps: l.reps, achievedAtMs: l.enteredAtMs, beforeLogIt: true });
  }

  return [...records.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit);
}

/** `withBeforeLogIt`: your own records count the best lifts you typed in; leave it off for anything others see. */
export async function getPersonalRecords(limit = 8, opts: { withBeforeLogIt?: boolean } = {}): Promise<PersonalRecord[]> {
  const [sessions, before] = await Promise.all([getWorkoutRepo().listAllSessions(), opts.withBeforeLogIt ? listStartingLifts().catch(() => []) : []]);
  return personalRecordsFrom(sessions, limit, before);
}
