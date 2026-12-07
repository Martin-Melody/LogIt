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

/** B33, now one plan editor (docs/plan-editor.md): a multi-week program followed as the lifter's own plan, as
 * written: every week's sets, % loads and "+" sets, weeks in order or on weekdays. Starts today; Home runs it
 * like a coach's program. A coach's program still leads Home while one runs (decision D2). */
export async function followProgramAsBlock(program: CoachProgram): Promise<string> {
  const { getPlanRepo } = await import("$lib/data/repoProvider");
  const { pushPlans } = await import("$lib/sync/syncService");
  const { createId } = await import("@logit/core/domain/ids");
  const now = Date.now();
  const { coachId: _c, sourceProgramId: _s, libraryBase: _l, revertedSwaps: _r, clientStartedAtMs: _t, ...rest } = program;
  const { asOwnPlan } = await import("@logit/core/domain/plan");
  const own = asOwnPlan({
    ...rest,
    id: createId("plan"),
    startMode: "manual" as const,
    clientStartedAtMs: new Date(now).setHours(0, 0, 0, 0),
    createdAtMs: now,
    updatedAtMs: now,
    archived: false,
  });
  await getPlanRepo().save(own);
  void pushPlans();
  setAccountItem(KEPT(program.id), "1");
  const days = new Set(own.weeks[0]?.days.filter((d) => d.blocks.length && !d.rest).map((d) => d.id)).size;
  if (days > 0) goalsStore.setWeeklyTarget(days);
  return program.name;
}
