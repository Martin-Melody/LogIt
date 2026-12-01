// An imported lifter's own rep ranges (bug hunt 21.39): someone who has done 3×10 pulldowns for six weeks
// shouldn't be planned 3×6 because LogIt's defaults say compounds are 5–8. Each lift's most common working
// reps over its last six weeks of the history, as a range from there to two more (double progression: reach
// the top, then the weight goes up).
import { getExercises, type WorkoutSession } from "../domain/workout";

const SIX_WEEKS_MS = 42 * 86_400_000;

export function repRangesFromHistory(sessions: WorkoutSession[]): { name: string; id?: string; repRange: [number, number] }[] {
  const done = sessions.filter((s) => s.endedAtMs != null);
  if (!done.length) return [];
  const newest = Math.max(...done.map((s) => s.startedAtMs));
  const counts = new Map<string, { name: string; id?: string; reps: Map<number, number> }>();
  for (const s of done) {
    if (s.startedAtMs < newest - SIX_WEEKS_MS) continue;
    for (const ex of getExercises(s)) {
      const key = ex.exerciseId ?? ex.exerciseName.toLowerCase();
      const entry = counts.get(key) ?? { name: ex.exerciseName, ...(ex.exerciseId ? { id: ex.exerciseId } : {}), reps: new Map() };
      for (const set of ex.sets) {
        if (set.setType === "warmup" || set.completed === false || !(set.reps > 0) || !(set.weight > 0)) continue;
        entry.reps.set(set.reps, (entry.reps.get(set.reps) ?? 0) + 1);
      }
      counts.set(key, entry);
    }
  }
  return [...counts.values()]
    .filter((e) => e.reps.size)
    .map((e) => {
      const usual = [...e.reps].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
      return { name: e.name, ...(e.id ? { id: e.id } : {}), repRange: [usual, usual + 2] as [number, number] };
    });
}
