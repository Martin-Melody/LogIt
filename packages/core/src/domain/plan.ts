// One plan editor (docs/plan-editor.md): a split, a lifter's block and a coach's program are one thing, a
// plan. The plan is a CoachProgram: weeks of days whose blocks keep the same ids in every week, a later week
// keeping its own numbers only where they were typed over (programBuilder.ts). A split is a one-week plan that
// repeats; a block is its weeks, their types and the numbers typed into them.
//
// This file turns splits and blocks into plans without losing anything the phone and the web use today, and
// decides which day is next when a plan runs in order. Storing plans in one place is the migration's job.

import type { CoachProgram, ProgramBlock, ProgramDay, ProgramGroup, ProgramSet, ProgramWeek } from "./CoachProgram";
import { dayForWeek, roundStep } from "./CoachProgram";
import type { BlockCell, Mesocycle } from "./mesocycle";
import type { PlannedBlock, PlannedGroup, SplitDay, WorkoutSplit } from "./WorkoutSplit";
import { createId } from "./ids";
import * as planTableFns from "./planTable";

export type PlanSchedule = "weekdays" | "in-order";

/** How a plan's days fall. Programs made before plans had a schedule were by weekday. */
export const planSchedule = (p: Pick<CoachProgram, "schedule">): PlanSchedule => p.schedule ?? "weekdays";

const byOrder = <T extends { orderIndex: number }>(xs: T[]) => [...xs].sort((a, b) => a.orderIndex - b.orderIndex);
const sec = (ms: number | undefined) => (ms == null ? undefined : Math.round(ms / 1000));
const DEFAULT_SETS = 3;

/**
 * A split as a plan, with the block running on it when there is one. Ids are kept: the split's day and
 * exercise ids become the plan's, so workouts already logged against the split (source.dayId) and the
 * block's typed numbers (`${week}|${dayId}|${blockId}`) still point at the right things. A split's plan
 * has the split's id; a block's has the block's.
 */
export function splitToPlan(split: WorkoutSplit, block?: Mesocycle | null): CoachProgram {
  const inOrder = split.schedule !== "weekdays";
  const template: ProgramWeek = {
    id: createId("pweek"),
    weekNumber: 1,
    days: byOrder(split.days).map((d, i) => toProgramDay(d, i, inOrder)),
  };
  const weekCount = block ? Math.max(1, block.weeks.length) : 1;
  const weeks: ProgramWeek[] = Array.from({ length: weekCount }, (_, i) => {
    const type = block?.weeks[i] ?? null;
    const week: ProgramWeek = i === 0 ? template : { id: createId("pweek"), weekNumber: i + 1, days: template.days };
    const withType = type && type.kind !== "normal" ? { ...week, type } : week;
    return withCells(withType, block?.cells ?? {});
  });
  const name = block ? block.name?.trim() || `${split.name} block` : split.name;
  return {
    schemaVersion: 2,
    id: block?.id ?? split.id,
    name,
    lengthWeeks: weekCount,
    schedule: inOrder ? "in-order" : "weekdays",
    ...(block ? (block.endsWith === "repeat" ? { repeats: true } : {}) : { repeats: true }),
    ...(block?.startedAtMs != null ? { startMode: "fixed-date" as const, startDateMs: block.startedAtMs } : { startMode: "manual" as const }),
    weeks,
    archived: split.archived,
    createdAtMs: block?.createdAtMs ?? split.createdAtMs,
    updatedAtMs: Math.max(split.updatedAtMs, block?.updatedAtMs ?? 0),
  };
}

function toProgramDay(day: SplitDay, orderIndex: number, inOrder: boolean): ProgramDay {
  const groups = new Map((day.groups ?? []).map((g) => [g.id, g]));
  return {
    id: day.id,
    orderIndex,
    ...(day.name?.trim() ? { name: day.name.trim() } : {}),
    ...(!inOrder && day.weekday != null ? { weekday: day.weekday } : {}),
    ...(day.rest ? { rest: true } : {}),
    ...(inOrder && day.sameDayAsPrevious ? { sameDayAsPrevious: true } : {}),
    blocks: byOrder(day.blocks).map((b, i) => toProgramBlock(b, i, b.groupId ? groups.get(b.groupId) : undefined)),
    ...(day.groups?.length ? { groups: day.groups.map(toProgramGroup) } : {}),
  };
}

