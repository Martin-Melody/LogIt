import { writable } from "svelte/store";
import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
import { getTrainingGoal, isTrainingGoal, setTrainingGoal } from "$lib/features/onboarding/trainingGoal";
import { getExperience, getKitJson, setKitFromJson } from "$lib/features/kit/kit";
import { apiClient } from "@logit/core/api/client";
import { refreshCoaches } from "$lib/features/coaching/coachCache.svelte";
import { syncApi, type RemoteProfile } from "@logit/core/api/syncApi";
import { checkinSubmissionDto, nutritionRowDto, sessionDto } from "@logit/core/api/syncDtos";
import { coachProgramApi } from "@logit/core/api/coachProgramApi";
import { coachNutritionPlanApi } from "@logit/core/api/coachNutritionPlanApi";
import { coachHabitApi } from "@logit/core/api/coachHabitApi";
import { checkinApi } from "@logit/core/api/checkinApi";
import { messagesApi } from "@logit/core/api/messagesApi";
import { libraryApi } from "@logit/core/api/libraryApi";
import { libraryItemToJson } from "@logit/core/domain/library";
import type { OwnLibraryItem } from "@logit/core/data/libraryRepo";
import { mergeOwnLibrary, replaceCoachLibrary } from "$lib/sync/librarySync";
import {
  getWorkoutRepo,
  getSplitRepo,
  getExerciseRepo,
  getCoachProgramRepo,
  getAuthoredProgramRepo,
  getCheckinRepo,
  getAuthoredCheckinRepo,
  getMessagesRepo,
  getNutritionRepo,
  getCoachNutritionPlanRepo,
  getHabitRepo,
  getAssignedHabitRepo,
  getLibraryRepo,
  getProgressionRepo,
  getTrainingBlockTagRepo, getMesocycleRepo, getPlanRepo,
} from "$lib/data/repoProvider";
import type { TrainingBlockTag } from "@logit/core/domain/trainingBlockTag";
import type { Mesocycle } from "@logit/core/domain/mesocycle";
import type { ExerciseProgressionSettings } from "@logit/core/domain/progression";
import { normalizeRecipe, type ProgressionRecipe } from "@logit/core/domain/progressionRecipe";
import { isNativePlatform } from "$lib/platform/isNative";
import { sessionChangedAtMs, type WorkoutSession } from "@logit/core/domain/workout";
import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
import { parseProgram, type CoachProgram } from "@logit/core/domain/CoachProgram";
import { movesFromJson, type ProgramWeekMove } from "@logit/core/domain/programWeekMoves";
import { coachApi } from "@logit/core/api/coachApi";
import type { CoachNutritionPlan } from "@logit/core/domain/CoachNutritionPlan";
import type { CheckinSchedule, CheckinSubmission } from "@logit/core/domain/Checkin";
import type { CoachMessage } from "@logit/core/domain/CoachMessage";
import type { Exercise } from "@logit/core/domain/exercise";
import type {
  CustomFood,
  DiaryDay,
  FavoriteFood,
  MealTemplate,
  NutritionGoal,
  Recipe,
  WeightEntry,
} from "@logit/core/domain/nutrition";
import { favoriteFoodId } from "@logit/core/domain/nutrition";
import type { Habit, HabitEntry } from "@logit/core/domain/habit";
import type { CoachHabit } from "@logit/core/domain/CoachHabit";
import { enqueue, flush as flushOutbox, outboxSize } from "$lib/sync/outbox";
import { syncStorageKey } from "$lib/sync/syncKeys";
import { singleFlight } from "$lib/sync/singleFlight";
import { log } from "@logit/core/platform/log";
import { readCommunitySetting, writeCommunitySetting } from "@logit/core/plugins/pluginInstalls";

/** A sync step that failed and was skipped. API failures are also logged by the API client
 * with their status and request id; this says which step they broke. */
function syncWarn(step: string, e: unknown): void {
  log.warn("sync", `${step} failed`, e);
}

// ── localStorage keys ────────────────────────────────────────────────────────

const SESSIONS_LAST_PULLED_KEY = "logit:sync:sessionsLastPulledAt";
const SPLITS_LAST_PULLED_KEY = "logit:sync:splitsLastPulledAt";
const EXERCISES_LAST_PULLED_KEY = "logit:sync:exercisesLastPulledAt";
// v2: pulled once more from the start so programs saved before 2026-11-15 learn their coach.
const COACH_PROGRAMS_LAST_PULLED_KEY = "logit:sync:coachProgramsLastPulledAt:v2";
const COACH_NUTRITION_PLANS_LAST_PULLED_KEY = "logit:sync:coachNutritionPlansLastPulledAt";
const CHECKIN_SCHEDULES_LAST_PULLED_KEY = "logit:sync:checkinSchedulesLastPulledAt";
const CHECKIN_SUBMISSIONS_LAST_PULLED_KEY = "logit:sync:checkinSubmissionsLastPulledAt";
const MESSAGES_LAST_PULLED_KEY = "logit:sync:messagesLastPulledAt";
const PROFILE_UPDATED_AT_KEY = "logit:sync:profileUpdatedAtMs";
const NUTRITION_DAYS_LAST_PULLED_KEY = "logit:sync:nutritionDaysLastPulledAt";
const CUSTOM_FOODS_LAST_PULLED_KEY = "logit:sync:customFoodsLastPulledAt";
const RECIPES_LAST_PULLED_KEY = "logit:sync:recipesLastPulledAt";
const FAVORITES_LAST_PULLED_KEY = "logit:sync:favoritesLastPulledAt";
const MEAL_TEMPLATES_LAST_PULLED_KEY = "logit:sync:mealTemplatesLastPulledAt";
const EXERCISE_SETTINGS_LAST_PULLED_KEY = "logit:sync:exerciseSettingsLastPulledAt";
const TRAINING_BLOCKS_LAST_PULLED_KEY = "logit:sync:trainingBlocksLastPulledAt";
const BLOCKS_LAST_PULLED_KEY = "logit:sync:blocksLastPulledAt";
const PLANS_LAST_PULLED_KEY = "logit:sync:plansLastPulledAt";
const PROGRESSION_RECIPES_LAST_PULLED_KEY = "logit:sync:progressionRecipesLastPulledAt";
const WEIGHT_ENTRIES_LAST_PULLED_KEY = "logit:sync:weightEntriesLastPulledAt";
const HABITS_LAST_PULLED_KEY = "logit:sync:habitsLastPulledAt";
const HABIT_ENTRIES_LAST_PULLED_KEY = "logit:sync:habitEntriesLastPulledAt";
const COACH_HABITS_LAST_PULLED_KEY = "logit:sync:coachHabitsLastPulledAt";

// Every key below is per profile on the phone; see syncStorageKey.
function getTimestamp(key: string): number {
  try { return parseInt(localStorage.getItem(syncStorageKey(key)) ?? "0", 10) || 0; } catch { return 0; }
}
function setTimestamp(key: string, ms: number): void {
  try { localStorage.setItem(syncStorageKey(key), String(ms)); } catch (e) { syncWarn("setTimestamp", e); }
}

// ── Last synced ───────────────────────────────────────────────────────────────

const LAST_SYNCED_AT_KEY = "logit:sync:lastSyncedAt";

function getLastSyncedAtMs(): number {
  return getTimestamp(LAST_SYNCED_AT_KEY);
}

/** Reactive store — updates whenever a full sync completes, and on a profile switch. */
export const lastSyncedAt = writable(getLastSyncedAtMs());

/** Re-read the active profile's last-synced time (call after the active profile changes). */
export function reloadLastSyncedAt(): void {
  lastSyncedAt.set(getLastSyncedAtMs());
  firstDownloadAt.set(getFirstDownloadAtMs());
  lastSyncFailed.set(false);
}

// ── First download, and whether a sync is running ────────────────────────────
// Lets Home and Nutrition say "getting your training…" instead of showing empty states on a
// phone that has just signed in and hasn't got the account's data yet (firstDownload.ts).

const FIRST_DOWNLOAD_KEY = "logit:sync:firstDownloadAt";
/** The pulls that fill Home and Nutrition. The first download is done once all of them have
 * answered; an unrelated pull failing (say, the coach library) doesn't hold it up. */
const FIRST_DOWNLOAD_PULLS = ["sessions", "splits", "profile", "nutrition"];

function getFirstDownloadAtMs(): number {
  // A complete sync from before this was tracked counts too.
  return getTimestamp(FIRST_DOWNLOAD_KEY) || getLastSyncedAtMs();
}

function markFirstDownload(): void {
  const now = Date.now();
  setTimestamp(FIRST_DOWNLOAD_KEY, now);
  firstDownloadAt.set(now);
}

/** When this profile first got its data from the server on this phone; 0 = not yet. */
export const firstDownloadAt = writable(getFirstDownloadAtMs());
/** A sync is running (sign-in, the 5-minute timer, coming back to the app, Settings). */
export const syncRunning = writable(false);
/** The last sync couldn't get the data Home and Nutrition show (offline, server down). */
export const lastSyncFailed = writable(false);

// ── Sessions ─────────────────────────────────────────────────────────────────

export function pushSession(session: WorkoutSession): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = sessionDto(session);
  syncApi.pushSessions([dto]).catch(() => enqueue({ type: "session", dto }));
}

export function pushDeletedSession(id: string): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { id, startedAtMs: 0, dataJson: null, deletedAtMs: Date.now() };
  syncApi.pushSessions([dto]).catch(() => enqueue({ type: "session", dto }));
}

