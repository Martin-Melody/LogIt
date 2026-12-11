import { get } from "svelte/store";
import { getSplitRepo } from "$lib/data/repoProvider";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { goalsStore } from "$lib/features/goals/goalsStore";
import { coachedToday } from "$lib/features/coaching/coachedToday";
import { refreshBlockNow } from "$lib/features/blocks/blocksStore";
import { getWeeklySets, type WeeklySetsView } from "@logit/core/usecases/progression/getWeeklySets";
import { weekTypeLabel } from "@logit/core/domain/weekTypes";
import { keepShown } from "$lib/data/lastShown";

export const WEEKLY_SETS_KEY = "logit:shown:weekly-sets";

/**
 * Sets this week: hard sets per muscle against each muscle's target, then the active split scored
 * against the same targets. Kept for the page (Progress › Sets this week), which also has it worked
 * out in the background after a workout.
 */
export async function loadWeeklySets(): Promise<{ view: WeeklySetsView; splitId: string | null }> {
  const splitId = await getSplitRepo().getActiveSplitId().catch(() => null);
  const split = splitId ? await getSplitRepo().getSplit(splitId) : null;
  // A coach's deload week halves the aims (mock-up B20), so it doesn't read as behind.
  const coached = await coachedToday().catch(() => null);
  // ...and so does the lifter's own block week.
  const bn = await refreshBlockNow().catch(() => null);
  const week = coached?.weekType ? { type: coached.weekType.type, label: coached.weekType.label, number: coached.weekNumber, of: coached.totalWeeks }
    : bn?.status === "running" && bn.type ? { type: bn.type, label: weekTypeLabel(bn.type), number: bn.number, of: bn.of } : null;
  const view = await getWeeklySets(getProgressionDeps(), { split, workoutsPerWeek: get(goalsStore).streak.weeklyTarget, week });
  return keepShown(WEEKLY_SETS_KEY, { view, splitId });
}
