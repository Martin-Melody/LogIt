// A coach's program on the client's Home (decision D2): which of its days is next. The week the
// client is in comes from when they started; inside it, the first day not yet done (a workout
// started from that day, this program week). All done: the next week's first day, on its date.
import { dayForWeek, getProgramProgress, getProgramStartMs, roundStep, roundsOf, type CoachProgram, type ProgramDay } from "./CoachProgram";
import { templateOf } from "./programBuilder";
import { weekTypeOf, weekTypeLabel, weekTypeText, type WeekType } from "./weekTypes";
import { stretchesOf, stretchTitle } from "./stretches";
import { inOrderNext } from "./plan";
import { addWeeks, weekIndex } from "./time";
import { moveOfDay, weekdayOfDay } from "./programWeekMoves";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type DoneSession = { startedAtMs: number; source?: { kind: string; parentId: string; dayId: string } | null };

export type ProgramToday = {
  program: CoachProgram;
  weekNumber: number;
  totalWeeks: number;
  /** This week's type (Phase 6.4): its label and one line, for "Week 4 of 6 · Deload: …". */
  weekType: { type: WeekType; label: string; text: string } | null;
  /** The named stretch this week is in (canvas PW1: "Week 5 of 8 · Hypertrophy"), when it isn't
   * the week's type (that shows on its own). */
  stretch: string | null;
  /** When the last week ends (epoch ms); a plan that repeats until they stop doesn't end. */
  endsAtMs: number;
  /** A plan that repeats (repeat weeks): which time round this is, and how many there are (null: until they stop). */
  round: number;
  rounds: number | null;
  /** The program's days done this program week, and the days in it. */
  doneThisWeek: number;
  daysThisWeek: number;
  /** A day of this program was done today. */
  doneToday: ProgramDay[];
  /** The day to start next, and the earliest time it's due (now, or the next week's start). */
  next: { day: ProgramDay; atMs: number } | null;
  /** A plan by weekday: when this program week began (a day's own date in it: `programDayDate`). */
  weekStartMs?: number;
  /** A plan by weekday: this program week's number counted from the start across rounds (the key of the client's moves). */
  absWeek?: number;
  /** Days the client skipped this week: not done, and not what's next. */
  skipped?: ProgramDay[];
};

const byOrder = (days: ProgramDay[]) => [...days].sort((a, b) => a.orderIndex - b.orderIndex);

/** Null unless the program is running (started and not finished). */
export function programToday(program: CoachProgram, sessions: DoneSession[], nowMs: number): ProgramToday | null {
  if (program.schedule === "in-order") return inOrderToday(program, sessions, nowMs);
  const progress = getProgramProgress(program, nowMs);
  const start = getProgramStartMs(program);
  if (progress.status !== "running" || start == null) return null;
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const week = weeks.find((w) => w.weekNumber === progress.weekNumber);
  if (!week) return null;
  const round = progress.round ?? 1;
  const rounds = roundsOf(program);
  // Counted from the start, across rounds: week 2 of round 2 of a 3-week plan is week 5.
  const abs = (round - 1) * weeks.length + progress.weekNumber;
  const weekStart = addWeeks(start, abs - 1);
  const mine = sessions.filter((s) => s.source?.kind === "program" && s.source.parentId === program.id);
  const doneIds = new Set(mine.filter((s) => s.startedAtMs >= weekStart).map((s) => s.source!.dayId));
  // Each day as it is that week: an exercise for part of the program shows only in its weeks (6.7).
  const days = byOrder(week.days).map((d) => dayForWeek(d, week.weekNumber, abs)).filter((d) => d.blocks.length > 0);
  const todayStart = new Date(nowMs).setHours(0, 0, 0, 0);
  const doneToday = days.filter((d) => mine.some((s) => s.source!.dayId === d.id && s.startedAtMs >= todayStart));
  const skipped = days.filter((d) => !doneIds.has(d.id) && moveOfDay(program, abs, d.id)?.to === null);
  const notDone = days.filter((d) => !doneIds.has(d.id) && !skipped.includes(d));
  // A day whose date has passed is asked about first (Move / Skip), in the program's order, even when an earlier
  // day in the order is still ahead (a week that starts midweek): Home never calls a missed day plain "Today".
  const wentBy = (d: ProgramDay) => programDayDate(weekStart, { weekday: weekdayOfDay(program, abs, d) ?? undefined }, nowMs)?.missed === true;
  const open = notDone.find(wentBy) ?? notDone[0];
  // Next week: the program's next, or week 1 again when it goes round once more.
  const lastOfRound = progress.weekNumber === weeks.length;
  const following = lastOfRound ? (program.repeats && (rounds == null || round < rounds) ? weeks[0] : undefined) : weeks.find((w) => w.weekNumber === progress.weekNumber + 1);
  const nextWeekFirst = following ? byOrder(following.days).map((d) => dayForWeek(d, following.weekNumber, abs + 1)).find((d) => d.blocks.length > 0) : undefined;
  return {
    program,
    weekNumber: progress.weekNumber,
    totalWeeks: weeks.length,
    weekType: (() => { const wt = weekTypeOf(week); return wt ? { type: wt, label: weekTypeLabel(wt), text: weekTypeText(wt) } : null; })(),
    stretch: (() => { const s = stretchesOf(program).find((x) => x.from <= progress.weekNumber && progress.weekNumber <= x.to); return s && !s.plain && s.what.kind !== "week" && s.what.kind !== "find" ? stretchTitle(s) : null; })(),
    endsAtMs: rounds == null ? Number.MAX_SAFE_INTEGER : addWeeks(start, weeks.length * rounds),
    round,
    rounds,
    doneThisWeek: days.filter((d) => doneIds.has(d.id)).length,
    daysThisWeek: days.length,
    doneToday,
    next: open ? { day: open, atMs: nowMs } : nextWeekFirst ? { day: nextWeekFirst, atMs: addWeeks(weekStart, 1) } : null,
    weekStartMs: weekStart,
    absWeek: abs,
    skipped,
  };
}