/** Many at once (an import, an undo), 50 to a request; a failed batch waits in the outbox. */
export function pushSessions(sessions: WorkoutSession[], deleted = false): void {
  if (!apiClient.isAuthenticated()) return;
  const now = Date.now();
  const dtos = sessions.map((s) => (deleted ? { id: s.id, startedAtMs: 0, dataJson: null, deletedAtMs: now } : sessionDto(s)));
  for (let i = 0; i < dtos.length; i += 50) {
    const batch = dtos.slice(i, i + 50);
    syncApi.pushSessions(batch).catch(() => batch.forEach((dto) => enqueue({ type: "session", dto })));
  }
}

export async function pushAllSessions(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getWorkoutRepo();
    const all = await repo.listAllSessions();
    if (all.length === 0) return;
    const remote = all.map((s) => ({ id: s.id, startedAtMs: s.startedAtMs, dataJson: JSON.stringify(s) }));
    await syncApi.pushSessions(remote);
  } catch (e) { syncWarn("pushAllSessions", e); }
}

/** Returns false when the pull itself failed (network/auth rejection) — syncAll() uses this
 * to decide whether it's honest to report the sync as having succeeded. A per-item merge
 * hiccup below is not a pull failure and stays non-fatal. */
export async function pullAndMergeSessions(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(SESSIONS_LAST_PULLED_KEY);
    const { sessions: remote } = await syncApi.pullSessions(since);

    if (remote.length === 0) return true;

    const repo = getWorkoutRepo();
    const existing = new Map((await repo.listAllSessions()).map((s) => [s.id, s]));

    for (const entry of remote) {
      if (entry.deletedAtMs) {
        if (existing.has(entry.id)) await repo.deleteSession(entry.id).catch((e) => syncWarn("pullAndMergeSessions", e));
        continue;
      }
      try {
        const session: WorkoutSession = JSON.parse(entry.dataJson!);
        // Changed on another device (a corrected set): the newer copy wins. Before, a session
        // already on this phone was skipped, so edits never moved between devices.
        const mine = existing.get(entry.id);
        if (mine && sessionChangedAtMs(session) <= sessionChangedAtMs(mine)) continue;
        await repo.saveSession(session);
      } catch (e) { syncWarn("pullAndMergeSessions", e); }
    }

    setTimestamp(SESSIONS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeSessions", e);
    return false;
  }
}

// ── Splits ────────────────────────────────────────────────────────────────────

export function pushSplit(split: WorkoutSplit): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { id: split.id, updatedAtMs: split.updatedAtMs, dataJson: JSON.stringify(split) };
  syncApi.pushSplits([dto]).catch(() => enqueue({ type: "split", dto }));
}

export function pushDeletedSplit(id: string): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { id, updatedAtMs: 0, dataJson: null, deletedAtMs: Date.now() };
  syncApi.pushSplits([dto]).catch(() => enqueue({ type: "split", dto }));
}

export async function pushAllSplits(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getSplitRepo();
    // getListSplits() is a lightweight index for list screens — it returns each day with
    // blocks hardcoded to [] rather than querying planned_blocks, deliberately, to avoid
    // loading full split data just to show a day count (see its own comment in
    // splitRepo.sqlite.ts). Pushing that stub straight to JSON — as this function used to —
    // wipes every day's exercises server-side on every single login, since pushAllLocalData()
    // runs this unconditionally. exportData.ts already does this correctly: use the list only
    // for the id, then getSplit(id) for the real, fully-populated object.
    const stubs = await repo.getListSplits({ limit: 500, includeArchived: true });
    if (stubs.length === 0) return;
    const full = await Promise.all(stubs.map((s) => repo.getSplit(s.id)));
    const remote = full
      .filter((s): s is NonNullable<typeof s> => s !== null)
      .map((s) => ({ id: s.id, updatedAtMs: s.updatedAtMs, dataJson: JSON.stringify(s) }));
    await syncApi.pushSplits(remote);
  } catch (e) { syncWarn("pushAllSplits", e); }
}

export async function pullAndMergeSplits(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(SPLITS_LAST_PULLED_KEY);
    const { splits: remote } = await syncApi.pullSplits(since);

    if (remote.length === 0) return true;

    const repo = getSplitRepo();
    const existing = await repo.getListSplits({ limit: 1000, includeArchived: true });
    const localMap = new Map(existing.map((s) => [s.id, s.updatedAtMs]));

    for (const entry of remote) {
      if (entry.deletedAtMs) {
        if (localMap.has(entry.id)) await repo.deleteSplit(entry.id).catch((e) => syncWarn("pullAndMergeSplits", e));
        continue;
      }
      const localUpdatedAtMs = localMap.get(entry.id) ?? -1;
      if (entry.updatedAtMs <= localUpdatedAtMs) continue;
      try {
        const split: WorkoutSplit = JSON.parse(entry.dataJson!);
        await repo.saveSplit(split);
      } catch (e) { syncWarn("pullAndMergeSplits", e); }
    }

    setTimestamp(SPLITS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeSplits", e);
    return false;
  }
}

// ── Exercises and the rest of your library ──────────────────────────────────
// Your own strength exercises, cardio activities and mobility drills all sync through
// /sync/exercises; cardio and mobility rows carry a "kind" in their JSON.

export function pushExercise(exercise: Exercise): void {
  if (!apiClient.isAuthenticated()) return;
  if (exercise.isCore) return;
  // Exercise-pack items are re-installable plugin content, not user data.
  if (exercise.id.startsWith("pack:")) return;
  const dto = { id: exercise.id, createdAtMs: exercise.createdAtMs, dataJson: libraryItemToJson({ kind: "strength", item: exercise }) };
  syncApi.pushExercises([dto]).catch(() => enqueue({ type: "exercise", dto }));
}

export function pushDeletedExercise(id: string): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { id, createdAtMs: 0, dataJson: null, deletedAtMs: Date.now() };
  syncApi.pushExercises([dto]).catch(() => enqueue({ type: "exercise", dto }));
}

/** Your own cardio activity or mobility drill. */
export function pushLibraryItem(entry: OwnLibraryItem): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { id: entry.item.id, createdAtMs: entry.item.createdAtMs ?? 0, dataJson: libraryItemToJson(entry) };
  syncApi.pushExercises([dto]).catch(() => enqueue({ type: "exercise", dto }));
}

export const pushDeletedLibraryItem = pushDeletedExercise;

export async function pushAllExercises(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getExerciseRepo();
    const mine = await repo.list({ filter: "mine", limit: 1000 });
    const remote = mine
      .filter((e) => !e.id.startsWith("pack:"))
      .map((e) => ({ id: e.id, createdAtMs: e.createdAtMs, dataJson: libraryItemToJson({ kind: "strength", item: e }) }));
    for (const entry of await getLibraryRepo().listOwn()) {
      remote.push({ id: entry.item.id, createdAtMs: entry.item.createdAtMs ?? 0, dataJson: libraryItemToJson(entry) });
    }
    if (remote.length === 0) return;
    await syncApi.pushExercises(remote);
  } catch (e) { syncWarn("pushAllExercises", e); }
}

export async function pullAndMergeExercises(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const since = getTimestamp(EXERCISES_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { exercises: remote } = await syncApi.pullLibrary(since);

    if (remote.length > 0) {
      await mergeOwnLibrary(remote, getExerciseRepo(), getLibraryRepo(), (e) => syncWarn("pullAndMergeExercises", e));
    }

    // Before the request went out, so an edit made during it isn't skipped next time.
    setTimestamp(EXERCISES_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeExercises", e);
    return false;
  }
}

// ── How each exercise progresses ─────────────────────────────────────────────

function exerciseSettingDto(s: ExerciseProgressionSettings) {
  return {
    id: s.key,
    createdAtMs: s.createdAtMs,
    updatedAtMs: s.updatedAtMs,
    dataJson: s.deletedAtMs ? null : JSON.stringify(s),
    deletedAtMs: s.deletedAtMs ?? null,
  };
}

export function pushExerciseSetting(s: ExerciseProgressionSettings): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = exerciseSettingDto(s);
  syncApi.pushExerciseSettings([dto]).catch(() => enqueue({ type: "exerciseSetting", dto }));
}

export async function pushAllExerciseSettings(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const rows = (await getProgressionRepo().listExerciseSettings?.()) ?? [];
    if (rows.length) await syncApi.pushExerciseSettings(rows.map(exerciseSettingDto));
  } catch (e) { syncWarn("pushAllExerciseSettings", e); }
}

