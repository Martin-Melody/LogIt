// A coach's program kept as the lifter's own plan, with the coach's numbers: when it ends (decision 8) and when
// they stop coaching (J16). The copy is theirs; the coach's program itself leaves with the coaching.
import { splits } from "$lib/stores/splits.store";
import { saveSplit } from "$lib/usecases/Splits/saveSplit";
import { programWeekToSplit } from "@logit/core/domain/programToSplit";
import { getProgramProgress, type CoachProgram } from "@logit/core/domain/CoachProgram";
import { get } from "svelte/store";
import { activeSplit } from "$lib/stores/activeSplit.store";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { goalsStore } from "$lib/features/goals/goalsStore";

const KEPT = (id: string) => `logit:program-kept:${id}`;

/** Whether this program was already kept as a plan (so it isn't kept twice). */
export const alreadyKept = (programId: string) => !!getAccountItem(KEPT(programId));

/** The week to keep: the one they're on, else the last (an ended program), else the first. Returns its name. */
export async function keepProgramAsPlan(program: CoachProgram, week?: number, opts: { activate?: boolean } = {}): Promise<string> {
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const p = getProgramProgress(program);
  const n = week ?? (p.status === "running" ? p.weekNumber : p.status === "finished" ? weeks.at(-1)?.weekNumber : weeks[0]?.weekNumber);
  const split = programWeekToSplit(program, weeks.find((w) => w.weekNumber === n) ?? weeks[0]);
  await saveSplit(split);
  setAccountItem(KEPT(program.id), "1");
  // When it was kept for them (the coach ended it), it doesn't push aside a plan of their own.
  if (opts.activate !== false || !get(activeSplit)) {
    await splits.setActive(split.id);
    // Its days are the week's goal, as with a starter plan: not "0 of 3" for a 2-day plan (21.74).
    const days = split.days.filter((d) => !d.rest).length;
    if (days > 0) goalsStore.setWeeklyTarget(days);
  }
  return split.name;
}

/** B33: a multi-week program followed as the lifter's own block: week 1 as the split, every week's sets and reps
 * kept on the block, weights from their numbers now. Starts this week. */
export async function followProgramAsBlock(program: CoachProgram): Promise<string> {
  const { programAsBlock } = await import("@logit/core/domain/programToSplit");
  const { newMesocycle } = await import("@logit/core/domain/mesocycle");
  const { saveBlock } = await import("$lib/features/blocks/blocksStore");
  const { split, weeks, cells } = programAsBlock(program);
  await saveSplit(split);
  setAccountItem(KEPT(program.id), "1");
  await splits.setActive(split.id);
  const days = split.days.filter((d) => !d.rest).length;
  if (days > 0) goalsStore.setWeeklyTarget(days);
  const now = Date.now();
  await saveBlock({ ...newMesocycle({ plan: { kind: "split", splitId: split.id }, template: "own", length: weeks.length, endsWith: "ask", startAtMs: now, nowMs: now }), name: program.name, weeks, cells });
  return program.name;
}