/** A plan run in order (docs/plan-editor.md): the next day after the last one done, whatever the calendar
 * says. "This week" is the seven days from the start's weekday, for the weekly goal. */
function inOrderToday(program: CoachProgram, sessions: DoneSession[], nowMs: number): ProgramToday | null {
  const start = getProgramStartMs(program);
  if (start == null || nowMs < start) return null;
  const next = inOrderNext(program, sessions, start);
  if (!next) return null;
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const week = weeks.find((w) => w.weekNumber === next.weekNumber);
  if (!week) return null;
  const mine = sessions.filter((s) => s.source?.kind === "program" && s.source.parentId === program.id && s.startedAtMs >= start);
  const weekStart = addWeeks(start, weekIndex(start, nowMs));
  const todayStart = new Date(nowMs).setHours(0, 0, 0, 0);
  const days = byOrder(week.days).map((d) => dayForWeek(d, week.weekNumber)).filter((d) => !d.rest && d.blocks.length > 0);
  // Days keep their ids in every week, so one week's are all of them.
  const allDays = byOrder(week.days);
  const wt = weekTypeOf(week);
  const st = stretchesOf(program).find((x) => x.from <= next.weekNumber && next.weekNumber <= x.to);
  return {
    program,
    weekNumber: next.weekNumber,
    totalWeeks: weeks.length,
    weekType: wt ? { type: wt, label: weekTypeLabel(wt), text: weekTypeText(wt) } : null,
    stretch: st && !st.plain && st.what.kind !== "week" && st.what.kind !== "find" ? stretchTitle(st) : null,
    // A plan that repeats doesn't end; one that doesn't is about done when its days are.
    endsAtMs: program.repeats ? Number.MAX_SAFE_INTEGER : nowMs + Math.ceil(((next.total - next.done) / Math.max(1, days.length)) * WEEK_MS),
    round: next.round,
    rounds: roundsOf(program),
    doneThisWeek: mine.filter((s) => s.startedAtMs >= weekStart).length,
    daysThisWeek: days.length,
    doneToday: allDays.filter((d) => mine.some((s) => s.source!.dayId === d.id && s.startedAtMs >= todayStart)),
    next: { day: next.day, atMs: nowMs },
  };
}

/**
 * When a plan's day falls (round 30 call A): the first date on its weekday from `fromMs` (the program week's
 * start, or the week after), and whether that date has gone by (missed: "Day B · was Wed"). Null for a day
 * without a weekday. The order still moves on (D2): a missed day is still the one offered.
 */
export function programDayDate(fromMs: number, day: Pick<ProgramDay, "weekday">, nowMs: number): { ms: number; missed: boolean } | null {
  if (day.weekday == null) return null;
  const d = new Date(fromMs);
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 7 && d.getDay() !== day.weekday; i++) d.setDate(d.getDate() + 1);
  return { ms: d.getTime(), missed: d.getTime() < new Date(nowMs).setHours(0, 0, 0, 0) };
}

/** "week 2 of 6", or for a plan that repeats "round 2 of 4 · week 2 of 3" ("round 5 · week 1 of 3" until they stop). */
export function weekLine(t: Pick<ProgramToday, "weekNumber" | "totalWeeks" | "round" | "rounds">): string {
  if (t.rounds === 1) return `week ${t.weekNumber} of ${t.totalWeeks}`;
  return `round ${t.round}${t.rounds ? ` of ${t.rounds}` : ""} · week ${t.weekNumber} of ${t.totalWeeks}`;
}

/** The first week of a later round of a plan that raises the max each time: what went up, for Home
 * ("Squat +5 kg, Bench Press +2.5 kg"). Null otherwise. `kg` writes a weight in the person's unit. */
export function roundNews(t: Pick<ProgramToday, "program" | "weekNumber" | "round">, kg: (w: number) => string): string | null {
  if (t.round < 2 || t.weekNumber !== 1 || t.program.afterLast?.each !== "step") return null;
  const names = [...new Set(templateOf(t.program).days.flatMap((d) => d.blocks).filter((b) => b.type === "strength" && b.sets.some((x) => x.percent1RM != null)).map((b) => (b as { exerciseName: string }).exerciseName))];
  return names.length ? names.map((n) => `${n} +${kg(roundStep(t.program, n))}`).join(", ") : null;
}
