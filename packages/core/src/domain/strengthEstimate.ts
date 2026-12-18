import { estimated1RM } from "./oneRepMax";
import { effortFor } from "./effort";

// One measure of "how strong you are on this lift", shared by LogIt Adaptive (what to lift
// next) and the Progress trend (did you get stronger), so the two never disagree.

const DAY_MS = 86_400_000;
/** Sessions the estimate looks back over, and how far back at most. */
export const ESTIMATE_SESSIONS = 4;
export const ESTIMATE_WINDOW_MS = 42 * DAY_MS;
/** Epley is unreliable past this many reps, so longer sets count as this many. */
export const MAX_REPS_FOR_ESTIMATE = 15;
/** A gap this long is a break: older sessions stop counting toward a trend. */
export const BREAK_MS = 21 * DAY_MS;

/** Reps left in the tank from a logged RPE (10 = none left), at most 3: the answer the set shows, so a half point
 * (an import keeps them) counts as the easier whole answer it reads as. */
export function repsLeft(rpe: number | null | undefined): number {
  const e = effortFor(rpe);
  return e ? Math.min(3, Number.parseInt(e.left, 10)) : 0;
}

/** One set's estimated 1RM: reps left count as done, long sets count as 15 reps. */
export function setEstimateKg(weightKg: number, reps: number, left = 0): number {
  return estimated1RM(weightKg, Math.min(reps + left, MAX_REPS_FOR_ESTIMATE));
}

/**
 * Each session's value as the best of it and the sessions just before it (four at most,
 * within six weeks): the estimate Adaptive plans from, so one off day doesn't read as a drop.
 * `points` oldest first.
 */
export function rollingEstimate(points: { date: number; value: number }[]): number[] {
  return points.map((p, i) => {
    let best = p.value;
    for (let j = i - 1; j >= 0 && j > i - ESTIMATE_SESSIONS; j--) {
      if (points[j]!.date < p.date - ESTIMATE_WINDOW_MS) break;
      best = Math.max(best, points[j]!.value);
    }
    return best;
  });
}

/** Index of the first session after the latest break (0 when there was none). Oldest first. */
export function sinceLastBreak(points: { date: number }[]): number {
  for (let i = points.length - 1; i > 0; i--) {
    if (points[i]!.date - points[i - 1]!.date > BREAK_MS) return i;
  }
  return 0;
}
