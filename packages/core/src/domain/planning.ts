// "Plan my weights": LogIt suggests what to lift (on) or only records what you did (off, "Just log my
// workouts"). One value, the progression config that Settings › Progression always kept: no config is no
// suggestions, so "Disable suggestions" and this switch are the same thing.
import type { UserProgressionConfig } from "./progression";

export function planningOn(config: UserProgressionConfig | null): boolean {
  return config !== null;
}

/** Home's top card: the plan's own, or "Ready when you are" with no plan and nothing suggested. */
export function homeTop(o: { planning: boolean; hasPlan: boolean }): "plan" | "ready" {
  return !o.planning && !o.hasPlan ? "ready" : "plan";
}

/** After this many logged workouts with planning off, Home asks once whether to turn it on. */
export const PLANNING_OFFER_AFTER = 10;

export function shouldOfferPlanning(o: { planning: boolean; loggedWorkouts: number; dismissed: boolean }): boolean {
  return !o.planning && !o.dismissed && o.loggedWorkouts >= PLANNING_OFFER_AFTER;
}

/** "2 workouts · 5 exercises" for the month `now` is in: finished workouts, and the different exercises in them. */
export function monthCount(
  sessions: ReadonlyArray<{ startedAtMs: number; endedAtMs?: number | null; blocks: ReadonlyArray<{ type: string; data: unknown }> }>,
  now: Date,
): { workouts: number; exercises: number } {
  const mine = sessions.filter((s) => {
    const d = new Date(s.startedAtMs);
    return s.endedAtMs != null && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const names = new Set<string>();
  for (const s of mine) for (const b of s.blocks) if (b.type === "strength") names.add(String((b.data as { exerciseName: string }).exerciseName).toLowerCase());
  return { workouts: mine.length, exercises: names.size };
}
