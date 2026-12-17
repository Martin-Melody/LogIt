// A client's move or skip of one day of a coach's program, for one program week (round 30 call A, follow-up).
// The program itself is the coach's copy and is overwritten on every coach edit, so these live beside it
// (CoachProgram.clientWeekMoves, from the server's own column), the way the start date does. Same idea as a
// split day's `weekMoves`: `to` is the weekday it's moved to that week, null = skipped that week.
import type { CoachProgram, ProgramDay } from "./CoachProgram";

/** `week` counts program weeks from the start (1 = the first), across rounds, so it doesn't depend on a time zone. */
export type ProgramWeekMove = { week: number; dayId: string; to: number | null };

const MAX_MOVES = 200;

export const moveOfDay = (program: Pick<CoachProgram, "clientWeekMoves">, week: number, dayId: string): ProgramWeekMove | undefined =>
  program.clientWeekMoves?.find((m) => m.week === week && m.dayId === dayId);

/** The weekday a day is on in that program week: its move's, else its own. Null = skipped (or no weekday). */
export function weekdayOfDay(program: Pick<CoachProgram, "clientWeekMoves">, week: number, day: Pick<ProgramDay, "id" | "weekday">): number | null {
  const m = moveOfDay(program, week, day.id);
  return m ? m.to : (day.weekday ?? null);
}

/** The moves with a day's move set (`to` a weekday), skip (null), or put back (undefined). One entry per day and week. */
export function setDayMove(program: Pick<CoachProgram, "clientWeekMoves">, week: number, dayId: string, to: number | null | undefined): ProgramWeekMove[] {
  const rest = (program.clientWeekMoves ?? []).filter((m) => !(m.week === week && m.dayId === dayId));
  return (to === undefined ? rest : [...rest, { week, dayId, to }]).slice(-MAX_MOVES);
}

/** The dates (today to the week's end) a day can be moved to: not another day's weekday that week, not its own. */
export function freeDatesForMove(
  program: Pick<CoachProgram, "clientWeekMoves">,
  week: number,
  days: Pick<ProgramDay, "id" | "weekday">[],
  dayId: string,
  weekStartMs: number,
  nowMs: number,
): { ms: number; weekday: number }[] {
  const taken = new Set(days.map((d) => weekdayOfDay(program, week, d)));
  const todayMs = new Date(nowMs).setHours(0, 0, 0, 0);
  const out: { ms: number; weekday: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStartMs);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    if (d.getTime() >= todayMs && !taken.has(d.getDay())) out.push({ ms: d.getTime(), weekday: d.getDay() });
  }
  return out;
}

/** A moves list from the server: only well-formed entries. */
export function parseMoves(raw: unknown): ProgramWeekMove[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((m): m is ProgramWeekMove =>
    !!m && typeof m.week === "number" && m.week >= 1 && typeof m.dayId === "string" && m.dayId.length > 0
    && (m.to === null || (Number.isInteger(m.to) && m.to >= 0 && m.to <= 6))).slice(-MAX_MOVES);
}

/** The server's `weekMovesJson` as moves (none when absent or unreadable). */
export function movesFromJson(json: string | null | undefined): ProgramWeekMove[] {
  try { return json ? parseMoves(JSON.parse(json)) : []; } catch { return []; }
}
