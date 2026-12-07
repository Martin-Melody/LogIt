// The web planning desk's grid for a lifter's block (B14, B61): one row per exercise on the split, one column
// per week. Weeks gone by show what was lifted; numbers typed into a week stay put (blue edge); the rest is
// planned from the lifter's estimates the way LogIt Adaptive does it (a load for the reps with about two left,
// creeping up a little each normal week), with each week's type applied: a deload's half the sets, a heavy
// week's load and reps. It's a forecast to plan with, not what the phone will promise on the day.

import type { Mesocycle, BlockCell } from "./mesocycle";
import { cellKey, mondayOf } from "./mesocycle";
import type { WorkoutSplit, PlannedStrength } from "./WorkoutSplit";
import { plannedSetCount, sortPlannedBlocks } from "./WorkoutSplit";
import { sortedDays, splitDayName } from "./splitSchedule";
import { estimatesFrom } from "./programPlan";
import { loggedExercises } from "./loggedSets";
import { bestWorkingSet } from "./sessionHistory";
import { weekSets, weekWeight, type WeekType } from "./weekTypes";
import type { MuscleGroup } from "./exercise";
import type { WorkoutSession } from "./workout";

const WEEK = 7 * 86_400_000;
const step = (kg: number) => Math.round(kg / 2.5) * 2.5;

export type GridCell = { source: "done" | "typed" | "planned" | "none"; sets: number; reps?: number; weight?: number };
export type GridRow = { dayId: string; dayName: string; blockId: string; exerciseName: string; exerciseId?: string; cells: GridCell[] };

/** "3 × 8 · 77.5", "2 × 8 · 70", "–". */
export function gridCellText(c: GridCell): string {
  if (c.source === "none") return "–";
  const load = c.weight != null && c.weight > 0 ? ` · ${c.weight}` : "";
  return `${c.sets} × ${c.reps ?? "?"}${load}`;
}

/** Reps a planned block aims for (the top of a range). */
function targetReps(b: PlannedStrength): number | undefined {
  return b.targets?.reps ?? undefined;
}

export function blockGrid(
  block: Mesocycle,
  split: WorkoutSplit,
  sessions: readonly WorkoutSession[],
  nowMs: number,
  /** Week the plan counts from (weeks before it show what was done). Default: this week, or 1 for a draft. */
  fromWeek?: number,
): GridRow[] {
  const start = block.startedAtMs ?? block.plannedStartMs ?? mondayOf(nowMs);
  const thisWeek = fromWeek ?? (block.startedAtMs ? Math.max(1, Math.floor((mondayOf(nowMs) - block.startedAtMs) / WEEK) + 1) : 1);
  const est = estimatesFrom([...sessions], nowMs);
  // The reps last done on each exercise (the split often leaves reps to the progression's range).
  const lastReps = new Map<string, number>();
  for (const s of [...sessions].filter((x) => x.endedAtMs != null).sort((a, b) => a.startedAtMs - b.startedAtMs)) {
    for (const ex of loggedExercises(s)) { const top = bestWorkingSet(ex.sets); if (top) lastReps.set(ex.exerciseName.trim().toLowerCase(), top.reps); }
  }
  const rows: GridRow[] = [];
  for (const day of sortedDays(split)) {
    if (day.rest) continue;
    for (const b of sortPlannedBlocks(day.blocks)) {
      if (b.type !== "strength") continue;
      const baseSets = Math.max(1, (plannedSetCount(day, b) ?? b.targets?.sets ?? 3) + (block.setChanges?.[`${day.id}|${b.id}`] ?? 0));
      const reps = targetReps(b) ?? lastReps.get(b.exerciseName.trim().toLowerCase());
      const e = est.get(b.exerciseName.trim().toLowerCase()) ?? null;
      let k = 0; // normal weeks planned so far, for the creep
      const cells = block.weeks.map((t: WeekType | null, i): GridCell => {
        const w = i + 1;
        const typed: BlockCell | undefined = block.cells?.[cellKey(w, day.id, b.id)];
        if (w < thisWeek && block.startedAtMs) {
          const from = start + i * WEEK;
          const sets = sessions.filter((s) => s.endedAtMs != null && s.startedAtMs >= from && s.startedAtMs < from + WEEK
            && s.source?.kind === "split" && s.source.dayId === day.id)
            .flatMap((s) => loggedExercises(s).filter((x) => x.exerciseName === b.exerciseName).flatMap((x) => x.sets));
          const top = bestWorkingSet(sets);
          return top ? { source: "done", sets: sets.filter((x) => x.completed && x.setType !== "warmup").length, reps: top.reps, weight: top.weight } : { source: "none", sets: 0 };
        }
        if (typed) return { source: "typed", sets: typed.sets ?? weekSets(t, baseSets), reps: typed.reps ?? reps, weight: typed.weight };
        const pauses = t?.progression === "pauses";
        const r = reps != null ? Math.max(1, reps + (t?.repsDelta ?? 0)) : undefined;
        const base = e && r ? step((e * (1 + 0.0125 * k)) / (1 + (r + 2) / 30)) : b.targets?.weight;
        if (!pauses) k++;
        return { source: "planned", sets: weekSets(t, baseSets), reps: t?.reps ?? r, weight: t?.pctOfMax && e ? step((e * t.pctOfMax) / 100) : weekWeight(t, base) };
      });
      rows.push({ dayId: day.id, dayName: splitDayName(split, day), blockId: b.id, exerciseName: b.exerciseName, exerciseId: b.exerciseId, cells });
    }
  }
  return rows;
}

/** Hard sets a week for each muscle, per week of the grid (B14 "Sets a week"). */
export function gridSetsByMuscle(rows: GridRow[], weeks: number, muscles: (exerciseName: string, exerciseId?: string) => MuscleGroup[] | undefined): Map<MuscleGroup, number[]> {
  const out = new Map<MuscleGroup, number[]>();
  for (const r of rows) {
    const ms = muscles(r.exerciseName, r.exerciseId) ?? [];
    for (const m of ms) {
      const arr = out.get(m) ?? Array.from({ length: weeks }, () => 0);
      r.cells.forEach((c, i) => { arr[i]! += c.source === "none" ? 0 : c.sets; });
      out.set(m, arr);
    }
  }
  return out;
}
