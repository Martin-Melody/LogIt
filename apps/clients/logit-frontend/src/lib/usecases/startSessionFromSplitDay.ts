import { ensureWeekPlan } from "$lib/features/blocks/weekPlan";
import type { SetEntry, StrengthBlockData } from "@logit/core/domain/workout";
import { createId } from "@logit/core/domain/ids";
import { applyBlockCell, cellKey } from "@logit/core/domain/mesocycle";
import { blockWeekFor } from "$lib/features/blocks/blocksStore";
import { weekSets, type SessionWeek } from "@logit/core/domain/weekTypes";
import { withStartingPlace } from "$lib/features/places/sessionPlace";
import { getWorkoutRepo } from "$lib/data/repoProvider";
import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
import type { MobilitySide, WorkoutSession } from "@logit/core/domain/workout";
import { padPlannedSets, splitDaySession } from "@logit/core/domain/splitDaySession";
import { planSession, type SessionPlan } from "@logit/core/usecases/progression/planSession";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { get } from "svelte/store";
import { profile } from "$lib/stores/profile.store";
import { applyDayChanges, dayEffort } from "@logit/core/domain/dayChanges";
import { lightenSession } from "@logit/core/domain/lighter";
import { lighterPick, loadLighterTags } from "$lib/features/lighter/lighterBlocks";
import { changesFor, clearDayChanges } from "$lib/stores/dayChanges.store";

/**
 * The session a split day turns into, with every strength block's sets planned
 * by the user's progression algorithm (weights and rep targets filled in), drills
 * with their sets and targets, and the day's supersets and circuits as groups. Not
 * saved — the "Today's plan" screen shows this before anything starts. Changes made for this workout
 * only in the preview (dayChanges) are made on top of the day.
 */
