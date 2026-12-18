// The week planner on the phone (B30, B31, B44): each block week's changes are worked out once, at the
// week's start, from last week's sets, then kept on the block (so they stay put, show on Sets this week, and
// can be undone). Off in Settings › Sets, and never in a week that's easier on purpose. A week planner plugin
// picked there plans it instead.
import { getSplit } from "$lib/usecases/Splits/getSplit";
import { listRecentSessions } from "$lib/usecases/listRecentSessions";
import { saveBlock } from "./blocksStore";
import { loadMusclesOf } from "./review";
import { getSetsSettings, isMainLift } from "./trainingPrefs";
import { getWeeklySets } from "@logit/core/usecases/progression/getWeeklySets";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { getAllExerciseProgressStories } from "@logit/core/usecases/progression/getAllExerciseProgressStories";
import { planWeek, setsInWeek, stalledLift, weekLifts, weekPlanFromPlugin, weekPlannerInput } from "@logit/core/domain/weekPlanner";
import { findPlanner, runPlanner } from "./planners";
import { addWeeks } from "@logit/core/domain/time";
import type { BlockToday, Mesocycle } from "@logit/core/domain/mesocycle";


export async function ensureWeekPlan(t: BlockToday): Promise<NonNullable<Mesocycle["weekPlans"]>[number] | null> {
  const b = t.block;
  const settings = getSetsSettings();
  if (!settings.weekPlan || t.status !== "running" || b.plan.kind !== "split" || t.number < 2) return null;
  if (t.type?.progression === "pauses") return null;
  const have = b.weekPlans?.[t.number];
  if (have) return have.undone ? null : have;
  const split = await getSplit(b.plan.splitId).catch(() => null);
  if (!split || !b.startedAtMs) return null;
  const [sessions, musclesOf] = await Promise.all([listRecentSessions(60).catch(() => []), loadMusclesOf()]);
  const lastWeekFrom = addWeeks(t.weekStartMs ?? addWeeks(b.startedAtMs, t.number - 1), -1);
  const last = setsInWeek(sessions, lastWeekFrom, musclesOf);
  if (!last.size) return null;
  // The lifter's own aims (yours, learned or the default), the same ones Sets this week shows.
  const view = await getWeeklySets(getProgressionDeps(), { split, workoutsPerWeek: 0 }).catch(() => null);
  const aims = new Map(view?.rows.map((r) => [r.muscle, r.target]) ?? []);
  const keep = settings.keepMainLifts ? isMainLift : undefined;
  // A week planner plugin, if you picked one (and it's still installed); its answer is checked, and LogIt's
  // planner plans the week when it fails.
  const plugin = await findPlanner("week-planner", settings.weekPlanner?.id).catch(() => null);
  let byPlugin = null;
  if (plugin) {
    const lifts = weekLifts(split, musclesOf, keep);
    const out = await runPlanner(plugin, "planWeek", weekPlannerInput(lifts, last, (m) => aims.get(m), settings.maxChange, { number: t.number, of: t.of }), settings.weekPlanner?.prefs);
    byPlugin = out ? weekPlanFromPlugin(out, lifts, settings.maxChange) : null;
  }
  const plan = byPlugin ?? planWeek(split, last, musclesOf, { aims: (m) => aims.get(m), maxPerMuscle: settings.maxChange, keep });
  const entry = { changes: plan.changes, byKey: plan.byKey, ...(byPlugin && plugin ? { by: plugin.label } : {}) };
  await saveBlock({ ...b, weekPlans: { ...(b.weekPlans ?? {}), [t.number]: entry } });
  return plan.changes.length ? entry : null;
}

/** Undo this week's changes (B30 "Undo this week"). */
export async function undoWeekPlan(b: Mesocycle, week: number): Promise<void> {
  const cur = b.weekPlans?.[week];
  if (!cur) return;
  await saveBlock({ ...b, weekPlans: { ...(b.weekPlans ?? {}), [week]: { ...cur, undone: true } } });
}

/** B44: a lift that's stopped while another for the same muscle moves. Never in an easier week, never twice
 * for a lift in a block, and only when the switch in Settings › Sets is on. */
export async function findStalledLift(t: BlockToday) {
  const b = t.block;
  if (!getSetsSettings().stalledLift || t.status !== "running" || b.plan.kind !== "split" || t.type?.progression === "pauses") return null;
  const split = await getSplit(b.plan.splitId).catch(() => null);
  if (!split) return null;
  const [stories, musclesOf] = await Promise.all([getAllExerciseProgressStories(getProgressionDeps()).catch(() => []), loadMusclesOf()]);
  const asked = new Set([...(b.keptLifts ?? []), ...(b.movedSets ?? []).map((m) => m.from)]);
  const s = stalledLift({ ...split, days: split.days.map((d) => ({ ...d, blocks: d.blocks.filter((x) => !asked.has(`${d.id}|${x.id}`)) })) }, stories, musclesOf);
  return s ? { ...s, splitId: split.id } : null;
}

export async function moveStalledSet(b: Mesocycle, week: number, from: string, to: string): Promise<void> {
  await saveBlock({ ...b, movedSets: [...(b.movedSets ?? []), { from, to, fromWeek: week }] });
}

export async function keepLift(b: Mesocycle, key: string): Promise<void> {
  await saveBlock({ ...b, keptLifts: [...(b.keptLifts ?? []), key] });
}