export async function pullAndMergeExerciseSettings(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getProgressionRepo();
  if (!repo.saveExerciseSettings || !repo.getExerciseSettings) return true;
  try {
    const since = getTimestamp(EXERCISE_SETTINGS_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { settings } = await syncApi.pullExerciseSettings(since);
    for (const r of settings) {
      const local = await repo.getExerciseSettings(r.id);
      if (local && local.updatedAtMs >= r.updatedAtMs) continue;
      try {
        const row: ExerciseProgressionSettings = r.deletedAtMs || !r.dataJson
          ? { key: r.id, exerciseName: local?.exerciseName ?? r.id, createdAtMs: r.createdAtMs, updatedAtMs: r.updatedAtMs, deletedAtMs: r.deletedAtMs ?? r.updatedAtMs }
          : (JSON.parse(r.dataJson) as ExerciseProgressionSettings);
        await repo.saveExerciseSettings(row);
      } catch (e) { syncWarn("pullAndMergeExerciseSettings", e); }
    }
    setTimestamp(EXERCISE_SETTINGS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeExerciseSettings", e);
    return false;
  }
}

// ── Training blocks (lighter for a while) ────────────────────────────────────

function blockDto(t: TrainingBlockTag) {
  return { id: t.id, createdAtMs: t.createdAtMs, updatedAtMs: t.updatedAtMs ?? t.createdAtMs, dataJson: JSON.stringify(t), deletedAtMs: null };
}

/** Every local block, and tombstones for `deletedIds`. A coach's blocks go too; the server leaves them as the coach set them.
 * shortcut: a delete that fails to push isn't retried (the block comes back on the next pull); add an outbox entry if that bites. */
export async function pushTrainingBlocks(deletedIds: string[] = []): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const tags = (await getTrainingBlockTagRepo().listAll?.()) ?? [];
    const now = Date.now();
    const rows = [...tags.map(blockDto), ...deletedIds.map((id) => ({ id, createdAtMs: now, updatedAtMs: now, dataJson: null, deletedAtMs: now }))];
    if (rows.length) await syncApi.pushTrainingBlocks(rows as Parameters<typeof syncApi.pushTrainingBlocks>[0]);
  } catch (e) { syncWarn("pushTrainingBlocks", e); }
}

/** Blocks from the server (another phone's, or a coach's), newest wins. */
export async function pullAndMergeTrainingBlocks(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getTrainingBlockTagRepo();
  if (!repo.listAll) return true;
  try {
    const since = getTimestamp(TRAINING_BLOCKS_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { blocks } = await syncApi.pullTrainingBlocks(since);
    if (blocks.length) {
      const local = new Map((await repo.listAll()).map((t) => [t.id, t]));
      for (const r of blocks) {
        try {
          if (r.deletedAtMs || !r.dataJson) { if (local.has(r.id)) await repo.delete(r.id); continue; }
          const tag = JSON.parse(r.dataJson) as TrainingBlockTag;
          const mine = local.get(r.id);
          if (mine && (mine.updatedAtMs ?? mine.createdAtMs) >= r.updatedAtMs) continue;
          await (mine ? repo.update(tag) : repo.create(tag));
        } catch (e) { syncWarn("pullAndMergeTrainingBlocks", e); }
      }
      void import("$lib/features/lighter/lighterBlocks").then((m) => m.loadLighterTags(true));
    }
    setTimestamp(TRAINING_BLOCKS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeTrainingBlocks", e);
    return false;
  }
}

// ── Blocks (the lifter's own, Mesocycle) ─────────────────────────────────────

/** Every local block; a deleted one goes as a tombstone (deletedAtMs). */
// One push at a time: saves in a row (a season's four blocks) each push, and two pushes inserting the same new
// block at once made the server refuse the second, losing the blocks only it carried.
let blocksPush: Promise<void> = Promise.resolve();
export function pushBlocks(): Promise<void> {
  blocksPush = blocksPush.then(pushBlocksNow, pushBlocksNow);
  return blocksPush;
}

async function pushBlocksNow(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const blocks = await getMesocycleRepo().listAll();
    if (blocks.length) await syncApi.pushBlocks(blocks.map((b) => ({ id: b.id, createdAtMs: b.createdAtMs, updatedAtMs: b.updatedAtMs, dataJson: b.deletedAtMs ? null : JSON.stringify(b), deletedAtMs: b.deletedAtMs ?? null })) as Parameters<typeof syncApi.pushBlocks>[0]);
  } catch (e) { syncWarn("pushBlocks", e); }
}

/** Blocks from the server (another phone's, or the web), newest wins. */
export async function pullAndMergeBlocks(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getMesocycleRepo();
  try {
    const since = getTimestamp(BLOCKS_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { blocks } = await syncApi.pullBlocks(since);
    if (blocks.length) {
      const local = new Map((await repo.listAll()).map((b) => [b.id, b]));
      for (const r of blocks) {
        try {
          if (r.deletedAtMs || !r.dataJson) { if (local.has(r.id)) await repo.remove(r.id); continue; }
          const b = JSON.parse(r.dataJson) as Mesocycle;
          const mine = local.get(r.id);
          if (mine && mine.updatedAtMs >= r.updatedAtMs) continue;
          await repo.save(b);
        } catch (e) { syncWarn("pullAndMergeBlocks", e); }
      }
      void import("$lib/features/blocks/blocksStore").then((m) => m.loadBlocks(true));
    }
    setTimestamp(BLOCKS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeBlocks", e);
    return false;
  }
}

// ── Plans (the lifter's own, with weeks or per-set cells) ────────────────────

let plansPush: Promise<void> = Promise.resolve();
/** Every local plan; a deleted one goes as a tombstone. One push at a time, like blocks. */
export function pushPlans(): Promise<void> {
  plansPush = plansPush.then(pushPlansNow, pushPlansNow);
  return plansPush;
}

async function pushPlansNow(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const plans = await getPlanRepo().listAll();
    if (plans.length) await syncApi.pushPlans(plans.map((p) => ({ id: p.id, createdAtMs: p.createdAtMs, updatedAtMs: p.updatedAtMs, dataJson: p.deletedAtMs ? null : JSON.stringify(p), deletedAtMs: p.deletedAtMs ?? null })) as Parameters<typeof syncApi.pushPlans>[0]);
  } catch (e) { syncWarn("pushPlans", e); }
}

/** Plans from the server (another phone's, or the web), newest wins. */
export async function pullAndMergePlans(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getPlanRepo();
  try {
    const since = getTimestamp(PLANS_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { plans } = await syncApi.pullPlans(since);
    if (plans.length) {
      const local = new Map((await repo.listAll()).map((p) => [p.id, p]));
      for (const r of plans) {
        try {
          if (r.deletedAtMs || !r.dataJson) { if (local.has(r.id)) await repo.remove(r.id); continue; }
          const mine = local.get(r.id);
          if (mine && mine.updatedAtMs >= r.updatedAtMs) continue;
          await repo.save(JSON.parse(r.dataJson));
        } catch (e) { syncWarn("pullAndMergePlans", e); }
      }
    }
    setTimestamp(PLANS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergePlans", e);
    return false;
  }
}

// ── Algorithms built from blocks ─────────────────────────────────────────────

function recipeDto(r: ProgressionRecipe) {
  return { id: r.id, createdAtMs: r.createdAtMs, updatedAtMs: r.updatedAtMs, dataJson: r.deletedAtMs ? null : JSON.stringify(r), deletedAtMs: r.deletedAtMs ?? null };
}

export function pushProgressionRecipe(r: ProgressionRecipe): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = recipeDto(r);
  syncApi.pushProgressionRecipes([dto]).catch(() => enqueue({ type: "progressionRecipe", dto }));
}

export async function pushAllProgressionRecipes(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const rows = (await getProgressionRepo().listRecipes?.()) ?? [];
    if (rows.length) await syncApi.pushProgressionRecipes(rows.map(recipeDto));
  } catch (e) { syncWarn("pushAllProgressionRecipes", e); }
}

export async function pullAndMergeProgressionRecipes(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getProgressionRepo();
  if (!repo.saveRecipe || !repo.listRecipes) return true;
  try {
    const since = getTimestamp(PROGRESSION_RECIPES_LAST_PULLED_KEY);
    const startedAt = Date.now();
    const { recipes } = await syncApi.pullProgressionRecipes(since);
    const local = new Map((await repo.listRecipes()).map((r) => [r.id, r]));
    for (const r of recipes) {
      const mine = local.get(r.id);
      if (mine && mine.updatedAtMs >= r.updatedAtMs) continue;
      try {
        const row = r.deletedAtMs || !r.dataJson
          ? normalizeRecipe({ ...(mine ?? {}), id: r.id, createdAtMs: r.createdAtMs, updatedAtMs: r.updatedAtMs, deletedAtMs: r.deletedAtMs ?? r.updatedAtMs })
          : normalizeRecipe(JSON.parse(r.dataJson) as ProgressionRecipe);
        await repo.saveRecipe(row);
      } catch (e) { syncWarn("pullAndMergeProgressionRecipes", e); }
    }
    setTimestamp(PROGRESSION_RECIPES_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeProgressionRecipes", e);
    return false;
  }
}

/** What your coaches share with you. Fetched whole each time; any tier can be coached. */
export async function pullCoachLibrary(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const { items } = await libraryApi.getShared();
    await replaceCoachLibrary(items, getLibraryRepo());
    return true;
  } catch (e) {
    syncWarn("pullCoachLibrary", e);
    return false;
  }
}

// ── Coach programs (read-only mirror) ─────────────────────────────────────────

/**
 * What a coach assigned is only sent while the coaching is active, and nothing is sent when it
 * ends (the client stops, or the coach removes them), so a pull of changes can't tell the phone
 * to drop it. The coach pulls fetch the whole (small) list and drop what isn't in it any more.
 */
export async function dropUnassigned(local: { id: string }[], assigned: string[], remove: (id: string) => Promise<void>, where: string): Promise<void> {
  const keep = new Set(assigned);
  for (const x of local) if (!keep.has(x.id)) await remove(x.id).catch((e) => syncWarn(where, e));
}

/** Coaching ended (the coach ended it, or it ran out): their program would leave with it, but the coach and
 * the email both say it stays (J16). The one they were on is kept as their own plan, once; a program a coach
 * merely took back while coaching carries on is not. */
async function keepWhenCoachingEnded(local: CoachProgram[], stillAssigned: Set<string>): Promise<void> {
  const going = local.filter((p) => !stillAssigned.has(p.id) && !p.archived && p.coachId);
  if (!going.length) return;
  const coaches = await coachApi.listCoaches().catch(() => null);
  if (!coaches) return;
  const active = new Set(coaches.map((c) => c.coach.id));
  const { keepProgramAsPlan, alreadyKept } = await import("$lib/features/coaching/keepProgram");
  const byCoach = new Map<string, CoachProgram>();
  for (const p of going) {
    if (active.has(p.coachId!) || alreadyKept(p.id)) continue;
    const prev = byCoach.get(p.coachId!);
    if (!prev || p.updatedAtMs > prev.updatedAtMs) byCoach.set(p.coachId!, p);
  }
  for (const p of byCoach.values()) await keepProgramAsPlan(p, undefined, { activate: false }).catch((e) => syncWarn("keepWhenCoachingEnded", e));
}

/** Pull programs a coach has assigned to this account into the local read-only mirror.
 * One-directional: the user never edits these, so there's no push counterpart here. */
export async function pullAndMergeCoachPrograms(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    // The whole list every time: see dropUnassigned.
    const remote = await coachProgramApi.pullAssigned(0);
    const repo = getCoachProgramRepo();
    await keepWhenCoachingEnded(await repo.listAssignedPrograms(), new Set(remote.filter((e) => !e.deletedAtMs && e.dataJson).map((e) => e.programId)));
    await dropUnassigned(await repo.listAssignedPrograms(), remote.filter((e) => !e.deletedAtMs && e.dataJson).map((e) => e.programId), (id) => repo.removeFromRemote(id), "pullAndMergeCoachPrograms");
    for (const entry of remote) {
      if (entry.deletedAtMs || !entry.dataJson) {
        await repo.removeFromRemote(entry.programId).catch((e) => syncWarn("pullAndMergeCoachPrograms", e));
        continue;
      }
      try {
        const program = parseProgram(entry.dataJson);
        const existing = await repo.getAssignedProgram(program.id);
        // The client's Start lives outside the coach's data. Keep a local start the server
        // hasn't confirmed yet (it's queued in the outbox) rather than wiping it.
        const clientStartedAtMs = entry.startedAtMs ?? existing?.clientStartedAtMs;
        // The coach is the sole writer of everything else, so last-write-wins on updatedAtMs.
        // A newer start alone (from the client's other device) also counts as a change.
        const coachChanged = !existing || program.updatedAtMs > existing.updatedAtMs;
        const startChanged = existing?.clientStartedAtMs !== clientStartedAtMs;
        // Their moves and skips too (also outside the coach's data): the server's list is the truth (the
        // outbox is flushed before a pull, so a queued change has gone up by now).
        const clientWeekMoves = movesFromJson(entry.weekMovesJson);
        const movesChanged = JSON.stringify(existing?.clientWeekMoves ?? []) !== JSON.stringify(clientWeekMoves);
        // Whose program it is (for their swap rule) also lives outside the coach's data.
        const coachId = entry.coachId ?? existing?.coachId;
        const coachIdChanged = existing?.coachId !== coachId;
        if (!coachChanged && !startChanged && !coachIdChanged && !movesChanged) continue;
        const base = coachChanged ? program : existing!;
        await repo.upsertFromRemote({ ...base, clientStartedAtMs: clientStartedAtMs ?? undefined, clientWeekMoves: clientWeekMoves.length ? clientWeekMoves : undefined, coachId: coachId ?? undefined });
      } catch (e) { syncWarn("pullAndMergeCoachPrograms", e); }
    }

    setTimestamp(COACH_PROGRAMS_LAST_PULLED_KEY, Date.now());
    // Screens already open (Home right after signing in) show what came in, without a reload.
    void assignedPrograms.refresh();
    return true;
  } catch (e) {
    syncWarn("pullAndMergeCoachPrograms", e);
    return false;
  }
}

/** Just got a coach: pull who they are and the program they sent, so Home and My coach show week 1 at once. */
export async function pullAfterJoin(): Promise<void> {
  await Promise.all([refreshCoaches().catch(() => false), pullAndMergeCoachPrograms().catch(() => false)]);
}

/** Send the client's Start for an assigned program, queueing it if offline. The server keeps
 * the first start it sees and replies with it; that value is saved locally. */
export function pushProgramStart(programId: string, startedAtMs: number): void {
  if (!apiClient.isAuthenticated()) return;
  coachProgramApi
    .startAssigned(programId, startedAtMs)
    .then(async (res) => {
      if (res.startedAtMs === startedAtMs) return;
      const repo = getCoachProgramRepo();
      const program = await repo.getAssignedProgram(programId);
      if (program) await repo.upsertFromRemote({ ...program, clientStartedAtMs: res.startedAtMs });
    })
    .catch(() => enqueue({ type: "programStart", dto: { programId, startedAtMs } }));
}

/** Send the client's moves and skips of an assigned program's days (the whole list), queueing it if offline. */
export function pushProgramMoves(programId: string, moves: ProgramWeekMove[]): void {
  if (!apiClient.isAuthenticated()) return;
  coachProgramApi.setMoves(programId, moves).catch(() => enqueue({ type: "programMoves", dto: { programId, moves } }));
}

/** Pull the nutrition plan(s) a coach has assigned into the local read-only mirror. */
export async function pullAndMergeCoachNutritionPlan(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const remote = await coachNutritionPlanApi.pullAssigned(0);
    const repo = getCoachNutritionPlanRepo();
    await dropUnassigned(await repo.listAssignedPlans(), remote.filter((e) => !e.deletedAtMs && e.dataJson).map((e) => e.planId), (id) => repo.removeFromRemote(id), "pullAndMergeCoachNutritionPlan");
    for (const entry of remote) {
      if (entry.deletedAtMs || !entry.dataJson) {
        await repo.removeFromRemote(entry.planId).catch((e) => syncWarn("pullAndMergeCoachNutritionPlan", e));
        continue;
      }
      try {
        await repo.upsertFromRemote(JSON.parse(entry.dataJson) as CoachNutritionPlan);
      } catch (e) { syncWarn("pullAndMergeCoachNutritionPlan", e); }
    }
    setTimestamp(COACH_NUTRITION_PLANS_LAST_PULLED_KEY, Date.now());
    return true;
  } catch (e) {
    syncWarn("pullAndMergeCoachNutritionPlan", e);
    return false;
  }
}

