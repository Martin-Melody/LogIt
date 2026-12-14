import { get, type Readable } from "svelte/store";
import { log } from "@logit/core/platform/log";
import { localDateIso } from "@logit/core/domain/nutrition";
import { todayCard } from "@logit/core/domain/todayCard";
import { getInsightAnswers } from "@logit/core/usecases/insights/getInsightAnswers";
import { getAllExerciseProgressStories } from "@logit/core/usecases/progression/getAllExerciseProgressStories";
import { keepShown } from "$lib/data/lastShown";
import { workoutsVersion } from "$lib/data/workouts/sessionCache";
import { onForeground } from "$lib/lifecycle";
import { currentSession } from "$lib/stores/currentSession.store";
import { activeSplit } from "$lib/stores/activeSplit.store";
import { profile } from "$lib/stores/profile.store";
import { lastSyncedAt } from "$lib/sync/syncService";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { getSplitPlan } from "$lib/usecases/Splits/splitRotation";
import { refreshWeekSessions } from "$lib/features/onboarding/weekSessions";
import { planTodayLines } from "$lib/features/home/todayLines";
import { phoneInsightDeps, savedRange } from "$lib/features/insights/insightsDeps";
import { loadWeeklySets } from "$lib/features/progress/weeklySets";
import { activeGoals, goalsStore } from "$lib/features/goals/goalsStore";
import { loadGoalViews } from "$lib/features/goals/goalProgress";
import { loadWeeklyStreak } from "$lib/features/goals/streak";

/**
 * Works the slow screens out in the background when what they show has changed, so opening them
 * shows the new numbers at once (the screens still check again when opened). When: a few seconds
 * after the app starts, after a workout is saved, edited or deleted, after a sync, when goals change,
 * and when the app comes back on a new day. Never during a workout (it saves on every set), and
 * one screen at a time in the phone's quiet moments, so nothing on screen stutters.
 */
const JOBS: [string, () => Promise<unknown>][] = [
  ["today", async () => {
    const split = get(activeSplit);
    if (!split) return;
    await refreshWeekSessions();
    const card = todayCard(getSplitPlan(split), { inProgress: false });
    const day = card.kind === "start" ? card.day : card.kind === "done" || card.kind === "rest" ? card.next?.day : null;
    if (!day) return;
    const nextIso = card.kind === "done" || card.kind === "rest" ? card.next?.dateIso : undefined;
    // 6: the lines the card shows before "and N more" is tapped.
    await planTodayLines(day, { splitId: split.id, dateIso: nextIso ?? localDateIso(), next: !!nextIso, unit: get(profile).weightUnit, shown: 6 });
  }],
  ["insights", async () => {
    const { deps, unit } = await phoneInsightDeps();
    const range = savedRange();
    keepShown("logit:shown:insight-unit", unit);
    keepShown(`logit:shown:insights:${range}`, await getInsightAnswers(deps, { range }));
  }],
  ["progress", async () => keepShown("logit:shown:progress", await getAllExerciseProgressStories(getProgressionDeps()))],
  ["weekly sets", loadWeeklySets],
  ["goals", async () => {
    keepShown("logit:shown:goal-views", await loadGoalViews(activeGoals(get(goalsStore)), get(profile).weightUnit));
    keepShown("logit:shown:streak", await loadWeeklyStreak());
  }],
];

let dirty = false;
let running = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let day = localDateIso();

const quiet = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve(), { timeout: 3000 });
    else setTimeout(resolve, 100);
  });

async function run(): Promise<void> {
  if (running || get(currentSession)) return;
  running = true;
  dirty = false;
  day = localDateIso();
  const t0 = Date.now();
  let done = 0;
  try {
    for (const [name, job] of JOBS) {
      await quiet();
      // A workout started meanwhile: stop, and finish once it's saved.
      if (get(currentSession)) {
        dirty = true;
        break;
      }
      try {
        await job();
        done++;
      } catch (e) {
        log.warn("pregenerate", `Couldn't work out ${name} in the background`, e);
      }
    }
  } finally {
    log.debug("pregenerate", `Worked out ${done} of ${JOBS.length} screens in the background`, { ms: Date.now() - t0 });
    running = false;
    if (dirty && !get(currentSession)) schedule();
  }
}

function schedule(delayMs = 2000): void {
  dirty = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void run();
  }, delayMs);
}

/** Calls `fn` on every change after the store's current value. */
function onChange<T>(store: Readable<T>, fn: (v: T) => void): void {
  let first = true;
  store.subscribe((v) => {
    if (first) first = false;
    else fn(v);
  });
}

let started = false;
export function startPregenerating(): void {
  if (started) return;
  started = true;
  // After startup has settled (Home works out its own card first).
  schedule(5000);
  onChange(workoutsVersion, () => schedule());
  onChange(lastSyncedAt, () => schedule());
  onChange(goalsStore, () => schedule());
  onChange(profile, () => schedule());
  // The workout finished or was thrown away: catch up on what changed during it.
  onChange(currentSession, (s) => {
    if (!s && dirty) schedule();
  });
  // "This week", streaks and ranges move with the date even without new data.
  onForeground(() => {
    if (localDateIso() !== day) schedule(1000);
  });
}