function toProgramGroup(g: PlannedGroup): ProgramGroup {
  return {
    id: g.id,
    ...(g.label?.trim() ? { name: g.label.trim() } : {}),
    ...(g.kind ? { kind: g.kind === "circuit" ? "circuit" : "superset" } : {}),
    ...(g.memberRestMs != null ? { memberRestSec: sec(g.memberRestMs) } : {}),
    ...(g.roundRestMs != null ? { roundRestSec: sec(g.roundRestMs) } : {}),
    ...(g.leadInMs != null ? { leadInSec: sec(g.leadInMs) } : {}),
  };
}

function toProgramBlock(b: PlannedBlock, orderIndex: number, group: PlannedGroup | undefined): ProgramBlock {
  const inGroup = group ? { supersetGroup: group.id } : {};
  if (b.type === "cardio") return { type: "cardio", id: b.id, orderIndex, activityName: b.activityName, ...inGroup };
  if (b.type === "mobility") {
    const t = b.targets ?? {};
    const goal = b.metric === "reps" ? t.reps : t.holdSec;
    const sets = group ? group.rounds : t.sets;
    return {
      type: "mobility", id: b.id, orderIndex, drillName: b.drillName, ...(b.drillId ? { drillId: b.drillId } : {}),
      metric: b.metric, ...(b.perSide ? { perSide: true } : {}),
      ...(sets ? { sets } : {}), ...(goal ? { targetSec: goal } : {}), ...inGroup,
    };
  }
  const t = b.targets ?? {};
  // A group's rounds are its members' sets, as on the phone.
  const count = Math.max(1, group ? group.rounds : t.sets ?? DEFAULT_SETS);
  const sets: ProgramSet[] = Array.from({ length: count }, (_, i) => ({
    id: createId("pset"), orderIndex: i, setType: "normal",
    ...(t.reps != null ? { reps: t.reps } : {}),
    ...(t.weight != null ? { weight: t.weight } : {}),
  }));
  return {
    type: "strength", id: b.id, orderIndex, exerciseName: b.exerciseName, ...(b.exerciseId ? { exerciseId: b.exerciseId } : {}),
    ...(t.emptyBar ? { emptyBar: true } : {}), sets, ...inGroup,
  };
}

/** A block's typed numbers for this week, as that week's own (pinned) sets. */
function withCells(week: ProgramWeek, cells: Record<string, BlockCell>): ProgramWeek {
  const prefix = `${week.weekNumber}|`;
  const mine = Object.entries(cells).filter(([k]) => k.startsWith(prefix));
  if (!mine.length) return week;
  return {
    ...week,
    days: week.days.map((d) => ({
      ...d,
      blocks: d.blocks.map((b) => {
        const cell = cells[`${prefix}${d.id}|${b.id}`];
        if (!cell || b.type !== "strength") return b;
        const base = b.sets[0];
        const count = cell.sets ?? b.sets.length;
        return {
          ...b,
          sets: Array.from({ length: Math.max(1, count) }, (_, i) => ({
            ...(b.sets[i] ?? base ?? { setType: "normal" as const }),
            id: b.sets[i]?.id ?? createId("pset"),
            orderIndex: i,
            ...(cell.reps != null ? { reps: cell.reps, repsMin: undefined, repsMax: undefined } : {}),
            ...(cell.weight != null ? { weight: cell.weight, percent1RM: undefined } : {}),
            pinned: true,
          })),
        };
      }),
    })),
  };
}

type DoneSession = { startedAtMs: number; source?: { kind: string; parentId: string; dayId: string; week?: { number: number } } | null };

export type InOrderNext = {
  /** The plan week this day is in, and which time round the plan this is (a plan that repeats). */
  weekNumber: number;
  round: number;
  day: ProgramDay;
  /** Days done so far, of the whole plan once through. */
  done: number;
  total: number;
};

/**
 * The next day of a plan that runs in order: after the last one done, whatever the calendar says (a missed
 * Wednesday doesn't skip B1). Rest days and empty days are passed over. Null when the plan is done and
 * doesn't repeat. Workouts are matched to days by id, in the order they were done; a workout that says which
 * plan week it was in is matched to that week's day.
 */
