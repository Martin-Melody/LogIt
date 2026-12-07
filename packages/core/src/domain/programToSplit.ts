import type { CoachProgram, ProgramBlock, ProgramDay, ProgramSet, ProgramWeek } from "./CoachProgram";
import { dayForWeek } from "./CoachProgram";
import type { PlannedBlock, PlannedCardio, PlannedGroup, PlannedMobility, PlannedStrength, PlannedTargets, SplitDay, WorkoutSplit } from "./WorkoutSplit";
import { createId } from "./ids";
import { nowMs } from "./time";
import { loadFromPercent } from "./oneRepMax";
import { weekTypeOf } from "./weekTypes";

/**
 * One week of a program as a split the lifter owns and can change: the "Copy into a split"
 * on the web's Programs page. A split has no per-set prescriptions, so each exercise keeps
 * its working-set count, one rep target and one weight:
 *
 * - Reps: a fixed count as is; a range takes its top (the built-ins say to add weight once
 *   you reach it); AMRAP has none.
 * - Weight: the first working set's kg, else its % of 1RM worked out from `oneRepMaxKg`
 *   (by exercise name, lower case) when that's known, else none.
 * - Warm-up sets aren't counted. Blocks sharing a superset group become one planned group
 *   whose rounds are the most sets any member had.
 *
 * Days with weekdays on every one become a weekday split; otherwise it's a rotation.
 */
export function programWeekToSplit(
  program: CoachProgram,
  week: ProgramWeek = program.weeks[0]!,
  oneRepMaxKg: Map<string, number> = new Map(),
): WorkoutSplit {
  const now = nowMs();
  // The week as it runs: an exercise replaced from week 2 isn't in week 4 (agent round 23, T5: kept as a plan,
  // the coach's swapped-out squats came back beside their replacement).
  const days = [...(week?.days ?? [])].sort((a, b) => a.orderIndex - b.orderIndex).map((d) => dayForWeek(d, week?.weekNumber ?? 1));
  // A plan says how its days fall; an older program is by weekday when every day has one.
  const byWeekday = program.schedule ? program.schedule === "weekdays" : days.length > 0 && days.every((d) => d.weekday != null);
  return {
    id: createId("split"),
    name: program.name.trim() || "Program",
    archived: false,
    createdAtMs: now,
    updatedAtMs: now,
    days: days.map((d, i) => toSplitDay(d, i, byWeekday, oneRepMaxKg)),
    ...(byWeekday ? { schedule: "weekdays" as const } : {}),
  };
}

function workingSets(sets: ProgramSet[]): ProgramSet[] {
  return [...sets].sort((a, b) => a.orderIndex - b.orderIndex).filter((s) => s.setType !== "warmup");
}

function targetsFor(block: Extract<ProgramBlock, { type: "strength" }>, oneRepMaxKg: Map<string, number>): PlannedTargets | undefined {
  const sets = workingSets(block.sets);
  const first = sets[0];
  const t: PlannedTargets = {};
  if (sets.length > 0) t.sets = sets.length;
  if (first && first.setType !== "amrap") {
    const reps = first.reps ?? first.repsMax ?? first.repsMin;
    if (reps && reps > 0) t.reps = reps;
  }
  if (block.emptyBar) t.emptyBar = true;
  if (first?.weight && first.weight > 0) t.weight = first.weight;
  else if (first?.percent1RM) {
    const e1rm = oneRepMaxKg.get(block.exerciseName.trim().toLowerCase());
    const kg = e1rm ? loadFromPercent(e1rm, first.percent1RM) : null;
    if (kg) t.weight = kg;
  }
  return Object.keys(t).length > 0 ? t : undefined;
}