// ── Coach programs (authoring — push) ────────────────────────────────────────

/** Push one authored program to the server, queueing it for retry if offline. Called by the
 * saveAuthoredProgram / deleteAuthoredProgram usecases, mirroring pushSplit. */
export function pushCoachProgram(
  program: CoachProgram,
  recipientUsername: string | null,
  deleted = false,
): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = {
    programId: program.id,
    dataJson: deleted ? "" : JSON.stringify(program),
    updatedAtMs: program.updatedAtMs,
    recipientUsername: recipientUsername ?? undefined,
    deletedAtMs: deleted ? Date.now() : undefined,
  };
  coachProgramApi.upsert(dto).catch(() => enqueue({ type: "coachProgram", dto }));
}

/** Re-push every locally authored program — call once when sync newly becomes available
 * (login/register), same rationale as pushAllLocalData. */
export async function pushAllAuthoredPrograms(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const rows = await getAuthoredProgramRepo().listForPush();
    for (const { program, recipientUsername } of rows) {
      await coachProgramApi
        .upsert({
          programId: program.id,
          dataJson: JSON.stringify(program),
          updatedAtMs: program.updatedAtMs,
          recipientUsername: recipientUsername ?? undefined,
        })
        .catch((e) => syncWarn("pushAllAuthoredPrograms", e));
    }
  } catch (e) { syncWarn("pushAllAuthoredPrograms", e); }
}

// ── Check-ins ────────────────────────────────────────────────────────────────

/** Pull coach check-in schedules into the local read-only mirror (like coach programs). */
export async function pullAndMergeCheckinSchedules(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const remote = await checkinApi.pullAssigned(0);
    const repo = getCheckinRepo();
    await dropUnassigned(await repo.listAssignedSchedules(), remote.filter((e) => !e.deletedAtMs && e.dataJson).map((e) => e.scheduleId), (id) => repo.removeScheduleFromRemote(id), "pullAndMergeCheckinSchedules");
    for (const entry of remote) {
      if (entry.deletedAtMs || !entry.dataJson) {
        await repo.removeScheduleFromRemote(entry.scheduleId).catch((e) => syncWarn("pullAndMergeCheckinSchedules", e));
        continue;
      }
      try {
        const schedule = JSON.parse(entry.dataJson) as CheckinSchedule;
        const existing = await repo.getAssignedSchedule(schedule.id);
        if (existing && existing.updatedAtMs >= schedule.updatedAtMs) continue;
        await repo.upsertScheduleFromRemote(schedule);
      } catch (e) { syncWarn("pullAndMergeCheckinSchedules", e); }
    }
    setTimestamp(CHECKIN_SCHEDULES_LAST_PULLED_KEY, Date.now());
    return true;
  } catch (e) {
    syncWarn("pullAndMergeCheckinSchedules", e);
    return false;
  }
}

