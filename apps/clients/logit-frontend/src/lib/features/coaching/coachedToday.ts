import { goto } from "$app/navigation";
import { get } from "svelte/store";
import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
import { goalsStore } from "$lib/features/goals/goalsStore";
import { currentSession } from "$lib/stores/currentSession.store";
import { getCoachProgramRepo, getPlanRepo } from "$lib/data/repoProvider";
import { listRecentSessions } from "$lib/usecases/listRecentSessions";
import { programToday, type ProgramToday } from "@logit/core/domain/programToday";
import { getProgramStartMs, type ProgramDay } from "@logit/core/domain/CoachProgram";
import { localDateIso } from "@logit/core/domain/nutrition";

/** A running program on Home: a coach's, or the lifter's own plan with weeks (docs/plan-editor.md). */
export type RunningProgram = ProgramToday & { own?: boolean };

/** The program that's running now: a coach's leads Home and Start over the client's own plans (decision D2),
 * the one they last trained first; else the lifter's own plan that's started. Null without one. */
export async function coachedToday(nowMs = Date.now()): Promise<RunningProgram | null> {
  const [programs, own, sessions, activeId] = await Promise.all([
    assignedPrograms.refresh(),
    getPlanRepo().listAll().catch(() => []),
    listRecentSessions(30),
    getCoachProgramRepo().getActiveProgramId().catch(() => null),
  ]);
  const running = (list: typeof programs) => list
    .map((p) => programToday(p, sessions, nowMs))
    .filter((t): t is ProgramToday => t !== null)
    .sort((a, b) => Number(b.program.id === activeId) - Number(a.program.id === activeId));
  const coach = running(programs)[0];
  const today: RunningProgram | null = coach ?? (running(own.filter((p) => !p.deletedAtMs && !p.archived))[0] ? { ...running(own.filter((p) => !p.deletedAtMs && !p.archived))[0]!, own: true } : null);
  if (today) followProgramDays(today);
  return today;
}

/** The weekly streak asks for the program's days, once per program, as onboarding does for a starter plan
 * (round 29: a client doing all 2 of their coach's days had no streak against the default 3). After that
 * the lifter's own change stands. */
function followProgramDays(today: ProgramToday) {
  const key = `logit:streakFromProgram:${today.program.id}`;
  try {
    if (today.daysThisWeek < 1 || localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    // From the program's first week, so the weeks already trained on it count against its days.
    const start = getProgramStartMs(today.program);
    if (get(goalsStore).streak.weeklyTarget !== today.daysThisWeek) goalsStore.setWeeklyTarget(today.daysThisWeek, start != null ? localDateIso(new Date(start)) : undefined);
  } catch { /* no storage: keep the target */ }
}

/** Starts a day of the coach's program (or opens the running workout). */
export async function startCoachedDay(coached: ProgramToday, day: ProgramDay, coachId?: string): Promise<void> {
  if (get(currentSession) !== null) return void goto("/session/current");
  const p = coached.program;
  await getCoachProgramRepo().setActiveProgramId(p.id);
  await currentSession.startFromProgramDay(day, { id: p.id, name: p.name, coachId: p.coachId ?? coachId });
  await goto("/session/current");
}