export function inOrderNext(plan: CoachProgram, sessions: DoneSession[], sinceMs = 0): InOrderNext | null {
  const weeks = [...plan.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const slots = weeks.flatMap((w) => byOrder(w.days).map((d) => ({ week: w.weekNumber, day: dayForWeek(d, w.weekNumber) })))
    .filter((s) => !s.day.rest && s.day.blocks.length > 0);
  if (!slots.length) return null;
  const mine = sessions
    .filter((s) => s.source?.parentId === plan.id && s.startedAtMs >= sinceMs)
    .sort((a, b) => a.startedAtMs - b.startedAtMs);
  // Where they are: the slot of each workout in turn, the first matching one after the last.
  let pos = -1;
  let round = 1;
  for (const s of mine) {
    const id = s.source!.dayId;
    const wk = s.source!.week?.number;
    const match = (i: number) => slots[i]!.day.id === id && (wk == null || slots[i]!.week === wk);
    let next = -1;
    for (let i = pos + 1; i < slots.length; i++) if (match(i)) { next = i; break; }
    if (next < 0 && plan.repeats) {
      for (let i = 0; i <= pos; i++) if (match(i)) { next = i; round++; break; }
    }
    if (next >= 0) pos = next;
  }
  let at = pos + 1;
  if (at >= slots.length) {
    if (!plan.repeats) return null;
    at = 0;
    round++;
  }
  // A plan that goes round a set number of times is done after the last.
  if (plan.afterLast?.times && round > plan.afterLast.times) return null;
  const slot = slots[at]!;
  return { weekNumber: slot.week, round, day: slot.day, done: at, total: slots.length };
}

/** A program copied as the lifter's own plan (docs/plan-editor.md): one week repeats, as built-in programs do, and
 * days without weekdays run in order. */
export function asOwnPlan<P extends CoachProgram>(program: P): P {
  const days = program.weeks[0]?.days ?? [];
  const schedule = program.schedule ?? (days.length && days.every((d) => d.weekday != null) ? "weekdays" : "in-order");
  return { ...program, schedule, ...(program.weeks.length === 1 || program.repeats ? { repeats: true } : {}) };
}

/**
 * A block on a split edited in the plan table (docs/plan-editor.md): the plan's weeks back as the block's typed
 * cells. A block keeps one sets × reps × weight per exercise a week, so a week that says more (sets that differ,
 * %, RPE, "+", or not this week) can't be kept: that comes back as an error naming it, and nothing changes.
 * Cells that match the split's own targets aren't kept.
 */
export function blockCellsFromPlan(plan: CoachProgram, split: WorkoutSplit): { ok: true; cells: Record<string, BlockCell> } | { ok: false; error: string } {
  const { tableCell } = planTableFns;
  const cells: Record<string, BlockCell> = {};
  const weeks = [...plan.weeks].sort((a, b) => a.weekNumber - b.weekNumber).map((w) => w.weekNumber);
  for (const day of split.days) for (const pb of day.blocks) {
    if (pb.type !== "strength") continue;
    const t = pb.targets ?? {};
    for (const w of weeks) {
      const c = tableCell(plan, pb.id, w);
      if (!c) continue;
      const say = `${pb.exerciseName}, week ${w}`;
      if (c.none) return { ok: false, error: `${say}: a block on a split can't leave an exercise out of a week. Make it one of your plans for that.` };
      const first = c.sets[0]!;
      const plain = (s: (typeof c.sets)[number]) => s.setType === "normal" && s.percent1RM == null && s.rpe == null && s.repsMin == null && s.durationSec == null && s.distanceM == null;
      if (!c.sets.every((s) => plain(s) && s.reps === first.reps && s.weight === first.weight))
        return { ok: false, error: `${say}: a block on a split keeps one sets × reps × weight a week. Make it one of your plans for sets that differ, %, RPE or "+".` };
      const cell: BlockCell = { sets: c.sets.length, ...(first.reps != null ? { reps: first.reps } : {}), ...(first.weight != null ? { weight: first.weight } : {}) };
      const same = cell.sets === (t.sets ?? 3) && cell.reps === t.reps && cell.weight === t.weight;
      if (!same) cells[`${w}|${day.id}|${pb.id}`] = cell;
    }
  }
  return { ok: true, cells };
}

/**
 * The estimates a round plans from (docs/plan-editor.md, repeat weeks). "Raise the max by a step": the max they
 * had when the plan started, up by the lift's step for each round after the first (5/3/1's training max).
 * Otherwise, LogIt's own estimate as it is now. `atStart` gives the estimates from before the plan started.
 */
export function roundEstimates(
  plan: Pick<CoachProgram, "afterLast" | "workFromPct">,
  round: number,
  now: (name: string) => number | null,
  atStart: (name: string) => number | null,
): (name: string) => number | null {
  if (plan.afterLast?.each !== "step") return now;
  // The step is on the max they work from (90% of it for 5/3/1), so the estimate moves by step ÷ that share.
  const share = plan.workFromPct ?? 1;
  return (name) => {
    const base = atStart(name) ?? now(name);
    return base == null ? null : base + (roundStep(plan, name) * (round - 1)) / share;
  };
}
