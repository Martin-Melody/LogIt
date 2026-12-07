import { ensureOwnBlocks } from "$lib/features/coaching/programPlugins";
import { weekTypeOf, weekSets, weekWeight, weekReps, sessionWeek } from "@logit/core/domain/weekTypes";
import { withStartingPlace } from "$lib/features/places/sessionPlace";
import { getCoachProgramRepo, getWorkoutRepo } from "$lib/data/repoProvider";
import { dayForWeek, getProgramProgress, getProgramStartMs, PROGRAM_BLOCKS_THIS_APP_RUNS, ruleFor, withHandoffs, type CoachProgram, type ProgramDay } from "@logit/core/domain/CoachProgram";
import { roundEstimates } from "@logit/core/domain/plan";
import { getOwnPlan } from "$lib/features/plans/ownPlans";
import { cellFromSuggestion, estimatesFrom, lastTimeCell, type PlanCell } from "@logit/core/domain/programPlan";
import { getSuggestion } from "@logit/core/usecases/progression/getSuggestion";
import { getProgressionDeps } from "./progressionDeps";
import { activeLastingSwaps, applyLastingSwaps } from "@logit/core/domain/swaps";
import { getBlockDeclaration } from "$lib/plugins/blockPluginStore";
import type { WorkoutSession } from "@logit/core/domain/workout";
import { programDaySession, programWeekSession } from "@logit/core/domain/programDaySession";
import { sourceFromProgramDay } from "@logit/core/domain/sessionHistory";
import { lightenProgramDay } from "@logit/core/domain/lighter";
import { lighterPick, loadLighterTags } from "$lib/features/lighter/lighterBlocks";
import { profile } from "$lib/stores/profile.store";
import { get } from "svelte/store";

/** A plugin rule's numbers for this week (canvas PG8): it runs its plugin here; without it, the
 * same as last time. The rest of the plan is the program's own (programWeekSession). */
async function pluginCells(full: CoachProgram, day: ProgramDay, weekNumber: number, sessions: WorkoutSession[]) {
  const cells = new Map<string, PlanCell | null>();
  for (const b of dayForWeek(day, weekNumber).blocks) {
    if (b.type !== "strength") continue;
    const rule = ruleFor(full, b, weekNumber);
    if (rule.kind !== "plugin") continue;
    const sets = b.sets.filter((s) => s.setType !== "warmup").length || b.sets.length;
    const deps = getProgressionDeps();
    const algorithm = await deps.algorithmRegistry.get(rule.pluginId).catch(() => null);
    // The week's type goes to the plugin (Phase 6.4); one that doesn't handle it gets it applied.
    const wt = weekTypeOf(full.weeks.find((w) => w.weekNumber === weekNumber) ?? {});
    const week = sessionWeek(wt, weekNumber, full.weeks.length || undefined);
    const out = algorithm
      ? await getSuggestion({ id: b.exerciseId, name: b.exerciseName }, deps, undefined, undefined, undefined, algorithm, { week }).catch(() => null)
      : null;
    const cell = cellFromSuggestion(out) ?? lastTimeCell(b.exerciseName, sessions, sets);
    cells.set(b.id, cell && wt && !algorithm?.readsWeekTypes
      ? { ...cell, sets: weekSets(wt, cell.sets), weight: weekWeight(wt, cell.weight), reps: weekReps(wt, cell.reps) }
      : cell);
  }
  return cells;
}
const repo = () => getWorkoutRepo();

async function lastingFor(programId: string) {
  const full = await getCoachProgramRepo().getAssignedProgram(programId);
  return full ? activeLastingSwaps(full, await repo().listAllSessions()) : [];
}

/**
 * Builds and saves the draft session a coach program day starts (see programDaySession).
 * With the program, the session keeps where it came from and the plan, for the history.
 */
export async function startSessionFromProgramDay(
  day: ProgramDay,
  program?: { id: string; name: string; coachId?: string },
): Promise<WorkoutSession> {
  const repo = getWorkoutRepo();
  // Blocks this app can't run (newer ones, or a plugin that isn't installed) are left out;
  // the day's list says so (program data v2). The program's rule plans this week's numbers from
  // their own lifts (canvas PG3/PG4); without a rule, or before it starts, the typed ones.
  // A coach's program, or one of their own plans (which plans its % cells the same way).
  const full = program ? ((await getCoachProgramRepo().getAssignedProgram(program.id).catch(() => null)) ?? (await getOwnPlan(program.id).catch(() => null))) : null;
  // LogIt's own blocks the program uses (the Weight finder) come with it.
  if (full) await ensureOwnBlocks(full).catch(() => {});
  const progress = full ? getProgramProgress(full) : null;
  const weekNumber = progress?.status === "running" ? progress.weekNumber : 1;

  // Their swaps "for the rest of the program" (canvas SW1), unless the coach kept or put them back.
  const lasting = program ? await lastingFor(program.id).catch(() => []) : [];
  const swapped = applyLastingSwaps(day, lasting);
  const runOpts = { appVersion: PROGRAM_BLOCKS_THIS_APP_RUNS, pluginBlock: getBlockDeclaration };
  const built = full && progress?.status === "running"
    ? await (async () => {
        const sessions = await repo.listAllSessions();
        const estimates = estimatesFrom(sessions);
        // A plan going round again with a step (5/3/1): from the max they had when it started, plus the steps.
        const round = progress.round ?? 1;
        const startMs = getProgramStartMs(full) ?? 0;
        const atStart = estimatesFrom(sessions.filter((x) => x.startedAtMs < startMs));
        const now = roundEstimates(full, round, (name) => estimates.get(name.trim().toLowerCase()) ?? null, (name) => atStart.get(name.trim().toLowerCase()) ?? null);
        // The coach's checked numbers from a weight-finding phase win over the raw estimates (6.9).
        const e1rm = withHandoffs(full, now);
        const cells = await pluginCells(full, swapped, weekNumber, sessions).catch(() => new Map<string, PlanCell | null>());
        return programWeekSession(full, swapped, weekNumber, { ...runOpts, e1rm, cells, round });
      })()
    : programDaySession(swapped, runOpts);
  // A coach's program also keeps which coach (whose swap rule applies) and their alternatives.
  // The week goes on the workout, so a deload week's sets read as a deload, not a drop.
  const week = full && progress?.status === "running"
    ? sessionWeek(weekTypeOf(full.weeks.find((w) => w.weekNumber === weekNumber) ?? {}), weekNumber, full.weeks.length || undefined)
    : undefined;
  // A lift in a lighter block (the coach's or their own) at its share, as Home says (round 29).
  const lightened = lightenProgramDay(built, lighterPick(await loadLighterTags(), Date.now(), 100), get(profile).weightUnit);
  const session = withStartingPlace(program ? { ...lightened, source: sourceFromProgramDay(program, day, lightened, week) } : lightened);
  await repo.saveDraftSession(session);
  return session;
}
