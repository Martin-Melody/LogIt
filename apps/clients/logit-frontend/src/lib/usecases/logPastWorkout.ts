import { goto } from "$app/navigation";
import { createSession, type WorkoutSession } from "@logit/core/domain/workout";
import { getWorkoutRepo } from "$lib/data/repoProvider";
import { pushSession } from "$lib/sync/syncService";
import { sessionHistory } from "$lib/features/sessions/history";
import { planningOn } from "$lib/stores/planning.store";

/** A finished workout to fill in: its day and times change in the editor. It lasted the last hour, unless
 * planning is off: then it has no length at all rather than an invented one ("Just log": views show none). */
export async function logPastWorkout(): Promise<void> {
  const end = Date.now();
  const s: WorkoutSession = { ...createSession(planningOn() ? end - 60 * 60_000 : end), endedAtMs: end };
  await getWorkoutRepo().saveSession(s);
  pushSession(s);
  await sessionHistory.refresh();
  await goto(`/sessions/${s.id}?edit=1`);
}
