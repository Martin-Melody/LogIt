/**
 * A client's next program workout as their phone will plan it (canvas B62): the program's next day,
 * the week's type, and any lighter block, together. The same steps as startSessionFromProgramDay,
 * without a plugin rule's own plugin (the phone without it plans from last time, as here).
 */
import { getProgramStartMs, PROGRAM_BLOCKS_THIS_APP_RUNS, ruleFor, withHandoffs, dayForWeek, type CoachProgram, type ProgramDay } from "./CoachProgram";
import { cellText, estimatesFrom, lastTimeCell, planExercise, type PlanCell } from "./programPlan";
import { programWeekSession } from "./programDaySession";
import { weekdayOfDay } from "./programWeekMoves";
import { programToday, type ProgramToday } from "./programToday";
import { activeLastingSwaps, applyLastingSwaps } from "./swaps";
import { lightenProgramDay, lighterKg } from "./lighter";
import { blockPctAt, combineLighter, lighterBlockFor, tagCovers, type TrainingBlockTag } from "./trainingBlockTag";
import { weekReps, weekSets, weekTypeLabel, weekTypeOf, weekTypeText, weekWeight } from "./weekTypes";
import { formatWeight, type WeightUnit } from "./units";
import type { CardioBlockData, MobilityBlockData, StrengthBlockData, WorkoutSession } from "./workout";
import { loggedExercises } from "./loggedSets";
import { bestWorkingSet } from "./sessionHistory";

const WEEK_MS = 7 * 86_400_000;
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export type NextWorkoutRow = {
  name: string;
  /** "2 × 5 · 67.5 kg" */
  plan: string;
  /** Why it isn't the program's usual numbers: "Deload: half the sets, same weight", "of 57.5 kg · lower back tight, to 19 Dec". */
  why: string;
  /** A lighter block's share, shown as a tag before `why`, and which block (who set it, to change it). */
  pct?: number;
  tagId?: string;
};

export type NextWorkout = {
  today: ProgramToday;
  day: ProgramDay;
  atMs: number;
  weekNumber: number;
  /** That week's type ("Deload"), when it has one. */
  weekType: string | null;
  rows: NextWorkoutRow[];
  /** Each lift a lighter block touches, every week from this one: planned and what they'll get. */
  weeks: { name: string; cells: { weekNumber: number; planned: string; gets: string; pct?: number }[] }[];
};

function planText(d: StrengthBlockData, unit: WeightUnit): string {
  const work = d.sets.filter((s) => s.setType !== "warmup");
  const first = work[0];
  if (!first) return "–";
  const load = first.weight > 0 ? ` · ${formatWeight(first.weight, unit)}` : "";
  return `${work.length} × ${first.reps || "?"}${load}`;
}

