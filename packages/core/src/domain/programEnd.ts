// The end of a coach's program, as the client's Home says it (decision 8, Martin 2026-11-30): what they
// did, and what happens next. A program ends when its weeks are over, or as soon as every day of its last
// week is done (a one-week block finished on Thursday is finished, not "week 1 of 1" until Sunday).
import { dayForWeek, getProgramProgress, getProgramStartMs, type CoachProgram } from "./CoachProgram";
import { estimated1RM } from "./oneRepMax";
import type { WorkoutSession, StrengthBlockData } from "./workout";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** How long the card stays on Home after the end, unless something is chosen sooner. */
export const PROGRAM_END_SHOWN_MS = 14 * 24 * 60 * 60 * 1000;

export type ProgramEnd = {
  program: CoachProgram;
  endedAtMs: number;
  sessionsDone: number;
  sessionsPlanned: number;
  /** The best set of each lift, in the order the program first has them (up to `limit`). */
  best: { exerciseName: string; weight: number; reps: number }[];
};

type Session = Pick<WorkoutSession, "startedAtMs" | "endedAtMs" | "source" | "blocks">;

/** Training days in a week, as that week has them (an exercise for part of the program shows only in its weeks). */
function trainingDays(program: CoachProgram, weekNumber: number) {
  const week = program.weeks.find((w) => w.weekNumber === weekNumber);
  return (week?.days ?? []).map((d) => dayForWeek(d, weekNumber)).filter((d) => d.blocks.length > 0);
}

/** When the program ended, or null while it's still on (or hasn't started). */
export function programEndedAt(program: CoachProgram, sessions: Session[], nowMs: number): number | null {
  const start = getProgramStartMs(program);
  if (start == null) return null;
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  if (!weeks.length) return null;
  const progress = getProgramProgress(program, nowMs);
  if (progress.status === "finished") return start + weeks.length * WEEK_MS;
  if (progress.status !== "running" || progress.weekNumber !== weeks.at(-1)!.weekNumber) return null;
  const weekStart = start + (progress.weekNumber - 1) * WEEK_MS;
  const mine = sessions.filter((s) => s.endedAtMs != null && s.source?.kind === "program" && s.source.parentId === program.id && s.startedAtMs >= weekStart);
  const days = trainingDays(program, progress.weekNumber);
  if (!days.length || !days.every((d) => mine.some((s) => s.source?.dayId === d.id))) return null;
  return Math.max(...mine.map((s) => s.endedAtMs ?? s.startedAtMs));
}

/**
 * The coach's program that ended most recently, within `PROGRAM_END_SHOWN_MS`, if none of theirs is running
 * or waiting to start after it.
 */
export function endedProgram(programs: CoachProgram[], sessions: Session[], nowMs: number, limit = 3): ProgramEnd | null {
  const ends = programs
    .filter((p) => !p.archived)
    .map((program) => ({ program, endedAtMs: programEndedAt(program, sessions, nowMs) }))
    .filter((x): x is { program: CoachProgram; endedAtMs: number } => x.endedAtMs != null && nowMs - x.endedAtMs < PROGRAM_END_SHOWN_MS)
    .sort((a, b) => b.endedAtMs - a.endedAtMs);
  const last = ends[0];
  if (!last) return null;
  // Another program from the coach already running, or waiting for Start: that's what's next.
  const another = programs.some((p) => p.id !== last.program.id && !p.archived && p.coachId === last.program.coachId && (() => {
    const s = getProgramProgress(p, nowMs).status;
    return (s === "running" && programEndedAt(p, sessions, nowMs) == null) || s === "not-started" || s === "scheduled";
  })());
  if (another) return null;

  const program = last.program;
  const mine = sessions.filter((s) => s.endedAtMs != null && s.source?.kind === "program" && s.source.parentId === program.id);
  const planned = program.weeks.reduce((n, w) => n + trainingDays(program, w.weekNumber).length, 0);
  const order: string[] = [];
  for (const w of [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber))
    for (const d of trainingDays(program, w.weekNumber))
      for (const b of [...d.blocks].sort((x, y) => x.orderIndex - y.orderIndex))
        if (b.type === "strength" && !order.includes(b.exerciseName.toLowerCase())) order.push(b.exerciseName.toLowerCase());
  const bestBy = new Map<string, { exerciseName: string; weight: number; reps: number; e: number }>();
  for (const s of mine)
    for (const b of s.blocks) {
      if (b.type !== "strength") continue;
      const data = b.data as StrengthBlockData;
      const key = data.exerciseName.toLowerCase();
      for (const set of data.sets) {
        if (!set.completed || set.setType === "warmup" || !(set.weight > 0) || !(set.reps > 0)) continue;
        const e = estimated1RM(set.weight, set.reps);
        if (!bestBy.has(key) || e > bestBy.get(key)!.e) bestBy.set(key, { exerciseName: data.exerciseName, weight: set.weight, reps: set.reps, e });
      }
    }
  const best = order.flatMap((k) => (bestBy.has(k) ? [bestBy.get(k)!] : [])).slice(0, limit).map(({ e: _e, ...x }) => x);
  return { program, endedAtMs: last.endedAtMs, sessionsDone: mine.length, sessionsPlanned: planned, best };
}
