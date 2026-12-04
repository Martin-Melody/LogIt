// What a coach's program has next, in the words Home shows (20.20, canvas row 5): the numbers the
// workout will start with, not the ones the coach typed in week 1. The same plan as the workout
// (programWeekSession), so Home and the workout never disagree.
import type { WeightUnit } from "./units";
import { planText } from "./planText";
import { dayForWeek, phaseAt, phaseBlock, withHandoffs, type CoachProgram, type ProgramStrength } from "./CoachProgram";
import { estimatesFrom, planForWeek, type PlanCell } from "./programPlan";
import { needsPlan } from "./programDaySession";
import { programToday } from "./programToday";
import type { WorkoutSession } from "./workout";

/** Every set, in the one wording plans use (concept audit #5): "60 kg × 8 / 8 / 8"; "5/3/1" is per set. */
function setsText(weight: number, reps: string | undefined, sets: number, u: WeightUnit): string {
  const per = reps?.includes("/") ? reps.split("/") : Array.from({ length: Math.max(1, sets) }, () => reps ?? "?");
  return planText(per.map((r) => ({ weight, reps: r })), u);
}

/** "60 kg × 8 / 8 / 8", "3 × 8", or the rule's words ("8, from their estimate"). */
export function cellTarget(c: PlanCell, u: WeightUnit = "kg"): string | null {
  if (c.source === "words") return c.words ?? null;
  if (c.weight) return setsText(c.weight, c.reps, c.sets, u);
  return c.reps ? `${c.sets} × ${c.reps}` : null;
}

/** As the coach typed it (a program that doesn't plan): weight first, like every set row (9.6). */
function typedTarget(b: ProgramStrength, u: WeightUnit = "kg"): string | null {
  const first = b.sets.find((s) => s.setType !== "warmup") ?? b.sets[0];
  if (!first) return null;
  const count0 = b.sets.filter((s) => s.setType !== "warmup").length || b.sets.length;
  // A hold or a carry: its time or distance, not reps.
  if (b.measure === "time") return `${count0} × ${first.durationSec ?? "?"} s`;
  if (b.measure === "distance") return `${count0} × ${first.distanceM ?? "?"} m`;
  const reps = first.reps ?? (first.repsMin != null ? `${first.repsMin}–${first.repsMax ?? ""}` : null);
  if (first.weight) {
    const work = b.sets.filter((s) => s.setType !== "warmup");
    return planText((work.length ? work : b.sets).map((s) => ({ weight: s.weight ?? first.weight!, reps: s.reps ?? (s.repsMin != null ? `${s.repsMin}–${s.repsMax ?? ""}` : reps ?? "?") })), u);
  }
  const load = first.percent1RM ? ` · ${first.percent1RM}%` : "";
  const count = b.sets.filter((s) => s.setType !== "warmup").length || b.sets.length;
  return reps != null ? `${count} × ${reps}${load}` : `${count} sets${load}`;
}

/** Each strength block's target in week n, by block id. */
export function weekTargets(program: CoachProgram, weekNumber: number, sessions: WorkoutSession[], nowMs = Date.now(), u: WeightUnit = "kg"): (b: ProgramStrength) => string | null {
  const est = estimatesFrom(sessions, nowMs);
  const plan = planForWeek(program, weekNumber, { e1rm: withHandoffs(program, (n) => est.get(n.trim().toLowerCase()) ?? null) });
  // A weight- or max-finding week runs the lift as its finder: say so, not the typed numbers.
  const ph = phaseAt(program, weekNumber);
  return (b) => {
    if (ph && phaseBlock(ph) && !["reps", "time", "distance"].includes(b.measure ?? "weight") && (!ph.lifts || ph.lifts.some((l) => l.trim().toLowerCase() === b.exerciseName.trim().toLowerCase())))
      return ph.findsMax ? "Find your max" : "Find your weights";
    const day = program.weeks.find((w) => w.weekNumber === weekNumber)?.days.find((d) => d.blocks.some((x) => x.id === b.id));
    const cell = day && needsPlan(program, dayForWeek(day, weekNumber)) ? plan(b.id) : null;
    // No numbers yet (the rule's words are written for the coach): as typed.
    const planned = cell && cell.source !== "words" ? cellTarget(cell, u) : null;
    return planned ?? typedTarget(b, u) ?? (cell ? cellTarget(cell, u) : null);
  };
}

/** The next numbers for each lift, from the next day on through the next week: one line per
 * lift, the first time it comes up. Empty when the program isn't running. */
export function programNextTargets(program: CoachProgram, sessions: WorkoutSession[], nowMs: number, limit = 4, u: WeightUnit = "kg"): { exerciseName: string; target: string }[] {
  const today = programToday(program, sessions, nowMs);
  if (!today?.next) return [];
  const out: { exerciseName: string; target: string }[] = [];
  const seen = new Set<string>();
  // Everything this week done: the next week's days.
  const first = today.next.atMs > nowMs ? today.weekNumber + 1 : today.weekNumber;
  for (const n of [first, first + 1]) {
    const week = program.weeks.find((w) => w.weekNumber === n);
    if (!week) continue;
    const target = weekTargets(program, n, sessions, nowMs, u);
    const days = [...week.days].sort((a, b) => a.orderIndex - b.orderIndex).map((d) => dayForWeek(d, n));
    const from = n === first ? Math.max(0, days.findIndex((d) => d.id === today.next!.day.id)) : 0;
    for (const d of days.slice(from)) {
      for (const b of [...d.blocks].sort((x, y) => x.orderIndex - y.orderIndex)) {
        if (b.type !== "strength" || seen.has(b.exerciseName.toLowerCase())) continue;
        const t = target(b);
        if (!t) continue;
        seen.add(b.exerciseName.toLowerCase());
        // A later week's numbers say which week (round 29: after a deload, week 6's 70 kg read as the pause broken).
        out.push({ exerciseName: b.exerciseName, target: n === today.weekNumber ? t : `${t} · week ${n}` });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}