export function nextWorkout(program: CoachProgram, sessions: WorkoutSession[], tags: TrainingBlockTag[], unit: WeightUnit, nowMs: number): NextWorkout | null {
  const today = programToday(program, sessions, nowMs);
  if (!today?.next) return null;
  const { atMs } = today.next;
  const weekNumber = atMs > nowMs ? today.weekNumber + 1 : today.weekNumber;
  const week = program.weeks.find((w) => w.weekNumber === weekNumber);
  const wt = weekTypeOf(week ?? {});
  const day = applyLastingSwaps(today.next.day, activeLastingSwaps(program, sessions));
  const estimates = estimatesFrom(sessions);
  const e1rm = withHandoffs(program, (name) => estimates.get(name.trim().toLowerCase()) ?? null);
  // A plugin rule without its plugin: last time, with the week's type applied (as the phone does).
  const cells = new Map<string, PlanCell | null>();
  for (const b of dayForWeek(day, weekNumber).blocks) {
    if (b.type !== "strength" || ruleFor(program, b, weekNumber).kind !== "plugin") continue;
    const c = lastTimeCell(b.exerciseName, sessions, b.sets.filter((s) => s.setType !== "warmup").length || b.sets.length);
    cells.set(b.id, c && wt ? { ...c, sets: weekSets(wt, c.sets), weight: weekWeight(wt, c.weight), reps: weekReps(wt, c.reps) } : c);
  }
  const built = programWeekSession(program, day, weekNumber, { appVersion: PROGRAM_BLOCKS_THIS_APP_RUNS, e1rm, cells });
  const lifts = (d: StrengthBlockData) => ({ id: d.exerciseId, name: d.exerciseName });
  const session = lightenProgramDay(built, (d) => combineLighter(100, lighterBlockFor(tags, lifts(d), atMs)), unit);
  const weekWhy = wt ? `${weekTypeLabel(wt)}: ${weekTypeText(wt).replace(/^./, (c) => c.toLowerCase())}` : "";

  const rows: NextWorkoutRow[] = session.blocks.flatMap((b) => {
    // Cardio too: the bike was missing from Day B's card (round 30, Pat).
    if (b.type === "cardio") {
      const c = b.data as CardioBlockData;
      return [{ name: c.activityName, plan: c.planned || "–", why: wt ? weekWhy : "As planned" }];
    }
    // Holds and drills too: a timed plank becomes a mobility block in the workout and was missing (round 30, Pat).
    if (b.type === "mobility") {
      const m = b.data as MobilityBlockData;
      const first = m.sets[0];
      const each = m.metric === "hold" ? (first?.targetSec ? `${first.targetSec} s` : "") : first?.targetSec ? `${first.targetSec}` : "";
      return [{ name: m.drillName, plan: m.sets.length ? `${m.sets.length} × ${each || "?"}` : "–", why: wt ? weekWhy : "As planned" }];
    }
    if (b.type !== "strength") return [];
    const d = b.data as StrengthBlockData;
    const light = d.sets.find((s) => s.lighter)?.lighter;
    const tag = light?.tagId ? tags.find((t) => t.id === light.tagId) : undefined;
    let why = "As planned";
    if (light) {
      const words = tag?.note?.trim() || (tag?.reason === "injury" ? "injury" : "");
      why = [`of ${formatWeight(light.fromKg, unit)}`, words, tag?.endMs !== undefined ? `to ${fmtDate(tag.endMs)}` : "", wt ? `${weekTypeLabel(wt)} too` : ""].filter(Boolean).join(" · ");
    } else if (wt) why = weekWhy;
    return [{ name: d.exerciseName, plan: planText(d, unit), why, ...(light ? { pct: light.pct, ...(light.tagId ? { tagId: light.tagId } : {}) } : {}) }];
  });

  // Every week for the lifts a lighter block touches (B62's second card).
  const start = getProgramStartMs(program) ?? atMs;
  const ordered = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const ctx = { e1rm, weightUnit: unit };
  const weeks: NextWorkout["weeks"] = [];
  const liftedIn = (n: number, name: string): string | null => {
    const from = start + (n - 1) * WEEK_MS;
    const key = name.trim().toLowerCase();
    const sets = sessions
      .filter((s) => s.source?.kind === "program" && s.source.parentId === program.id && s.startedAtMs >= from && s.startedAtMs < from + WEEK_MS)
      .flatMap((s) => loggedExercises(s).filter((e) => e.exerciseName.trim().toLowerCase() === key).flatMap((e) => e.sets));
    const best = bestWorkingSet(sets);
    return best ? `${best.weight > 0 ? best.weight : "BW"} × ${best.reps}` : null;
  };
  for (const b of dayForWeek(day, weekNumber).blocks) {
    if (b.type !== "strength" || !tags.some((t) => t.loadPct && t.loadPct < 100 && tagCovers(t, { id: b.exerciseId, name: b.exerciseName }) && (t.endMs === undefined || t.endMs > nowMs))) continue;
    const plan = planExercise(program, b.id, ctx);
    const usual = b.sets.filter((s) => s.setType !== "warmup").length;
    const out: NextWorkout["weeks"][number]["cells"] = [];
    ordered.forEach((w, i) => {
      if (w.weekNumber < today.weekNumber) return;
      const c = plan[i];
      if (!c) return out.push({ weekNumber: w.weekNumber, planned: "–", gets: "–" });
      const planned = cellText(c, usual);
      // A week gone by: what they lifted (their best set of it that week), not the plan.
      if (w.weekNumber < weekNumber) return out.push({ weekNumber: w.weekNumber, planned, gets: liftedIn(w.weekNumber, b.exerciseName) ?? "Not done" });
      const at = Math.max(start + (w.weekNumber - 1) * WEEK_MS, w.weekNumber === weekNumber ? atMs : 0);
      const pct = Math.min(100, ...tags.filter((t) => tagCovers(t, { id: b.exerciseId, name: b.exerciseName })).map((t) => blockPctAt(t, at) ?? 100));
      if (pct >= 100 || c.weight == null || c.weight <= 0) return out.push({ weekNumber: w.weekNumber, planned, gets: planned });
      out.push({ weekNumber: w.weekNumber, planned, gets: cellText({ ...c, weight: lighterKg(c.weight, pct, unit) }, usual), pct });
    });
    if (out.length) weeks.push({ name: b.exerciseName, cells: out });
  }
  // A day set on a weekday is that weekday's next date, not "now": Day B (Wednesday) read "Tue, 22 Dec" (round 30, Pat).
  // The client's move of it (their Home's weekday), not the coach's.
  const wd = today.absWeek != null ? weekdayOfDay(program, today.absWeek + (atMs > nowMs ? 1 : 0), today.next.day) : today.next.day.weekday;
  let shownAt = atMs;
  if (wd != null && program.schedule !== "in-order") {
    const d = new Date(Math.max(atMs, nowMs));
    while (d.getDay() !== wd) d.setDate(d.getDate() + 1);
    shownAt = d.getTime();
  }
  return { today, day: today.next.day, atMs: shownAt, weekNumber, weekType: wt ? weekTypeLabel(wt) : null, rows, weeks };
}