/** Pull this account's own check-in submissions back (multi-device), like sessions. */
export async function pullAndMergeCheckinSubmissions(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(CHECKIN_SUBMISSIONS_LAST_PULLED_KEY);
    const { submissions } = await syncApi.pullCheckinSubmissions(since);
    const repo = getCheckinRepo();
    for (const entry of submissions) {
      if (entry.deletedAtMs || !entry.dataJson) {
        await repo.removeSubmissionFromRemote(entry.id).catch((e) => syncWarn("pullAndMergeCheckinSubmissions", e));
        continue;
      }
      try {
        const sub = JSON.parse(entry.dataJson) as CheckinSubmission;
        const existing = await repo.getSubmission(sub.id);
        if (existing && existing.updatedAtMs >= sub.updatedAtMs) continue;
        await repo.upsertSubmissionFromRemote(sub);
      } catch (e) { syncWarn("pullAndMergeCheckinSubmissions", e); }
    }
    setTimestamp(CHECKIN_SUBMISSIONS_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeCheckinSubmissions", e);
    return false;
  }
}

export function pushCheckinSubmission(sub: CheckinSubmission, deleted = false): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = checkinSubmissionDto(sub, deleted ? Date.now() : undefined);
  syncApi.pushCheckinSubmissions([dto]).catch(() => enqueue({ type: "checkinSubmission", dto }));
}

export async function pushAllCheckinSubmissions(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const subs = await getCheckinRepo().listSubmissionsForPush();
    if (subs.length === 0) return;
    await syncApi.pushCheckinSubmissions(
      subs.map((s) => ({ id: s.id, createdAtMs: s.createdAtMs, updatedAtMs: s.updatedAtMs, dataJson: JSON.stringify(s) })),
    );
  } catch (e) { syncWarn("pushAllCheckinSubmissions", e); }
}

/** Coach authoring: push one check-in schedule, queued if offline (mirrors pushCoachProgram). */
export function pushCheckinSchedule(
  schedule: CheckinSchedule,
  recipientUsername: string | null,
  deleted = false,
): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = {
    scheduleId: schedule.id,
    dataJson: deleted ? "" : JSON.stringify(schedule),
    updatedAtMs: schedule.updatedAtMs,
    recipientUsername: recipientUsername ?? undefined,
    deletedAtMs: deleted ? Date.now() : undefined,
  };
  checkinApi.upsert(dto).catch(() => enqueue({ type: "checkinSchedule", dto }));
}

export async function pushAllAuthoredCheckinSchedules(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const rows = await getAuthoredCheckinRepo().listForPush();
    for (const { schedule, recipientUsername } of rows) {
      await checkinApi
        .upsert({
          scheduleId: schedule.id,
          dataJson: JSON.stringify(schedule),
          updatedAtMs: schedule.updatedAtMs,
          recipientUsername: recipientUsername ?? undefined,
        })
        .catch((e) => syncWarn("pushAllAuthoredCheckinSchedules", e));
    }
  } catch (e) { syncWarn("pushAllAuthoredCheckinSchedules", e); }
}

// ── Messaging ────────────────────────────────────────────────────────────────

/** Pull every message across all active threads into the local mirror. */
export async function pullAndMergeMessages(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(MESSAGES_LAST_PULLED_KEY);
    const remote = await messagesApi.listAll(since);
    const repo = getMessagesRepo();
    for (const m of remote) {
      await repo.upsertFromRemote({
        id: m.messageId,
        relationshipId: m.relationshipId,
        body: m.body,
        createdAtMs: m.createdAtMs,
        readAtMs: m.readAtMs,
        mine: m.mine,
        synced: true,
        contextDateIso: m.contextDateIso ?? undefined,
        ...(m.photoUrl ? { photo: { url: m.photoUrl, width: m.photoWidth ?? 0, height: m.photoHeight ?? 0 } } : {}),
        ...(m.voiceUrl ? { voice: { url: m.voiceUrl, ms: m.voiceMs ?? 0, peaks: m.voicePeaks ?? "" } } : {}),
        reaction: m.reaction ?? null,
        ...(m.kind ? { kind: m.kind, cardJson: m.cardJson ?? null } : {}),
      });
    }
    setTimestamp(MESSAGES_LAST_PULLED_KEY, startedAt);
    return true;
  } catch (e) {
    syncWarn("pullAndMergeMessages", e);
    return false;
  }
}

/** Send one message: optimistic local insert already done by the caller; this pushes it. */
/** Messages that are also a card (a swap, a goal answer), kept when sent later. */
type SendableKind = NonNullable<import("@logit/core/api/messagesApi").SendMessageInput["kind"]>;
const SENDABLE_KINDS: ReadonlySet<string> = new Set<SendableKind>(["lasting-swap", "program-swap", "goal-suggestion", "goal-answer", "checkin-reply", "month-report"]);

export function pushMessage(message: CoachMessage): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = {
    relationshipId: message.relationshipId,
    messageId: message.id,
    body: message.body,
    createdAtMs: message.createdAtMs,
    contextDateIso: message.contextDateIso,
    photoId: message.photo?.id,
    voiceId: message.voice?.id,
    voicePeaks: message.voice?.peaks,
    ...(SENDABLE_KINDS.has(message.kind ?? "") ? { kind: message.kind as SendableKind, cardJson: message.cardJson ?? undefined } : {}),
  };
  // On failure the message just stays unsynced locally: that flag is its queue, and the next
  // sync re-sends it (pushPendingMessages). It used to also go into the outbox, which sent it
  // without ever marking it synced.
  messagesApi
    .send(dto)
    .then(() => getMessagesRepo().markSynced(message.id))
    .catch((e) => syncWarn("pushMessage", e));
}

export async function pushPendingMessages(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getMessagesRepo();
    const pending = await repo.pendingOutgoing();
    for (const m of pending) {
      try {
        await messagesApi.send({
          relationshipId: m.relationshipId,
          messageId: m.id,
          body: m.body,
          createdAtMs: m.createdAtMs,
          contextDateIso: m.contextDateIso,
          photoId: m.photo?.id,
          voiceId: m.voice?.id,
          voicePeaks: m.voice?.peaks,
          ...(SENDABLE_KINDS.has(m.kind ?? "") ? { kind: m.kind as SendableKind, cardJson: m.cardJson ?? undefined } : {}),
        });
        await repo.markSynced(m.id);
      } catch (e) { syncWarn("pushPendingMessages", e); }
    }
  } catch (e) { syncWarn("pushPendingMessages", e); }
}

/** Mark the other party's messages in a thread read, locally and on the server. */
export async function markThreadRead(relationshipId: string, upToMs: number): Promise<void> {
  try {
    await getMessagesRepo().markThreadRead(relationshipId, upToMs);
  } catch (e) { syncWarn("markThreadRead", e); }
  if (apiClient.isAuthenticated()) {
    messagesApi.markRead(relationshipId, upToMs).catch((e) => syncWarn("markThreadRead", e));
  }
}

// ── Nutrition ────────────────────────────────────────────────────────────────
// Diary days, custom foods, recipes and weight entries all sync like check-in
// submissions (client-owned, LWW by updatedAtMs, tombstoned). The goal is a singleton
// blob. Deletions ride along in the blob (deletedAtMs) rather than a separate signal.


export function pushNutritionDay(day: DiaryDay): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(day.id, day);
  syncApi.pushNutritionDays([dto]).catch(() => enqueue({ type: "nutritionDay", dto }));
}

export function pushCustomFood(food: CustomFood): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(food.food.id, food);
  syncApi.pushCustomFoods([dto]).catch(() => enqueue({ type: "customFood", dto }));
}

export function pushRecipe(recipe: Recipe): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(recipe.id, recipe);
  syncApi.pushRecipes([dto]).catch(() => enqueue({ type: "recipe", dto }));
}

export function pushFavorite(fav: FavoriteFood): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(favoriteFoodId(fav.food.id), fav);
  syncApi.pushFavorites([dto]).catch(() => enqueue({ type: "favoriteFood", dto }));
}

export function pushMealTemplate(t: MealTemplate): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(t.id, t);
  syncApi.pushMealTemplates([dto]).catch(() => enqueue({ type: "mealTemplate", dto }));
}

export function pushWeightEntry(entry: WeightEntry): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = nutritionRowDto(entry.id, entry);
  syncApi.pushWeightEntries([dto]).catch(() => enqueue({ type: "weightEntry", dto }));
}

export function pushNutritionGoal(goal: NutritionGoal): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = { dataJson: JSON.stringify(goal), updatedAtMs: goal.updatedAtMs };
  syncApi.pushNutritionGoal(dto).catch(() => enqueue({ type: "nutritionGoal", dto }));
}

/** Push every local nutrition record — called once when sync newly becomes available. */
export async function pushAllNutrition(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getNutritionRepo();
    const [days, foods, recipes, favorites, templates, weights, goal] = await Promise.all([
      repo.listDaysForPush(),
      repo.listCustomFoodsForPush(),
      repo.listRecipesForPush(),
      repo.listFavoritesForPush(),
      repo.listMealTemplatesForPush(),
      repo.listWeightEntriesForPush(),
      repo.getGoal(),
    ]);
    if (days.length) await syncApi.pushNutritionDays(days.map((d) => nutritionRowDto(d.id, d)));
    if (foods.length) await syncApi.pushCustomFoods(foods.map((f) => nutritionRowDto(f.food.id, f)));
    if (recipes.length) await syncApi.pushRecipes(recipes.map((r) => nutritionRowDto(r.id, r)));
    if (favorites.length)
      await syncApi.pushFavorites(favorites.map((f) => nutritionRowDto(favoriteFoodId(f.food.id), f)));
    if (templates.length)
      await syncApi.pushMealTemplates(templates.map((t) => nutritionRowDto(t.id, t)));
    if (weights.length) await syncApi.pushWeightEntries(weights.map((w) => nutritionRowDto(w.id, w)));
    if (goal) await syncApi.pushNutritionGoal({ dataJson: JSON.stringify(goal), updatedAtMs: goal.updatedAtMs });
  } catch (e) { syncWarn("pushAllNutrition", e); }
}

