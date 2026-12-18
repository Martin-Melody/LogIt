// A client's week as their coach sees it on the phone (canvas row 2, "this week vs plan"): each
// day of the program week, done (when, how much) or still to come (what's in it), and the last
// workout set against its plan.
import { blockLine, dayForWeek, getProgramStartMs, type CoachProgram, type ProgramDay } from "./CoachProgram";
import { loggedExercises } from "./loggedSets";
import { programDayDate, programToday } from "./programToday";
import { moveOfDay, weekdayOfDay } from "./programWeekMoves";
import { addWeeks, weekIndex } from "./time";
import { stretchesOf, stretchTitle } from "./stretches";
import { type MobilityBlockData, type PlannedItem, type WorkoutSession } from "./workout";

export type ClientWeekDay = {
  day: ProgramDay;
  title: string;
  /** 0 (Sun)–6 (Sat): the client's move if they moved it, else the coach's. */
  weekday?: number;
  moved: boolean;
  /** The client skipped it this week. */
  skipped: boolean;
  /** Its date has gone by without it done (and they didn't skip it). */
  missed: boolean;
  done: { session: WorkoutSession; setsDone: number; setsTotal: number; minutes: number } | null;
  /** What's in it, for a day still to come: "Squat, a circuit, Bike". */
  planned: string;
};

export type ClientWeek = { weekNumber: number; totalWeeks: number; stretch: string | null; done: number; days: ClientWeekDay[] };

const dayTitle = (d: ProgramDay) => d.name?.trim() || `Day ${d.orderIndex + 1}`;

function setCounts(s: WorkoutSession): { done: number; total: number } {
  let done = 0, total = 0;
  for (const ex of loggedExercises(s)) for (const x of ex.sets) { if (x.setType === "warmup") continue; total++; if (x.completed !== false) done++; }
  for (const b of s.blocks) if (b.type === "mobility") for (const x of (b.data as MobilityBlockData).sets) { total++; if (x.completed) done++; }
  return { done, total };
}

/** What a started day is called on the coach's views: "Done" only when every planned set was. */
export const dayDoneWord = (setsDone: number, setsPlanned: number): "Done" | "Ended early" =>
  setsPlanned > 0 && setsDone < setsPlanned ? "Ended early" : "Done";

/** This program week for the client; null when the program isn't running. */
export function clientWeek(program: CoachProgram, sessions: WorkoutSession[], nowMs: number): ClientWeek | null {
  const today = programToday(program, sessions, nowMs);
  const start = getProgramStartMs(program);
  if (!today || start == null) return null;
  const week = program.weeks.find((w) => w.weekNumber === today.weekNumber);
  if (!week) return null;
  // The same week and the same "done" (any workout started from the day) as the client's Home.
  const weekStart = today.weekStartMs ?? addWeeks(start, weekIndex(start, nowMs));
  const mine = sessions.filter((s) => s.startedAtMs >= weekStart && s.source?.kind === "program" && s.source.parentId === program.id);
  const days = [...week.days].sort((a, b) => a.orderIndex - b.orderIndex).map((d) => dayForWeek(d, week.weekNumber, today.absWeek)).filter((d) => d.blocks.length > 0);
  const out = days.map((day): ClientWeekDay => {
    const session = mine.filter((s) => s.source!.dayId === day.id).sort((a, b) => b.startedAtMs - a.startedAtMs)[0];
    const c = session ? setCounts(session) : null;
    const weekday = today.absWeek != null ? weekdayOfDay(program, today.absWeek, day) : day.weekday ?? null;
    const skipped = !session && (today.skipped ?? []).some((d) => d.id === day.id);
    return {
      day,
      title: dayTitle(day),
      ...(weekday != null ? { weekday } : {}),
      moved: today.absWeek != null && (moveOfDay(program, today.absWeek, day.id)?.to ?? null) !== null,
      skipped,
      missed: !session && !skipped && programDayDate(weekStart, { weekday: weekday ?? undefined }, nowMs)?.missed === true,
      done: session && c ? { session, setsDone: c.done, setsTotal: c.total, minutes: Math.max(1, Math.round(((session.endedAtMs ?? session.startedAtMs) - session.startedAtMs) / 60_000)) } : null,
      planned: [...day.blocks].sort((a, b) => a.orderIndex - b.orderIndex).map((b) => (b.type === "circuit" ? "a circuit" : blockLine(b))).join(", "),
    };
  });
  const st = stretchesOf(program).find((x) => x.from <= today.weekNumber && today.weekNumber <= x.to);
  return {
    weekNumber: today.weekNumber,
    totalWeeks: today.totalWeeks,
    stretch: today.weekType?.label ?? (st && !st.plain ? stretchTitle(st) : null),
    done: out.filter((d) => d.done).length,
    days: out,
  };
}

export type LedgerRow = { name: string; via?: string; plan: string; done: string; doneSub?: string };

function planText(p: PlannedItem): string {
  if (p.type === "strength") {
    const work = (p.sets ?? []).filter((s) => s.setType !== "warmup");
    if (!work.length) return "–";
    const top = work[0]!;
    const reps = top.repsMax != null && top.repsMax !== top.reps ? `${top.reps}–${top.repsMax}` : String(top.reps);
    return `${work.length} × ${reps}${top.weight > 0 ? ` · ${top.weight}` : ""}`;
  }
  if (p.type === "mobility") return p.targetSec ? `${p.rounds ?? 1} × ${p.targetSec} s` : p.targetReps ? `${p.rounds ?? 1} × ${p.targetReps}` : `${p.rounds ?? 1} sets`;
  return "Planned";
}

/** A finished workout against its plan, one row per exercise in the order they did them:
 * the plan ("3 × 8 · 60"), and their heaviest set ("57.5 × 6") with how many sets. */
export function workoutLedger(session: WorkoutSession): LedgerRow[] {
  const plan = session.source?.plan ?? [];
  const norm = (n: string) => n.trim().toLowerCase();
  const rows: LedgerRow[] = loggedExercises(session).map((ex) => {
    const work = ex.sets.filter((s) => s.setType !== "warmup" && s.completed !== false && s.reps > 0);
    const best = [...work].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
    const p = plan.find((x) => x.type === "strength" && norm(x.name) === norm(ex.exerciseName));
    return {
      name: ex.exerciseName,
      ...("from" in ex && ex.from ? { via: String(ex.from) } : {}),
      // A lift run by a plugin block (the Weight finder) had no numbers planned: it was finding them.
      plan: p ? planText(p) : ex.from ? "Find" : "–",
      done: best ? (best.weight > 0 ? `${best.weight} × ${best.reps}` : `${best.reps} reps`) : "Not done",
      doneSub: work.length ? `${work.length} ${work.length === 1 ? "set" : "sets"}` : undefined,
    };
  });
  for (const b of session.blocks) {
    if (b.type !== "mobility") continue;
    const d = b.data as MobilityBlockData;
    const p = plan.find((x) => x.type === "mobility" && norm(x.name) === norm(d.drillName));
    const done = d.sets.filter((s) => s.completed).length;
    rows.push({ name: d.drillName, plan: p ? planText(p) : "–", done: done ? `${done} ${done === 1 ? "set" : "sets"}` : "Not done" });
  }
  return rows;
}
