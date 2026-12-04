import { goto } from "$app/navigation";
import { get } from "svelte/store";
import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
import { goalsStore } from "$lib/features/goals/goalsStore";
import { currentSession } from "$lib/stores/currentSession.store";
import { getCoachProgramRepo } from "$lib/data/repoProvider";
import { listRecentSessions } from "$lib/usecases/listRecentSessions";
import { programToday, type ProgramToday } from "@logit/core/domain/programToday";
import { getProgramStartMs, type ProgramDay } from "@logit/core/domain/CoachProgram";
import { localDateIso } from "@logit/core/domain/nutrition";

/** The coach's program that's running now (decision D2: it leads Home and Start over the
 * client's own split), the one they last trained first; null without one. */
export async function coachedToday(nowMs = Date.now()): Promise<ProgramToday | null> {
  const [programs, sessions, activeId] = await Promise.all([
    assignedPrograms.refresh(),
    listRecentSessions(30),
    getCoachProgramRepo().getActiveProgramId().catch(() => null),
  ]);
  const today = programs
    .map((p) => programToday(p, sessions, nowMs))
    .filter((t): t is ProgramToday => t !== null)
    .sort((a, b) => Number(b.program.id === activeId) - Number(a.program.id === activeId))[0] ?? null;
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