export async function pullAndMergeNutrition(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getNutritionRepo();
  // Seven independent pulls, each already isolated by its own try/catch (a network hiccup on
  // one shouldn't skip the rest) — ok tracks whether every one of them actually completed, so
  // this can report honestly even though it never throws itself.
  let ok = true;

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(NUTRITION_DAYS_LAST_PULLED_KEY);
    const { days } = await syncApi.pullNutritionDays(since);
    for (const e of days) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeDayFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const day = JSON.parse(e.dataJson) as DiaryDay;
        const existing = await repo.getDay(day.dateIso);
        if (existing && existing.updatedAtMs >= day.updatedAtMs) continue;
        await repo.upsertDayFromRemote(day);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(NUTRITION_DAYS_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(CUSTOM_FOODS_LAST_PULLED_KEY);
    const { foods } = await syncApi.pullCustomFoods(since);
    for (const e of foods) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeCustomFoodFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const food = JSON.parse(e.dataJson) as CustomFood;
        const existing = await repo.getCustomFood(food.food.id);
        if (existing && existing.updatedAtMs >= food.updatedAtMs) continue;
        await repo.upsertCustomFoodFromRemote(food);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(CUSTOM_FOODS_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(RECIPES_LAST_PULLED_KEY);
    const { recipes } = await syncApi.pullRecipes(since);
    for (const e of recipes) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeRecipeFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const recipe = JSON.parse(e.dataJson) as Recipe;
        const existing = await repo.getRecipe(recipe.id);
        if (existing && existing.updatedAtMs >= recipe.updatedAtMs) continue;
        await repo.upsertRecipeFromRemote(recipe);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(RECIPES_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(FAVORITES_LAST_PULLED_KEY);
    const { favorites } = await syncApi.pullFavorites(since);
    const local = await repo.listFavorites();
    for (const e of favorites) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeFavoriteFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const fav = JSON.parse(e.dataJson) as FavoriteFood;
        const existing = local.find((f) => f.food.id === fav.food.id);
        if (existing && existing.updatedAtMs >= fav.updatedAtMs) continue;
        await repo.upsertFavoriteFromRemote(fav);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(FAVORITES_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(MEAL_TEMPLATES_LAST_PULLED_KEY);
    const { templates } = await syncApi.pullMealTemplates(since);
    const local = await repo.listMealTemplates();
    for (const e of templates) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeMealTemplateFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const t = JSON.parse(e.dataJson) as MealTemplate;
        const existing = local.find((x) => x.id === t.id);
        if (existing && existing.updatedAtMs >= t.updatedAtMs) continue;
        await repo.upsertMealTemplateFromRemote(t);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(MEAL_TEMPLATES_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(WEIGHT_ENTRIES_LAST_PULLED_KEY);
    const { entries } = await syncApi.pullWeightEntries(since);
    for (const e of entries) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeWeightEntryFromRemote(e.id).catch((e) => syncWarn("pullAndMergeNutrition", e));
        continue;
      }
      try {
        const entry = JSON.parse(e.dataJson) as WeightEntry;
        const existing = await repo.getWeightEntry(entry.id);
        if (existing && existing.updatedAtMs >= entry.updatedAtMs) continue;
        await repo.upsertWeightEntryFromRemote(entry);
      } catch (e) { syncWarn("pullAndMergeNutrition", e); }
    }
    setTimestamp(WEIGHT_ENTRIES_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  try {
    const { goal } = await syncApi.pullNutritionGoal();
    if (goal?.dataJson) {
      const remoteGoal = JSON.parse(goal.dataJson) as NutritionGoal;
      const localGoal = await repo.getGoal();
      if (!localGoal || remoteGoal.updatedAtMs > localGoal.updatedAtMs) {
        await repo.upsertGoalFromRemote(remoteGoal);
      }
    }
  } catch (e) {
    syncWarn("pullAndMergeNutrition", e);
    ok = false;
  }

  return ok;
}

// ── Habits ───────────────────────────────────────────────────────────────────
// Personal habits + per-day check-offs. Client-owned, LWW by updatedAtMs, tombstoned.
// Entry ids are derived from (habit, day) so two devices converge on one row.

type HabitRow = { createdAtMs: number; updatedAtMs: number; deletedAtMs?: number };

function habitRowDto(id: string, row: HabitRow) {
  return {
    id,
    createdAtMs: row.createdAtMs,
    updatedAtMs: row.updatedAtMs,
    dataJson: row.deletedAtMs ? null : JSON.stringify(row),
    deletedAtMs: row.deletedAtMs,
  };
}

export function pushHabit(habit: Habit): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = habitRowDto(habit.id, habit);
  syncApi.pushHabits([dto]).catch(() => enqueue({ type: "habit", dto }));
}

export function pushHabitEntry(entry: HabitEntry): void {
  if (!apiClient.isAuthenticated()) return;
  const dto = habitRowDto(entry.id, entry);
  syncApi.pushHabitEntries([dto]).catch(() => enqueue({ type: "habitEntry", dto }));
}

/** Push a tombstone for a habit and every check-off it just took down with it. */
export function pushHabitDeletion(habit: Habit, entries: HabitEntry[]): void {
  if (!apiClient.isAuthenticated()) return;
  const now = Date.now();
  const habitDto = habitRowDto(habit.id, { ...habit, updatedAtMs: now, deletedAtMs: now });
  syncApi.pushHabits([habitDto]).catch(() => enqueue({ type: "habit", dto: habitDto }));
  if (entries.length) {
    const dtos = entries.map((e) => habitRowDto(e.id, { ...e, updatedAtMs: now, deletedAtMs: now }));
    syncApi
      .pushHabitEntries(dtos)
      .catch(() => dtos.forEach((dto) => enqueue({ type: "habitEntry", dto })));
  }
}

/** Push every local habit + entry — called once when sync newly becomes available. */
export async function pushAllHabits(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const repo = getHabitRepo();
    const [habits, entries] = await Promise.all([
      repo.listHabitsForPush(),
      repo.listEntriesForPush(),
    ]);
    if (habits.length) await syncApi.pushHabits(habits.map((h) => habitRowDto(h.id, h)));
    if (entries.length)
      await syncApi.pushHabitEntries(entries.map((e) => habitRowDto(e.id, e)));
  } catch (e) { syncWarn("pushAllHabits", e); }
}

export async function pullAndMergeHabits(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  const repo = getHabitRepo();
  let ok = true;

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(HABITS_LAST_PULLED_KEY);
    const { habits } = await syncApi.pullHabits(since);
    for (const e of habits) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeHabitFromRemote(e.id).catch((e) => syncWarn("pullAndMergeHabits", e));
        continue;
      }
      try {
        const habit = JSON.parse(e.dataJson) as Habit;
        const existing = await repo.getHabit(habit.id);
        if (existing && existing.updatedAtMs >= habit.updatedAtMs) continue;
        await repo.upsertHabitFromRemote(habit);
      } catch (e) { syncWarn("pullAndMergeHabits", e); }
    }
    setTimestamp(HABITS_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeHabits", e);
    ok = false;
  }

  try {
    // The time before asking, so anything saved on the server while the request runs
    // comes next time instead of being skipped.
    const startedAt = Date.now();
    const since = getTimestamp(HABIT_ENTRIES_LAST_PULLED_KEY);
    const { entries } = await syncApi.pullHabitEntries(since);
    for (const e of entries) {
      if (e.deletedAtMs || !e.dataJson) {
        await repo.removeEntryFromRemote(e.id).catch((e) => syncWarn("pullAndMergeHabits", e));
        continue;
      }
      try {
        const entry = JSON.parse(e.dataJson) as HabitEntry;
        const existing = await repo.getEntry(entry.habitId, entry.dateIso);
        if (existing && existing.updatedAtMs >= entry.updatedAtMs) continue;
        await repo.upsertEntryFromRemote(entry);
      } catch (e) { syncWarn("pullAndMergeHabits", e); }
    }
    setTimestamp(HABIT_ENTRIES_LAST_PULLED_KEY, startedAt);
  } catch (e) {
    syncWarn("pullAndMergeHabits", e);
    ok = false;
  }

  return ok;
}

/** Pull the habits a coach has assigned into the local read-only mirror. */
export async function pullAndMergeAssignedHabits(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const remote = await coachHabitApi.pullAssigned(0);
    const repo = getAssignedHabitRepo();
    await dropUnassigned(await repo.listAssignedHabits(), remote.filter((e) => !e.deletedAtMs && e.dataJson).map((e) => e.habitId), (id) => repo.removeFromRemote(id), "pullAndMergeAssignedHabits");
    for (const entry of remote) {
      if (entry.deletedAtMs || !entry.dataJson) {
        await repo.removeFromRemote(entry.habitId).catch((e) => syncWarn("pullAndMergeAssignedHabits", e));
        continue;
      }
      try {
        const habit = JSON.parse(entry.dataJson) as CoachHabit;
        const existing = await repo.getAssignedHabit(habit.id);
        if (existing && existing.updatedAtMs >= habit.updatedAtMs) continue;
        await repo.upsertFromRemote(habit);
      } catch (e) { syncWarn("pullAndMergeAssignedHabits", e); }
    }
    setTimestamp(COACH_HABITS_LAST_PULLED_KEY, Date.now());
    return true;
  } catch (e) {
    syncWarn("pullAndMergeAssignedHabits", e);
    return false;
  }
}

