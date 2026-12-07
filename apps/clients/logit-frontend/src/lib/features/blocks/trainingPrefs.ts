// How you train (Settings › Training, B57) and who changes your sets (Settings › Sets, B45). Training reads
// and writes onboarding's answers (the same goal, days, time and equipment it built your first plan from),
// so a later "build my plan from my goals" has them. Kept per account on this phone.
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import type { DaysPerWeek, PlanEquipment, TrainingGoal } from "@logit/core/domain/starterPlan";

const ANSWERS_KEY = "logit:onboarding:answers";
const SETS_KEY = "logit:blocks:setsSettings";

export type Training = { goal: TrainingGoal | null; days: DaysPerWeek | null; minutes: number; equipment: PlanEquipment };

export function getTraining(): Training {
  let a: Partial<{ goal: TrainingGoal; days: DaysPerWeek; minutes: number; equipment: PlanEquipment }> = {};
  try { a = JSON.parse(getAccountItem(ANSWERS_KEY) ?? "{}"); } catch { /* keep defaults */ }
  return { goal: a.goal ?? null, days: a.days ?? null, minutes: a.minutes ?? 60, equipment: a.equipment ?? "gym" };
}

export function setTraining(patch: Partial<Training>): Training {
  let a: Record<string, unknown> = {};
  try { a = JSON.parse(getAccountItem(ANSWERS_KEY) ?? "{}"); } catch { /* start fresh */ }
  const next = { ...a, ...patch };
  setAccountItem(ANSWERS_KEY, JSON.stringify(next));
  return getTraining();
}

/** "keep": your split's sets every block. "ask": from what worked, you pick at the end of a block (B43).
 * "auto": from what worked, with why and Undo (B56). Unset until you choose: it asks first. */
export type SetsMode = "keep" | "ask" | "auto";
export type SetsSettings = {
  mode: SetsMode;
  /** Chosen (B43's "Do this automatically from now on", or here); until then it asks once. */
  chosen: boolean;
  /** During a block, one week at a time (B30, B44). */
  weekPlan: boolean;
  stalledLift: boolean;
  /** Sets a week per muscle, up or down, per block. */
  maxChange: number;
  /** Squat, bench and deadlift keep their sets. */
  keepMainLifts: boolean;
  /** A week planner plugin instead of LogIt's ("plugin:<id>"), with its choices. */
  weekPlanner?: { id: string; label: string; prefs?: Record<string, unknown> };
};

const DEFAULT_SETS: SetsSettings = { mode: "ask", chosen: false, weekPlan: true, stalledLift: true, maxChange: 2, keepMainLifts: false };

export function getSetsSettings(): SetsSettings {
  try { return { ...DEFAULT_SETS, ...JSON.parse(getAccountItem(SETS_KEY) ?? "{}") }; } catch { return DEFAULT_SETS; }
}

export function setSetsSettings(patch: Partial<SetsSettings>): SetsSettings {
  const next = { ...getSetsSettings(), ...patch };
  setAccountItem(SETS_KEY, JSON.stringify(next));
  return next;
}

/** Squat, bench and deadlift, for "never touch my main lifts". */
export function isMainLift(name: string): boolean {
  return /\b(back )?squat\b|\bbench press\b|\bdeadlift\b/i.test(name) && !/split|goblet|romanian|stiff|single/i.test(name);
}
