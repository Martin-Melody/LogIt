import { defaultNutritionGoal, touchGoal, type GoalType, type NutritionGoal } from "../domain/nutrition";
import { addDays, daysBetween } from "../domain/dateIso";

// Goal weight, set where the weight is (round 30, call D). It lives on the nutrition goal, so calorie targets
// follow it, but setting it never needs sex, birth date or height: those are only for the calorie maths and are
// asked for on the nutrition goal when someone wants targets.

/** kg a week: the nutrition goal page's own starting paces, and the most a date can ask for. */
const DEFAULT_RATE: Record<Exclude<GoalType, "maintain">, number> = { lose: 0.5, gain: 0.25 };
const MAX_RATE: Record<Exclude<GoalType, "maintain">, number> = { lose: 1, gain: 0.5 };
const MIN_RATE = 0.1;
/** Closer than this to the goal counts as there: keep it. */
const AT_GOAL_KG = 0.25;

/**
 * The nutrition goal with a new goal weight (null clears it). The direction comes from where it sits against
 * today's weight; the pace from `byIso` when given (kept between 0.1 kg and 1 kg a week, 0.5 when gaining), else
 * the pace already set for that direction, else the default.
 */
export function withGoalWeight(
  goal: NutritionGoal | null,
  targetKg: number | null,
  opts: { currentKg: number | null; byIso?: string | null; todayIso: string },
): NutritionGoal {
  const base: NutritionGoal = goal ?? { ...defaultNutritionGoal(), sexUnset: true };
  if (targetKg == null) return touchGoal({ ...base, targetWeightKg: undefined });
  const cur = opts.currentKg;
  const goalType: GoalType = cur == null ? base.goalType : Math.abs(targetKg - cur) < AT_GOAL_KG ? "maintain" : targetKg < cur ? "lose" : "gain";
  let rate = 0;
  if (goalType !== "maintain") {
    rate = base.goalType === goalType && base.targetRateKgPerWeek > 0 ? base.targetRateKgPerWeek : DEFAULT_RATE[goalType];
    const weeks = opts.byIso ? daysBetween(opts.todayIso, opts.byIso) / 7 : 0;
    if (cur != null && weeks > 0) rate = Math.min(MAX_RATE[goalType], Math.max(MIN_RATE, Math.abs(targetKg - cur) / weeks));
  }
  return touchGoal({ ...base, targetWeightKg: targetKg, goalType, targetRateKgPerWeek: Math.round(rate * 100) / 100 });
}

/** The day the goal weight is reached at the goal's pace ("85 kg by 1 Mar"), or null without a pace. */
export function goalWeightByIso(goal: Pick<NutritionGoal, "targetWeightKg" | "targetRateKgPerWeek"> | null, currentKg: number | null, todayIso: string): string | null {
  if (!goal?.targetWeightKg || currentKg == null || !(goal.targetRateKgPerWeek > 0)) return null;
  return addDays(todayIso, Math.round((Math.abs(goal.targetWeightKg - currentKg) / goal.targetRateKgPerWeek) * 7));
}