// ── Profile ───────────────────────────────────────────────────────────────────

export function getProfileUpdatedAtMs(): number {
  return getTimestamp(PROFILE_UPDATED_AT_KEY);
}

export function setProfileUpdatedAtMs(ms: number): void {
  setTimestamp(PROFILE_UPDATED_AT_KEY, ms);
}

export function pushProfile(remoteProfile: RemoteProfile): void {
  if (!apiClient.isAuthenticated()) return;
  syncApi.pushProfile(remoteProfile).catch(() => enqueue({ type: "profile", dto: remoteProfile }));
}

/**
 * Builds the current local profile as a RemoteProfile DTO, ready to push. Always build the
 * DTO through this — the server stores it as one replace-on-write blob (no per-field merge),
 * so a hand-built literal that leaves out a field (e.g. activeSplitId) silently wipes that
 * field out for the next puller, not just leaves it unchanged.
 */
export async function buildRemoteProfile(): Promise<RemoteProfile> {
  const { get } = await import("svelte/store");
  const [{ profile }, { getNavConfigJson }, { getHomeConfigJson }, { getGoalsJson }, { getProfileConfigJson }, { communitySettingForSync }] = await Promise.all([
    import("$lib/stores/profile.store"),
    import("$lib/stores/navConfig.store"),
    import("$lib/stores/homeConfig.store"),
    import("$lib/features/goals/goalsStore"),
    import("$lib/stores/profileConfig.store"),
    import("$lib/plugins/settings"),
  ]);
  const community = communitySettingForSync();
  const p = get(profile);
  const activeSplitId = await getSplitRepo().getActiveSplitId().catch(() => null);
  // Only this profile's splits: rotation keys aren't per profile on the phone.
  const splitIds = (
    await getSplitRepo().getListSplits({ includeArchived: true, limit: 1000 }).catch(() => [])
  ).map((s) => s.id);
  const { getRotations } = await import("$lib/usecases/Splits/splitRotation");
  const rotations = getRotations(splitIds);
  return {
    displayName: p.name,
    bio: p.bio,
    avatarDataUrl: p.avatarDataUrl ?? null,
    progressPhotoDataUrl: p.progressPhotoDataUrl ?? null,
    height: p.height,
    heightUnit: p.heightUnit,
    weight: p.weight,
    weightUnit: p.weightUnit,
    blocksCollapsedByDefault: p.blocksCollapsedByDefault,
    restDefaultsJson: JSON.stringify(p.restDefaults),
    navConfigJson: getNavConfigJson(),
    homeConfigJson: getHomeConfigJson(),
    activeSplitId,
    splitRotationJson: Object.keys(rotations).length ? JSON.stringify(rotations) : null,
    goalsJson: getGoalsJson(),
    profileConfigJson: getProfileConfigJson(),
    pluginSettingsJson: community ? writeCommunitySetting(community) : null,
    trainingGoal: getTrainingGoal(),
    kitJson: getKitJson(),
    experience: getExperience(),
    updatedAtMs: Date.now(),
  };
}

/**
 * Push the current full profile (built via buildRemoteProfile(), so it's never a partial
 * blob). Called whenever a local edit happens to something that rides along on the profile
 * sync blob but isn't part of profile.store.ts itself — nav layout (navConfig.store.ts) and
 * home widget layout (homeConfig.store.ts) both call this after an edit, the same way
 * profile.store.ts's own save() pushes after its edits.
 */
export async function pushNavConfig(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const remote = await buildRemoteProfile();
    setProfileUpdatedAtMs(remote.updatedAtMs);
    syncApi.pushProfile(remote).catch(() => enqueue({ type: "profile", dto: remote }));
  } catch (e) { syncWarn("pushNavConfig", e); }
}

/**
 * Push whatever profile data (name, bio, avatar, height/weight, rest-timer defaults, nav
 * layout, active split) currently exists locally. Needed alongside every other pushAllXxx()
 * — without it, profile fields entered before the user ever signed in (the common case:
 * onboarding runs fully offline-first, see project_auth_app_first_redo memory) never reach
 * the server until the user happens to edit their profile again post-login.
 * profile.store.ts's save() only pushes on an active edit — it can't push what was set
 * before an authenticated session existed to push it *to*.
 *
 * Deliberately NOT part of pushAllLocalData() below, unlike every other pushAllXxx() —
 * call it only *after* syncAll() has pulled first (syncOnce() does, when a full upload is
 * due after a sign-in). Every other data type here is a list, so pushAllXxx() has a natural
 * "nothing local yet" guard (`if (all.length === 0) return`) that makes push-before-pull
 * safe. Profile is a single always-present object with no such guard — on every fresh
 * install its fields start out blank, and since this always builds a fresh (newer)
 * updatedAtMs, a naive push-before-pull would silently overwrite a real, already-synced
 * profile with blanks on every single re-login. Pulling first means a real server profile
 * lands locally before this ever runs, so it just pushes that back (a harmless no-op),
 * while a genuinely pre-login, never-yet-synced local profile (nothing to pull) still
 * reaches the server correctly.
 */
export async function pushCurrentProfile(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  try {
    const remote = await buildRemoteProfile();
    setProfileUpdatedAtMs(remote.updatedAtMs);
    await syncApi.pushProfile(remote);
  } catch (e) { syncWarn("pushCurrentProfile", e); }
}

/**
 * Pushes every existing local record to the server, regardless of whether it's ever
 * been pushed before. Call this once whenever sync newly becomes available on a device
 * (login, register) — otherwise only records created/edited *after* that moment ever
 * reach the server, silently leaving pre-existing local history (the common case: a
 * user who's been logging offline and only later signs in) without a cloud copy at all.
 *
 * Profile is NOT included here — see pushCurrentProfile()'s comment for why it must run
 * after syncAll() pulls, not alongside these.
 */
export async function pushAllLocalData(): Promise<void> {
  if (!apiClient.isAuthenticated()) return;
  await Promise.all([
    pushAllSessions(),
    pushAllSplits(),
    pushAllExercises(),
    pushAllExerciseSettings(),
    pushTrainingBlocks(),
    pushBlocks(),
    pushPlans(),
    pushAllProgressionRecipes(),
    pushAllAuthoredPrograms(),
    pushAllCheckinSubmissions(),
    pushAllAuthoredCheckinSchedules(),
    pushPendingMessages(),
    pushAllNutrition(),
    pushAllHabits(),
    import("$lib/features/places/places.svelte").then((m) => m.placesStore.pushAll()),
    import("$lib/plugins/pluginSync").then((m) => m.pushAllPluginInstalls()),
  ]);
}

// ── Uploading everything once ────────────────────────────────────────────────────────────
// Signing in or up has to send what was made on the phone before the account existed. That
// can't happen straight away when the plan has no sync yet (a Free account is refused) or the
// phone has no signal, and it used to be tried once at sign-in and then never again: someone
// who made a Free account and bought Pro later never got their earlier history uploaded unless
// they found Settings › Sync now. Now sign-in marks it as due: the first sync after it always
// tries (a Free client of a Studio coach may send workouts, check-ins and nutrition), and
// after that every sync tries again while the plan includes sync, until one gets through.

const FULL_UPLOAD_KEY = "logit:sync:fullUploadDue";

/**
 * This phone's training is uploaded: Pro or Studio on getlogit.app, every account on a
 * self-hosted server, and a Free account on the phone that holds its backup (Free accounts
 * back up one phone; the server's FreeBackup). False on a second phone of a Free account, and
 * on the web for Free (the web dashboard is Pro).
 */
export function planIncludesSync(): boolean {
  const user = apiClient.getUser();
  if (!user) return false;
  if (apiClient.isSelfHosted() || user.tier === "Pro" || user.tier === "Studio") return true;
  return isNativePlatform() && !apiClient.isBackupElsewhere();
}

/**
 * Everything on this profile is on its server: the plan syncs, nothing is waiting to be sent,
 * and the upload after signing in has gone through. Signing out can then take the training off
 * the phone without anything being lost; otherwise the user is offered a copy first.
 */
export function everythingBackedUp(): boolean {
  return planIncludesSync() && outboxSize() === 0 && fullUploadState() === null;
}

/** True when no full upload is waiting: the last one asked for has landed. */
export function fullUploadFinished(): boolean {
  return fullUploadState() === null;
}

/** Asks the next sync to send everything on this profile, not just what changed. */
export function markFullUploadDue(): void {
  setFullUpload("signedIn");
}

/** "signedIn": not tried since the sign-in. "retry": tried, didn't all get through. */
function fullUploadState(): "signedIn" | "retry" | null {
  try {
    const v = localStorage.getItem(syncStorageKey(FULL_UPLOAD_KEY));
    return v === "signedIn" || v === "retry" ? v : null;
  } catch { return null; }
}

function setFullUpload(state: "signedIn" | "retry" | null): void {
  try {
    if (state) localStorage.setItem(syncStorageKey(FULL_UPLOAD_KEY), state);
    else localStorage.removeItem(syncStorageKey(FULL_UPLOAD_KEY));
  } catch (e) { syncWarn("setFullUpload", e); }
}

