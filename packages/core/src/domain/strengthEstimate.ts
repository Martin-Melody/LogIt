import { estimated1RM } from "./oneRepMax";
import { effortFor } from "./effort";
import type { ExerciseHistoryEntry } from "./progression";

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

/** One set's strength as every screen reads it: its reps left count as done, and a set with no answer counts as
 * none left (the planner's rule; a typed best has no effort). */
export const setStrengthKg = (s: { weight: number; reps: number; rpe?: number | null }): number => setEstimateKg(s.weight, s.reps, repsLeft(s.rpe));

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

/** After this long without training it, the estimate is taken 5% lower. */
const LAYOFF_MS = BREAK_MS;
const LAYOFF_FACTOR = 0.95;

export function workingSetsOf(entry: ExerciseHistoryEntry) {
  return entry.sets
    .filter((s) => (s.setType === "normal" || !s.setType) && s.reps > 0 && s.weight > 0)
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

export type StrengthEstimate = {
  kg: number;
  /** The set it came from. */
  from: { weight: number; reps: number; performedAtMs: number; left?: number; asPlanned?: boolean };
  sessionsConsidered: number;
  layoff: boolean;
};

/**
 * The current strength estimate: the best Epley 1RM from the most recent few sessions
 * within six weeks of the newest one, lowered 5% after three weeks off. Null when there are
 * no loaded working sets to read. `history` is newest first.
 */
export function strengthEstimate(history: ExerciseHistoryEntry[], now: number): StrengthEstimate | null {
  const newest = history[0];
  if (!newest) return null;
  const recent = history
    .filter((h) => h.performedAtMs >= newest.performedAtMs - ESTIMATE_WINDOW_MS)
    .slice(0, ESTIMATE_SESSIONS);
  let best: StrengthEstimate | null = null;
  for (const h of recent) {
    for (const s of workingSetsOf(h)) {
      // "2 left" after a set means two more were there, so they count (at most 3). Without
      // this, doing exactly the planned reps kept the estimate, and the plan, where it was.
      // A set ticked just as planned last time, with no answer, counts as 1 left: otherwise
      // someone who never answers repeats the same weight for good. Last time only, so a
      // missed session isn't planned from older ones' extra rep.
      const asPlanned = h === newest && s.rpe == null && !!s.target && s.reps === s.target.reps && s.weight >= s.target.weight;
      const left = s.rpe != null ? repsLeft(s.rpe) : asPlanned ? 1 : 0;
      const kg = setEstimateKg(s.weight, s.reps, left);
      if (!best || kg > best.kg) {
        best = { kg, from: { weight: s.weight, reps: s.reps, performedAtMs: h.performedAtMs, ...(left ? { left } : {}), ...(asPlanned ? { asPlanned } : {}) }, sessionsConsidered: recent.length, layoff: false };
      }
    }
  }
  if (!best) return null;
  if (now - newest.performedAtMs > LAYOFF_MS) best = { ...best, kg: best.kg * LAYOFF_FACTOR, layoff: true };
  return best;
}

