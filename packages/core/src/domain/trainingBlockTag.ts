// A general, user-facing mechanism to mark a period of training with a reason —
// injured, deliberately changing tempo, or "just different, no particular
// reason" — so that period doesn't leave an undifferentiated mark on an
// exercise's trend history. See docs/architecture/adaptive-progression-engine.md
// §10.3.3.
//
// Generalizes the pattern the §10.1 rep-range/e1RM confound fix established (a
// per-point "is this comparable to the current regime" flag feeding
// classifyTrend's `comparableToCurrent` parameter) — but derived explicitly by
// the user, for any reason, on any exercise, not just the one case an
// algorithm already tracks automatically. Coexists with the coarser, whole-
// session `WorkoutSession.excludeFromProgression` rather than replacing it.
export type TrainingBlockTagReason =
  | "injury"
  | "tempo-technique-change"
  | "deliberate-variation"
  | "other";

export type TrainingBlockTag = {
  id: string;
  exerciseId?: string;
  exerciseName: string;
  // Inclusive.
  startMs: number;
  // Exclusive; undefined = still in effect ("recovering from shoulder strain,
  // not sure when it ends yet").
  endMs?: number;
  reason: TrainingBlockTagReason;
  // Required when reason is "other" (enforced by the create usecase, not the
  // type); optional elaboration on any other reason too — e.g. "shoulder
  // strain" on "injury".
  note?: string;
  createdAtMs: number;
  /** Lighter for a while (mock-up "How hard was that?", board 5): plans at this % while it's on. */
  loadPct?: number;
  /** With an end date: the % rises each week to 100 on the end date. */
  rampToFull?: boolean;
  /** Every lift rather than one exercise (`exerciseName` "All lifts", stored under ALL_LIFTS_KEY). */
  allLifts?: boolean;
  /** Tags saved together for several lifts share this, so they're shown and changed as one. */
  groupId?: string;
  /** Set by the lifter's coach: only that coach changes or ends it (the server checks too). */
  setBy?: { coachId: string; name: string };
  /** Last change, for sync (newest wins). Older tags have only createdAtMs. */
  updatedAtMs?: number;
};

export const ALL_LIFTS_KEY = "*";
const WEEK_MS = 7 * 86_400_000;

/** How many weeks a dated block runs, its end day included: 7 Dec to 21 Dec is two weeks, not three
 * (round 29: "Week 1 of 3" for a two-week block, because the end is the last moment of its day). */
export function blockWeeks(tag: { startMs: number; endMs: number }): number {
  return Math.max(1, Math.round((tag.endMs + 1 - tag.startMs) / WEEK_MS));
}

/** The % a lighter block plans `atMs` at, or null when it isn't on or plans nothing. Building back up,
 * it climbs in even weekly steps (rounded down to 5) and reaches 100 in the week the block ends. */
export function blockPctAt(tag: TrainingBlockTag, atMs: number): number | null {
  if (!tag.loadPct || tag.loadPct >= 100 || !isWithinTrainingBlockTag(atMs, tag)) return null;
  if (!tag.rampToFull || tag.endMs === undefined) return tag.loadPct;
  const weeks = blockWeeks({ startMs: tag.startMs, endMs: tag.endMs });
  const week = Math.floor((atMs - tag.startMs) / WEEK_MS);
  const pct = Math.floor((tag.loadPct + ((100 - tag.loadPct) * week) / weeks) / 5 + 1e-9) * 5;
  return pct >= 100 ? null : pct;
}

/** Whether a tag covers an exercise: every lift, or this one by id, else by name. */
export function tagCovers(tag: TrainingBlockTag, exercise: { id?: string; name: string }): boolean {
  if (tag.allLifts) return true;
  if (tag.exerciseId && exercise.id) return tag.exerciseId === exercise.id;
  return tag.exerciseName.trim().toLowerCase() === exercise.name.trim().toLowerCase();
}

/** The lightest block on an exercise at a time: its % and which tag. */
export function lighterBlockFor(tags: TrainingBlockTag[], exercise: { id?: string; name: string }, atMs: number): { pct: number; tagId: string } | null {
  let best: { pct: number; tagId: string } | null = null;
  for (const t of tags) {
    if (!tagCovers(t, exercise)) continue;
    const pct = blockPctAt(t, atMs);
    if (pct != null && (!best || pct < best.pct)) best = { pct, tagId: t.id };
  }
  return best;
}

/** Today's effort and a lighter block together: whichever is lighter (100 and null: as planned). */
export function combineLighter(todayPct: number, block: { pct: number; tagId: string } | null): { pct: number; tagId?: string } | null {
  if (block && block.pct <= todayPct) return block;
  return todayPct < 100 ? { pct: todayPct } : null;
}

export function isWithinTrainingBlockTag(
  dateMs: number,
  tag: Pick<TrainingBlockTag, "startMs" | "endMs">,
): boolean {
  return dateMs >= tag.startMs && (tag.endMs === undefined || dateMs < tag.endMs);
}

/** True if any tag in the list covers this date — the one predicate both
 * creation surfaces (exercise detail, session edit) and the trend-exclusion
 * logic in getExerciseProgressStory.ts share. */
export function isDateTaggedOut(dateMs: number, tags: TrainingBlockTag[]): boolean {
  return tags.some((t) => isWithinTrainingBlockTag(dateMs, t));
}