/** Sync now. One sync at a time: login, the 5-minute timer, the app coming back to the
 * foreground and the Settings button all call this, and two overlapping runs used to flush
 * the outbox twice and pull the same data twice. A call during a run joins it and asks for
 * one more pass afterwards; the result is the last pass's. */
const syncOnceAtATime = singleFlight(() => syncOnce());
export const syncAll = (): Promise<boolean> => {
  syncRunning.set(true);
  return syncOnceAtATime()
    .catch((e: unknown) => {
      lastSyncFailed.set(true);
      throw e;
    })
    .finally(() => syncRunning.set(false));
};

/** Runs every pull in parallel and only reports (and timestamps) success when all of them
 * actually completed — a Free-tier account whose pulls all 403 must not see a clean "synced"
 * state (see docs/bugs/social-smoke-test-findings.md #3). Returns false if any pull failed. */
async function syncOnce(): Promise<boolean> {
  const started = Date.now();
  log.debug("sync", "Sync started");
  // Flush any writes queued while offline before pulling, so the server has the
  // latest local state before we merge its response back.
  await flushOutbox();
  await pushPendingMessages();
  // Training already on this phone (from before signing in, or an older app version) means
  // there's nothing to wait for: Home and Nutrition show it as they are.
  if (!getTimestamp(FIRST_DOWNLOAD_KEY)) {
    const local = await getWorkoutRepo().listRecentSessions({ limit: 1 }).catch(() => []);
    if (local.length > 0) markFirstDownload();
  }
  // Read once: a sign-in during this run marks it again for the next run.
  const due = fullUploadState();
  const fullUpload = due === "signedIn" || (due === "retry" && planIncludesSync());
  if (fullUpload) {
    if (due === "signedIn") setFullUpload("retry");
    await pushAllLocalData();
  }
  const pulls: [string, Promise<boolean>][] = [
    ["sessions", pullAndMergeSessions()],
    ["splits", pullAndMergeSplits()],
    ["exercises", pullAndMergeExercises()],
    ["exercise settings", pullAndMergeExerciseSettings()],
    ["training blocks", pullAndMergeTrainingBlocks()],
    ["blocks", pullAndMergeBlocks()],
    ["plans", pullAndMergePlans()],
    ["progression recipes", pullAndMergeProgressionRecipes()],
    ["coach programs", pullAndMergeCoachPrograms()],
    ["coaches", refreshCoaches()],
    ["coach library", pullCoachLibrary()],
    ["coach nutrition plan", pullAndMergeCoachNutritionPlan()],
    ["check-in schedules", pullAndMergeCheckinSchedules()],
    ["check-ins", pullAndMergeCheckinSubmissions()],
    ["messages", pullAndMergeMessages()],
    ["nutrition", pullAndMergeNutrition()],
    ["habits", pullAndMergeHabits()],
    ["assigned habits", pullAndMergeAssignedHabits()],
    ["places", import("$lib/features/places/places.svelte").then((m) => m.placesStore.sync())],
    // Loaded lazily (it pulls in the plugin runtime); loading it also starts pushing local
    // installs, so the first sync after the app opens switches that on.
    ["plugins", import("$lib/plugins/pluginSync").then((m) => m.pullAndMergePluginInstalls())],
    ["profile", pullAndApplyProfile()],
  ];
  const results = await Promise.all(pulls.map(([, p]) => p));
  const ok = results.every(Boolean);
  const gotData = pulls.every(([name], i) => !FIRST_DOWNLOAD_PULLS.includes(name) || results[i]);
  lastSyncFailed.set(!gotData);
  if (gotData && !getTimestamp(FIRST_DOWNLOAD_KEY)) markFirstDownload();
  // The workout, split and profile pulls answering means the server accepted this account's
  // sync, so the uploads that went first got through too (pushAllLocalData() doesn't report
  // failures). Only those: an unrelated pull failing (say, the coach library) mustn't make
  // every later sync upload the whole history again.
  const uploadLanded = pulls.every(([name], i) => !["sessions", "splits", "profile"].includes(name) || results[i]);
  if (fullUpload && uploadLanded) {
    // The profile last, after the pulls above: see pushCurrentProfile() for why.
    await pushCurrentProfile();
    // Unless a sign-in during this run asked for another one.
    if (fullUploadState() === "retry") setFullUpload(null);
    log.info("sync", "Uploaded everything on this profile");
  }
  const ms = Date.now() - started;
  if (ok) {
    const now = Date.now();
    setTimestamp(LAST_SYNCED_AT_KEY, now);
    lastSyncedAt.set(now);
    log.debug("sync", "Sync finished", { ms, queued: outboxSize() });
  } else {
    const failed = pulls.filter((_, i) => !results[i]).map(([name]) => name);
    log.warn("sync", "Sync incomplete", { failed, ms, queued: outboxSize() });
  }
  return ok;
}

export async function pullAndApplyProfile(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const { profile: remote } = await syncApi.pullProfile();
    if (!remote) return true;

    // Split rotation is merged per split (newest wins), whatever the profile's own age: a
    // workout on another device moves the next day here even if this profile was edited
    // more recently.
    if (remote.splitRotationJson) {
      try {
        const { applyRemoteRotations } = await import("$lib/usecases/Splits/splitRotation");
        applyRemoteRotations(JSON.parse(remote.splitRotationJson));
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    // Goals merge per goal the same way.
    if (remote.goalsJson) {
      try {
        const { goalsStore } = await import("$lib/features/goals/goalsStore");
        goalsStore.applyRemote(JSON.parse(remote.goalsJson));
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    // The community plugins switch too, on its own timestamp.
    const community = readCommunitySetting(remote.pluginSettingsJson);
    if (community) {
      try {
        const { pluginSettings } = await import("$lib/plugins/settings");
        pluginSettings.applyRemote(community);
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    const localUpdatedAtMs = getProfileUpdatedAtMs();
    if (remote.updatedAtMs <= localUpdatedAtMs) return true;

    if (isNativePlatform()) {
      const { updateLocalAccount } = await import("$lib/data/localAccountRepo");
      const { getActiveOwnerId } = await import("$lib/data/activeOwner");
      const ownerId = getActiveOwnerId();
      if (ownerId) {
        await updateLocalAccount(ownerId, {
          displayName: remote.displayName,
          bio: remote.bio,
          avatarDataUrl: remote.avatarDataUrl ?? null,
          progressPhotoDataUrl: remote.progressPhotoDataUrl ?? null,
          height: remote.height,
          heightUnit: remote.heightUnit,
          weight: remote.weight,
          weightUnit: remote.weightUnit,
          blocksCollapsedByDefault: remote.blocksCollapsedByDefault,
          restDefaultsJson: remote.restDefaultsJson,
        });
      }
    }

    if (remote.navConfigJson) {
      try {
        const { navConfig } = await import("$lib/stores/navConfig.store");
        navConfig.applyRemote(JSON.parse(remote.navConfigJson));
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    // Home widget layout was previously a single, un-namespaced localStorage key — not
    // synced, and not even per-profile-scoped locally. Every fresh install/re-login lost it.
    if (remote.homeConfigJson) {
      try {
        const { homeConfig } = await import("$lib/stores/homeConfig.store");
        homeConfig.applyRemote(JSON.parse(remote.homeConfigJson));
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    // Social profile cards (which show, in what order), editable on the dashboard too.
    if (remote.profileConfigJson) {
      try {
        const { profileConfig } = await import("$lib/stores/profileConfig.store");
        profileConfig.applyRemote(JSON.parse(remote.profileConfigJson));
      } catch (e) { syncWarn("pullAndApplyProfile", e); }
    }

    // Which split is "active" was previously a local-only meta-table entry with no sync
    // path at all — every fresh install/re-login lost it even though the split data itself
    // (days/blocks) synced fine, forcing the user to re-pick it by hand every time.
    if (isTrainingGoal(remote.trainingGoal)) setTrainingGoal(remote.trainingGoal);
    setKitFromJson(remote.kitJson);

    if (remote.activeSplitId !== undefined) {
      await getSplitRepo().setActiveSplitId(remote.activeSplitId).catch((e) => syncWarn("pullAndApplyProfile", e));
    }

    let restDefaults: Record<string, number | undefined> = {};
    try { restDefaults = JSON.parse(remote.restDefaultsJson); } catch (e) { syncWarn("pullAndApplyProfile", e); }

    // applyRemote(), not save() — save() always re-pushes with a fresh timestamp, which
    // would make every routine pull look like a brand-new edit and could race with (and
    // win against) a real one made around the same time. A pull only ever updates local
    // state; see applyRemote()'s own comment (profile.store.ts) for the full story.
    const { profile } = await import("$lib/stores/profile.store");
    profile.applyRemote({
      name: remote.displayName,
      bio: remote.bio,
      avatarDataUrl: remote.avatarDataUrl ?? undefined,
      progressPhotoDataUrl: remote.progressPhotoDataUrl ?? undefined,
      height: remote.height,
      heightUnit: remote.heightUnit,
      weight: remote.weight,
      weightUnit: remote.weightUnit,
      blocksCollapsedByDefault: remote.blocksCollapsedByDefault,
      restDefaults,
    });

    setProfileUpdatedAtMs(remote.updatedAtMs);
    return true;
  } catch (e) {
    syncWarn("pullAndApplyProfile", e);
    return false;
  }
}
