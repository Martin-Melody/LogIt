// Every block compared (B51, B52, B54) and a planner tried on a past block (B53): sets a week per muscle
// against what its main lift did, block by block; where each muscle "works best"; which block gained most per
// training week; and what another planner would have planned with the same split.

import type { Mesocycle } from "./mesocycle";
import { blockMuscles, blockSoFar, type MusclesOf } from "./blockReview";
import { isEasierWeek, weekSets, type WeekType } from "./weekTypes";
import type { MuscleGroup } from "./exercise";
import type { WorkoutSession } from "./workout";

const WEEK = 7 * 86_400_000;

export type BlockColumn = { block: Mesocycle; name: string; running: boolean; trainingWeeks: number };
export type MuscleRow = { muscle: MuscleGroup; lift: string | null; cells: ({ sets: number; changeKg: number | null } | null)[]; bestAround: string };

/** Weeks that count (not easier on purpose) in a block. */
export function trainingWeeks(b: Mesocycle): number {
  return Math.max(1, b.weeks.filter((w) => !isEasierWeek(w ? { kind: w.kind, progression: w.progression } : null)).length);
}

/** "12–14 sets", "around 14", "8+ sets", "No clear pattern" or "Needs 3+ blocks" from finished blocks. */
export function worksBestAround(cells: { sets: number; changeKg: number | null }[]): string {
  const known = cells.filter((c) => c.changeKg != null);
  if (known.length < 3) return "Needs 3+ blocks";
  const best = Math.max(...known.map((c) => c.changeKg!));
  if (known.every((c) => c.changeKg === best)) return "No clear pattern";
  const top = known.filter((c) => c.changeKg! >= best - 1.25).map((c) => c.sets);
  const lo = Math.min(...top), hi = Math.max(...top);
  const rest = known.filter((c) => c.changeKg! < best - 1.25).map((c) => c.sets);
  if (rest.length && rest.every((s) => s < lo)) return `${lo}+ sets`;
  return lo === hi ? `around ${lo}` : `${lo}–${hi} sets`;
}

export function compareBlocks(blocks: Mesocycle[], sessions: readonly WorkoutSession[], musclesOf: MusclesOf, nowMs: number, names?: (b: Mesocycle) => string): {
  columns: BlockColumn[];
  muscles: MuscleRow[];
  lifts: { name: string; byBlock: (number | null)[] }[];
  bestPerWeek: { block: Mesocycle; name: string; kgPerWeek: number } | null;
} {
  const sorted = blocks.filter((b) => b.startedAtMs && !b.deletedAtMs && b.startedAtMs <= nowMs).sort((a, b) => a.startedAtMs! - b.startedAtMs!);
  const columns = sorted.map((b) => ({ block: b, name: names?.(b) ?? b.name ?? "Block", running: b.endedAtMs == null && b.startedAtMs! + b.weeks.length * WEEK > nowMs, trainingWeeks: trainingWeeks(b) }));
  const per = sorted.map((b) => blockMuscles(b, sessions, musclesOf));
  const all = [...new Set(per.flatMap((m) => [...m.keys()]))];
  const muscles: MuscleRow[] = all.map((m) => {
    const cells = per.map((x) => (x.get(m) ? { sets: x.get(m)!.sets, changeKg: x.get(m)!.changeKg } : null));
    const lift = per.map((x) => x.get(m)?.lift).filter(Boolean).at(-1) ?? null;
    const finished = cells.filter((c, i): c is NonNullable<typeof c> => !!c && !columns[i]!.running);
    return { muscle: m, lift, cells, bestAround: worksBestAround(finished) };
  }).sort((a, b) => (b.cells.at(-1)?.sets ?? 0) - (a.cells.at(-1)?.sets ?? 0));
  const so = sorted.map((b) => blockSoFar(b, sessions, 8));
  const liftNames = [...new Set(so.flatMap((s) => s.lifts.map((l) => l.name)))].slice(0, 6);
  const lifts = liftNames.map((n) => ({ name: n, byBlock: so.map((s) => s.lifts.find((l) => l.name === n)?.nowKg ?? null) }));
  let bestPerWeek: { block: Mesocycle; name: string; kgPerWeek: number } | null = null;
  columns.forEach((c, i) => {
    if (c.running) return;
    const gain = so[i]!.lifts.reduce((n, l) => n + Math.max(0, l.changeKg), 0);
    const kg = Math.round((gain / c.trainingWeeks) * 10) / 10;
    if (!bestPerWeek || kg > bestPerWeek.kgPerWeek) bestPerWeek = { block: c.block, name: c.name, kgPerWeek: kg };
  });
  return { columns, muscles, lifts, bestPerWeek };
}

/** One lift's gain per training week in every finished block (B54 "Which block worked best for my bench?"). */
export function liftByBlock(blocks: Mesocycle[], sessions: readonly WorkoutSession[], lift: string, nowMs: number, names?: (b: Mesocycle) => string) {
  const key = lift.trim().toLowerCase();
  return blocks.filter((b) => b.startedAtMs && (b.endedAtMs != null || b.startedAtMs + b.weeks.length * WEEK <= nowMs)).sort((a, b) => a.startedAtMs! - b.startedAtMs!)
    .map((b) => {
      const l = blockSoFar(b, sessions, 50).lifts.find((x) => x.name.trim().toLowerCase() === key);
      const weeks = trainingWeeks(b);
      return { block: b, name: names?.(b) ?? b.name ?? "Block", changeKg: l?.changeKg ?? null, weeks, perWeek: l ? Math.round((l.changeKg / weeks) * 100) / 100 : null };
    });
}

/** Sets a week per muscle, week by week, if these weeks had been run on the same split (B53): the block's
 * normal-week sets, changed by each week's type. */
export function setsUnder(weeks: (WeekType | null)[], base: Map<MuscleGroup, number>): Map<MuscleGroup, number[]> {
  const out = new Map<MuscleGroup, number[]>();
  for (const [m, sets] of base) out.set(m, weeks.map((w) => (w ? Math.max(1, weekSets(w, sets)) : sets)));
  return out;
}

/** A finished block's own weeks, sets a week per muscle (B53 "What you did"). */
export function setsDone(b: Mesocycle, sessions: readonly WorkoutSession[], musclesOf: MusclesOf): Map<MuscleGroup, number> {
  return new Map([...blockMuscles(b, sessions, musclesOf).entries()].map(([m, v]) => [m, v.sets]));
}