export async function planSplitDay(splitDay: SplitDay, opts: { leadSide?: MobilitySide; splitId?: string; /** A preview for another day (Home's "Next"): that day's block week. */ atMs?: number } = {}): Promise<SessionPlan & { week?: SessionWeek }> {
  const changes = changesFor(splitDay.id);
  const day = applyDayChanges(splitDay, changes);
  // Drills lead with the side the user picked in Settings, like drills added by hand.
  const built = splitDaySession(day, { leadSide: opts.leadSide ?? get(profile).mobilityLeadSide });
  // The lifter's block week on this split (B2): the progression is told, and a deload halves the sets.
  const bw = opts.splitId ? await blockWeekFor(opts.splitId, opts.atMs).catch(() => null) : null;
  const wt = bw?.type ?? null;
  // Next block's sets from what worked (B43, B56), and this week's from the week planner (B30, B31): a change
  // on each exercise, the split unchanged.
  const weekPlan = bw ? await ensureWeekPlan(bw).catch(() => null) : null;
  const planNote = new Map<string, { delta: number; why: string }>();
  const afterPlan = new Map<string, { d: number; added: number }>();
  if (bw?.block.setChanges || weekPlan) {
    for (const [planned, blockId] of Object.entries(built.blockIdByPlannedId)) {
      const key = `${splitDay.id}|${planned}`;
      const w = weekPlan?.byKey[key] ?? 0;
      if (w) planNote.set(blockId, { delta: w, why: weekPlan!.changes.find((c) => c.at.some((a) => a.key === key))?.why ?? "" });
      // A set moved off a stalled lift for the rest of the block (B44).
      const moved = (bw?.block.movedSets ?? []).filter((m) => bw && bw.number >= m.fromWeek).reduce((n, m) => n + (m.to === key ? 1 : m.from === key ? -1 : 0), 0);
      const d = (bw?.block.setChanges?.[key] ?? 0) + w + moved;
      // On the plan once it's made: the progression's own suggestion sets the count and would ignore the
      // split's target. shortcut: in a deload the change lands after the halving, not before; fine at ±1–2 sets.
      if (d) afterPlan.set(blockId, { d, added: Math.max(0, Math.min(w, d)) });
    }
  }
  let plan: SessionPlan;
  try {
    plan = await planSession(built.session, getProgressionDeps(), built.targetsByBlockId, bw ? { week: bw.week, weekType: wt } : {});
  } catch {
    // A plan is a convenience; never let it stop a workout from starting.
    plan = { session: built.session, suggestions: {} };
  }
  // A group's rounds are its exercises' sets, and the split's own set targets stand in
  // where the algorithm planned nothing.
  const scaled = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, n]) => [k, weekSets(wt, n)]));
  let padded = padPlannedSets(plan.session, wt ? { ...built, ownSetsByBlockId: scaled(built.ownSetsByBlockId), roundsByBlockId: scaled(built.roundsByBlockId) } : built);
  // Numbers the lifter typed into this week on the web desk (B14) stay put.
  if (bw?.block.cells) {
    for (const [planned, blockId] of Object.entries(built.blockIdByPlannedId)) {
      const cell = bw.block.cells[cellKey(bw.number, splitDay.id, planned)];
      if (cell) padded = applyBlockCell(padded, blockId, cell);
    }
  }
  // Today's effort from the preview and any lighter block (mock-up "How hard was that?", boards 3 and 5).
  const tags = await loadLighterTags();
  if (afterPlan.size) padded = { ...padded, blocks: padded.blocks.map((b) => (afterPlan.has(b.id) && b.type === "strength" ? { ...b, data: { ...(b.data as StrengthBlockData), sets: changeSetCount((b.data as StrengthBlockData).sets, afterPlan.get(b.id)!.d, afterPlan.get(b.id)!.added) } } : b)) };
  // B31: the lift says the week plan changed it.
  if (planNote.size) padded = { ...padded, blocks: padded.blocks.map((b) => (planNote.has(b.id) && b.type === "strength" ? { ...b, data: { ...(b.data as StrengthBlockData), weekPlan: planNote.get(b.id)! } } : b)) };
  return { ...plan, session: lightenSession(padded, lighterPick(tags, Date.now(), dayEffort(changes)), get(profile).weightUnit), ...(bw ? { week: bw.week } : {}) };
}

/** Save a planned session as the in-progress workout, timed from now. */
export async function startPlannedSession(session: WorkoutSession): Promise<WorkoutSession> {
  const started = withStartingPlace({ ...session, startedAtMs: Date.now() });
  await getWorkoutRepo().saveDraftSession(started);
  // This workout's changes from the preview were used.
  if (session.source?.kind === "split") clearDayChanges(session.source.dayId);
  return started;
}

export async function startSessionFromSplitDay(day: SplitDay): Promise<WorkoutSession> {
  const { session } = await planSplitDay(day);
  const started = await startPlannedSession(session);
  clearDayChanges(day.id);
  return started;
}

/** A planned lift's working sets, `d` more (copies of the last) or fewer (from the end), never under one. The
 * last `added` new ones are the week plan's (B31). */
function changeSetCount(sets: SetEntry[], d: number, added = 0): SetEntry[] {
  const work = sets.filter((x) => x.setType !== "warmup");
  if (!work.length) return sets;
  if (d < 0) {
    const drop = new Set(work.slice(Math.max(1, work.length + d)).map((x) => x.id));
    return sets.filter((x) => !drop.has(x.id));
  }
  const last = work[work.length - 1]!;
  const top = Math.max(...sets.map((x) => x.orderIndex));
  // Like the planned sets: not done yet (unset, not false), nothing logged.
  const { completed: _c, rpe: _r, restStartedAtMs: _s, added: _a, ...plan } = last;
  return [...sets, ...Array.from({ length: d }, (_, i) => ({ ...plan, id: createId("set"), orderIndex: top + 1 + i, ...(i >= d - added ? { added: true as const } : {}) }))];
}