function toSplitDay(day: ProgramDay, orderIndex: number, byWeekday: boolean, oneRepMaxKg: Map<string, number>): SplitDay {
  const blocks = [...day.blocks].sort((a, b) => a.orderIndex - b.orderIndex);
  const groupIds = new Map<string, string>();
  const groupSets = new Map<string, number>();
  const groupCount = new Map<string, number>();
  for (const b of blocks) if (b.supersetGroup) groupCount.set(b.supersetGroup, (groupCount.get(b.supersetGroup) ?? 0) + 1);
  const groups: PlannedGroup[] = [];

  const planned: PlannedBlock[] = [];
  const push = (b: Omit<PlannedStrength, "orderIndex"> | Omit<PlannedCardio, "orderIndex"> | Omit<PlannedMobility, "orderIndex">) =>
    planned.push({ ...b, orderIndex: planned.length } as PlannedBlock);

  for (const b of blocks) {
    // A circuit becomes its own group: one planned block per member (v2).
    if (b.type === "circuit") {
      const groupId = createId("pgroup");
      groups.push({
        id: groupId, kind: "circuit", rounds: Math.max(1, b.rounds),
        ...(b.roundRestSec != null ? { roundRestMs: b.roundRestSec * 1000 } : {}),
        ...(b.memberRestSec != null ? { memberRestMs: b.memberRestSec * 1000 } : {}),
      });
      for (const m of b.members) {
        if (m.durationSec) {
          push({ type: "mobility", id: createId("pmob"), drillName: m.exerciseName, metric: "hold", perSide: false, targets: { holdSec: m.durationSec }, groupId });
        } else {
          push({ type: "strength", id: createId("pex"), exerciseName: m.exerciseName, ...(m.exerciseId ? { exerciseId: m.exerciseId } : {}), ...(m.reps ? { targets: { reps: m.reps } } : {}), groupId });
        }
      }
      continue;
    }
    // A split has no plugin blocks: those stay in the program.
    if (b.type === "plugin") continue;

    // A "group" of one isn't a superset.
    const key = b.supersetGroup && (groupCount.get(b.supersetGroup) ?? 0) > 1 ? b.supersetGroup : undefined;
    let groupId: string | undefined;
    if (key) {
      groupId = groupIds.get(key) ?? createId("pgroup");
      groupIds.set(key, groupId);
    }
    if (b.type === "cardio") {
      push({ type: "cardio", id: createId("pcardio"), activityName: b.activityName, ...(groupId ? { groupId } : {}) });
      continue;
    }
    if (b.type === "mobility") {
      const metric = b.metric ?? "hold";
      push({
        type: "mobility", id: createId("pmob"), drillName: b.drillName, ...(b.drillId ? { drillId: b.drillId } : {}),
        metric, perSide: !!b.perSide,
        targets: { ...(b.sets ? { sets: b.sets } : {}), ...(metric === "hold" && b.targetSec ? { holdSec: b.targetSec } : {}) },
        ...(groupId ? { groupId } : {}),
      });
      if (key) groupSets.set(key, Math.max(groupSets.get(key) ?? 0, b.sets ?? 0));
      continue;
    }
    // A block type this version doesn't know stays in the program.
    if (b.type !== "strength") continue;
    const targets = targetsFor(b, oneRepMaxKg);
    if (key) groupSets.set(key, Math.max(groupSets.get(key) ?? 0, targets?.sets ?? 0));
    push({
      type: "strength",
      id: createId("pex"),
      exerciseName: b.exerciseName,
      ...(b.exerciseId ? { exerciseId: b.exerciseId } : {}),
      ...(targets ? { targets } : {}),
      ...(groupId ? { groupId } : {}),
    });
  }

  // The group's own settings come along: its name, circuit or superset, and its rests.
  groups.push(...[...groupIds.entries()].map(([key, id]) => {
    const g = day.groups?.find((x) => x.id === key);
    return {
      id, rounds: groupSets.get(key) || 3,
      ...(g?.name ? { label: g.name } : {}),
      ...(g?.kind ? { kind: g.kind } : {}),
      ...(g?.roundRestSec != null ? { roundRestMs: g.roundRestSec * 1000 } : {}),
      ...(g?.memberRestSec != null ? { memberRestMs: g.memberRestSec * 1000 } : {}),
      ...(g?.leadInSec != null ? { leadInMs: g.leadInSec * 1000 } : {}),
    };
  }));
  return {
    id: createId("day"),
    orderIndex,
    ...(day.name?.trim() ? { name: day.name.trim() } : {}),
    blocks: planned,
    ...(groups.length > 0 ? { groups } : {}),
    ...(byWeekday && day.weekday != null ? { weekday: day.weekday } : {}),
    ...(day.rest ? { rest: true } : {}),
    ...(!byWeekday && day.sameDayAsPrevious ? { sameDayAsPrevious: true } : {}),
  };
}

/**
 * A multi-week program followed as the lifter's own block (training blocks B33): week 1 as the split, and each
 * week's own sets and reps as the block's typed numbers, so it runs as written. Weights are left out: they come
 * from the lifter's numbers now, not from when the program was written.
 */
export function programAsBlock(program: CoachProgram): { split: WorkoutSplit; weeks: (import("./weekTypes").WeekType | null)[]; cells: Record<string, { sets?: number; reps?: number }> } {
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const strip = (s: WorkoutSplit): WorkoutSplit => ({ ...s, days: s.days.map((d) => ({ ...d, blocks: d.blocks.map((b) => (b.type === "strength" && b.targets?.weight != null ? { ...b, targets: { ...b.targets, weight: undefined } } : b)) })) });
  const split = strip(programWeekToSplit(program, weeks[0]));
  const cells: Record<string, { sets?: number; reps?: number }> = {};
  weeks.forEach((w, i) => {
    const s = programWeekToSplit(program, w);
    split.days.forEach((day, d) => {
      const other = s.days[d];
      if (!other) return;
      for (const b of day.blocks) {
        if (b.type !== "strength") continue;
        const o = other.blocks.find((x) => x.type === "strength" && x.exerciseName === b.exerciseName) as PlannedStrength | undefined;
        if (!o?.targets) continue;
        const t = o.targets;
        if (i > 0 || t.sets !== b.targets?.sets || t.reps !== b.targets?.reps) cells[`${i + 1}|${day.id}|${b.id}`] = { ...(t.sets ? { sets: t.sets } : {}), ...(t.reps ? { reps: t.reps } : {}) };
      }
    });
  });
  return { split, weeks: weeks.map((w) => weekTypeOf(w)), cells };
}

/** Whether a program's weeks differ (so copying one week into a split would lose the rest). */
export function programWeeksDiffer(program: CoachProgram): boolean {
  const { cells, weeks } = programAsBlock(program);
  const byWeek = new Map<number, string[]>();
  for (const [k, v] of Object.entries(cells)) { const w = Number(k.split("|")[0]); byWeek.set(w, [...(byWeek.get(w) ?? []), `${k.slice(k.indexOf("|"))}=${v.sets}x${v.reps}`]); }
  const sig = (w: number) => (byWeek.get(w) ?? []).sort().join(",");
  return weeks.some((t) => t) || weeks.some((_, i) => i > 0 && sig(i + 1) !== sig(1));
}
