// This week of a split on a weekday schedule (design canvas O7 and O8): which workouts are
// done, which is today, and what happens to a missed one. A missed workout isn't dropped and
// nothing breaks: the rest of the week's workouts keep their order and move forward onto the
// next free days ("Lower A is today instead"). If they no longer fit before Sunday, the ones
// left over are said so, and next week starts clean.
import { addDays, dayOfWeek, weekStartIso } from "./dateIso";
import type { SplitDay, WorkoutSplit } from "./WorkoutSplit";

/** One workout on a date. */
export type WeekEntry = {
  dayId?: string;
  dayName?: string;
  state: "done" | "today" | "planned";
  /** Set when the workout was planned for another day and moved here. */
  movedFromWeekday?: number;
};

export type WeekSlot = {
  dateIso: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** The plan's workout on this day (after any moves), or the one done on it. With several on one date, the
   * first still to do (else the first done); the rest are in `others`. */
  dayId?: string;
  dayName?: string;
  state: "done" | "today" | "planned" | "rest";
  /** Set when the workout was planned for another day and moved here. */
  movedFromWeekday?: number;
  /** The date's further workouts: a plan with two on one weekday (Push and Mobility on Monday). */
  others?: WeekEntry[];
};

/** Every workout on a slot's date: the ones still to do first, then the ones done. None on a rest day. */
export function slotEntries(slot: WeekSlot): WeekEntry[] {
  if (slot.state === "rest") return [];
  const { dayId, dayName, state, movedFromWeekday } = slot;
  return [{ dayId, dayName, state, ...(movedFromWeekday !== undefined ? { movedFromWeekday } : {}) }, ...(slot.others ?? [])];
}

export type WeekPlan = {
  /** Monday to Sunday. */
  slots: WeekSlot[];
  done: number;
  /** Workouts in the plan this week. */
  planned: number;
  remaining: number;
  /** Days left this week, today included. */
  daysLeft: number;
  moves: { dayId: string; dayName: string; fromWeekday: number; toWeekday: number }[];
  /** Workouts that no longer fit this week. */
  leftOver: { dayId: string; dayName: string }[];
  /** Done, plus the ones laid out today or on the plan's own days: what a first week asks for
   * (a Thursday start on Mon/Wed/Fri isn't asked to train Thu, Fri and Sat). */
  onSchedule: number;
  /** Workouts skipped this week ("Skip this day"), with the weekday they'd have been on. */
  skipped: { dayId: string; dayName: string; weekday: number }[];
  /** Last week's workouts not done that open this week, the order moving on (round 30, Nora). */
  carriedOver: { dayId: string; dayName: string }[];
};

type DoneSession = { startedAtMs: number; source?: { dayId?: string } | null };

/** A day's weekday in the week starting `mondayIso`: that week's move if it has one (null = skipped that week). */
export function weekdayInWeek(day: Pick<SplitDay, "weekday" | "weekMoves">, mondayIso: string): number | null | undefined {
  const m = day.weekMoves?.find((x) => x.week === mondayIso);
  return m ? m.to : day.weekday;
}

/** Monday-first position of a weekday (Monday 0 … Sunday 6). */
const pos = (weekday: number) => (weekday + 6) % 7;

/** A week's workouts one to a row: each of a date's workouts as a slot of its own (rest days left out). */
export function workoutSlots(slots: WeekSlot[]): WeekSlot[] {
  return slots.flatMap((x) => slotEntries(x).map((e) => ({ dateIso: x.dateIso, weekday: x.weekday, ...e })));
}

/**
 * The week's workouts, the split going on from the last one done the week before (within a week of it),
 * each put on the plan's weekdays in order: the week opens with the workout after it. `head`: the ones dealt
 * before the plan's first (C left undone on Sunday after B: C, A, B; round 30, Nora). This replaces O8's
 * "next week starts clean": the order moves on (call A).
 */
function carryOn(workouts: SplitDay[], sessions: DoneSession[], mondayIso: string): { list: SplitDay[]; head: SplitDay[] } {
  const before = sessions
    .filter((s) => { const d = localIso(s.startedAtMs); return d < mondayIso && d >= addDays(mondayIso, -7) && workouts.some((w) => w.id === s.source?.dayId); })
    .sort((a, b) => b.startedAtMs - a.startedAtMs)[0];
  const k = before ? (workouts.findIndex((w) => w.id === before.source?.dayId) + 1) % workouts.length : 0;
  if (k === 0) return { list: workouts, head: [] };
  const weekdays = workouts.map((w) => w.weekday!);
  return { list: [...workouts.slice(k), ...workouts.slice(0, k)].map((d, i) => ({ ...d, weekday: weekdays[i]! })), head: workouts.slice(k) };
}

/** The split days done on a local date, from the workouts' sources. */
export function dayIdsDoneOn(sessions: DoneSession[], iso: string): string[] {
  return sessions.filter((s) => localIso(s.startedAtMs) === iso).map((s) => s.source?.dayId).filter((id): id is string => !!id);
}

function localIso(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayLabel(split: WorkoutSplit, day: SplitDay): string {
  return day.name?.trim() || `Day ${split.days.filter((d) => !d.rest).findIndex((d) => d.id === day.id) + 1}`;
}

/**
 * The week containing `todayIso` for a split on a weekday schedule. `sessions` are the
 * workouts done (any week; this week's are picked out by local date).
 */
export function planWeek(
  split: WorkoutSplit,
  sessions: DoneSession[],
  todayIso: string,
  /** When the plan started: its workouts on days before that are laid out, but not "moved". */
  planStartIso?: string,
): WeekPlan {
  const monday = weekStartIso(todayIso);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const t = pos(dayOfWeek(todayIso));
  const moveOf = (d: SplitDay) => d.weekMoves?.find((x) => x.week === monday);
  const inOrder = (a: SplitDay, b: SplitDay) => pos(a.weekday!) - pos(b.weekday!) || a.orderIndex - b.orderIndex;
  const days = split.days.filter((d) => !d.rest);
  // The week's shape: each on its weekday (the one kept for this week when it changed "from next week"), in
  // the week's order: a split whose days aren't listed in weekday order laid Monday's workout on Saturday.
  const shape = days.map((d) => { const m = moveOf(d); return { d, wd: m?.own ? m.to : d.weekday }; });
  // The split carries on from the last workout done before this week (decision 1, Martin 2026-11-30: a
  // workout before the first week counts): weekdays say when, the split's order says what, so Push on
  // Sunday makes Monday the day after Push, not Push again.
  const shaped = shape.filter((x) => x.wd != null).map((x) => ({ ...x.d, weekday: x.wd! })).sort(inOrder);
  const { list: carried, head } = carryOn(shaped, sessions, monday);
  // Each day's own weekday this week (where the lifter put it, if they moved it): a day dealt an earlier one
  // by carry-on isn't missed until its own has gone by.
  const ownOf = new Map(shaped.map((d) => [d.id, d.weekday]));
  // Then the lifter's move or skip for this week, on the week as it's shown: moving a day after carry-on
  // re-dealt the weekdays used to re-deal them again, so the moved day stayed put and another one moved.
  const ofWeek = [...carried, ...shape.filter((x) => x.wd == null).map((x) => x.d)].map((d) => {
    const m = moveOf(d);
    return { d, wd: m && !m.own ? m.to : carried.includes(d) ? d.weekday : m?.to };
  });
  const workouts = ofWeek.filter((x) => x.wd != null).map((x) => ({ ...x.d, weekday: x.wd! })).sort(inOrder);
  for (const x of ofWeek) if (moveOf(x.d) && !moveOf(x.d)!.own && x.wd != null) ownOf.set(x.d.id, x.wd);
  /** Where a day not done yet is due: its dealt day, or once that's gone by, its own weekday if that's still
   * to come (Push done Sunday deals Legs to Monday; on Wednesday, Legs's own day, nothing was missed). */
  const due = (d: SplitDay) => { const dealt = pos(d.weekday!), own = pos(ownOf.get(d.id) ?? d.weekday!); return dealt >= t ? dealt : own >= t ? own : Math.max(dealt, own); };
  const skipped = ofWeek
    .filter((x) => x.wd === null && x.d.weekday != null)
    .map((x) => ({ dayId: x.d.id, dayName: dayLabel(split, x.d), weekday: x.d.weekday! }));

  const thisWeek = sessions.filter((s) => dates.includes(localIso(s.startedAtMs)));
  const doneIds = new Set(thisWeek.map((s) => s.source?.dayId).filter((id): id is string => !!id));
  const doneOn = new Map<number, DoneSession[]>();
  for (const s of [...thisWeek].sort((a, b) => a.startedAtMs - b.startedAtMs)) {
    const i = dates.indexOf(localIso(s.startedAtMs));
    doneOn.set(i, [...(doneOn.get(i) ?? []), s]);
  }

  // A device that didn't make the plan has no start saved: the split's own date is the start.
  const start = planStartIso ?? (split.createdAtMs ? localIso(split.createdAtMs) : undefined);
  // Carried over: due last week (the plan ran all of it) and not done then.
  const lastWeek = new Set(sessions.filter((s) => { const d = localIso(s.startedAtMs); return d < monday && d >= addDays(monday, -7); }).map((s) => s.source?.dayId));
  const carriedOver = !start || start <= addDays(monday, -7)
    ? head.filter((d) => !lastWeek.has(d.id)).map((d) => ({ dayId: d.id, dayName: dayLabel(split, d) })) : [];
  // Lay the workouts not done yet onto today and the days after it, in that order, each on
  // its own day or the first free day after the one before it.
  const remaining = workouts.filter((d) => !doneIds.has(d.id));
  // Several on one date when the plan puts several on one weekday: day-mates stay together.
  const placed = new Map<number, { day: SplitDay; fromWeekday?: number }[]>();
  const put = (i: number, p: { day: SplitDay; fromWeekday?: number }) => placed.set(i, [...(placed.get(i) ?? []), p]);
  const mates = (a: SplitDay, b: SplitDay) => a.id !== b.id && a.weekday === b.weekday;
  /** Its day-mate was done today: it's still today's (Push done, Mobility to go), not tomorrow's. */
  const mateDoneToday = (day: SplitDay) => (doneOn.get(t) ?? []).some((s) => workouts.some((w) => w.id === s.source?.dayId && mates(w, day)));
  let prev: { day: SplitDay; at: number } | null = null;
  const moves: WeekPlan["moves"] = [];
  const leftOver: WeekPlan["leftOver"] = [];
  let pointer = doneOn.has(t) ? t + 1 : t;
  let notDue = 0;
  // The week the plan started in: today and the lifter's own days after it, in the split's order. What
  // doesn't fit isn't asked for (Mon/Wed/Fri joined on Wednesday: B on Friday, not Thursday; round 27).
  const firstWeek = !!start && start > monday;
  const ownDays = new Set(workouts.map((d) => pos(d.weekday!)));
  for (const day of remaining) {
    const withMate: number | undefined = mateDoneToday(day) ? t : prev && mates(prev.day, day) ? prev.at : undefined;
    if (firstWeek) {
      let at: number = withMate ?? pointer;
      while (withMate === undefined && at < 7 && (doneOn.has(at) || (at !== t && !ownDays.has(at)))) at++;
      if (at > 6) notDue++;
      else put(at, { day }), (pointer = Math.max(pointer, at + 1)), (prev = { day, at });
      continue;
    }
    const original = due(day);
    let at = withMate ?? Math.max(pointer, original);
    // Pushed off its dealt day by the one before it: its own weekday, when that's still ahead.
    const own = pos(ownOf.get(day.id) ?? day.weekday!);
    if (withMate === undefined) {
      if (at !== original && own > at) at = own;
      while (doneOn.has(at) && at < 7) at++;
    }
    if (at > 6) {
      // Its day came before the plan started, so it was never due: not "won't fit this week".
      if (start && dates[original]! < start) {
        notDue++;
        continue;
      }
      leftOver.push({ dayId: day.id, dayName: dayLabel(split, day) });
      continue;
    }
    // A workout whose day came before the plan started wasn't missed: never "Wednesday's
    // workout moved" to someone who joined on Thursday.
    const moved = at !== original && at !== own && (!start || dates[original]! >= start);
    const from = (original + 1) % 7;
    put(at, { day, fromWeekday: moved ? from : undefined });
    if (moved) moves.push({ dayId: day.id, dayName: dayLabel(split, day), fromWeekday: from, toWeekday: (at + 1) % 7 });
    pointer = Math.max(pointer, at + 1);
    prev = { day, at };
  }

  // Only a workout missed after the plan started moves things: one laid out late because the
  // plan began mid-week (and whatever it pushes along) isn't "moved".
  const missed = remaining.some((d) => due(d) < t && (!start || dates[due(d)]! >= start));
  if (!missed) {
    moves.length = 0;
    for (const p of [...placed.values()].flat()) delete p.fromWeekday;
  }

  const planDaysDone = (ss: DoneSession[]) => workouts.filter((d) => ss.some((s) => s.source?.dayId === d.id));
  const slots: WeekSlot[] = dates.map((dateIso, i) => {
    const weekday = (i + 1) % 7;
    const todo: WeekEntry[] = (placed.get(i) ?? []).map((p) => ({
      dayId: p.day.id, dayName: dayLabel(split, p.day),
      state: i === t ? "today" : "planned",
      ...(p.fromWeekday !== undefined ? { movedFromWeekday: p.fromWeekday } : {}),
    }));
    const sessionsOn = doneOn.get(i) ?? [];
    const doneDays = planDaysDone(sessionsOn);
    // A day trained with something that isn't one of the plan's workouts is still a day done.
    const done: WeekEntry[] = doneDays.length
      ? doneDays.map((d) => ({ dayId: d.id, dayName: dayLabel(split, d), state: "done" }))
      : sessionsOn.length ? [{ dayId: undefined, dayName: undefined, state: "done" }] : [];
    const [first, ...others] = [...todo, ...done];
    if (!first) return { dateIso, weekday, state: "rest" };
    return { dateIso, weekday, ...first, ...(others.length ? { others } : {}) };
  });
  // A day counts once, and each further plan workout done on it counts too (two on Monday are two done).
  const doneCount = [...doneOn.values()].reduce((n, ss) => n + Math.max(1, planDaysDone(ss).length), 0);

  return {
    slots,
    done: doneCount,
    planned: workouts.length,
    remaining: remaining.length - notDue,
    daysLeft: 7 - t,
    moves,
    leftOver,
    onSchedule: doneCount + [...placed].filter(([i]) => i === t || workouts.some((d) => pos(d.weekday!) === i)).reduce((n, [, ps]) => n + ps.length, 0),
    skipped,
    carriedOver,
  };
}

/**
 * Next week, as Home's strip and Today card show it: it carries on from this week's last workout (decision 1),
 * so while this week still has workouts to do it's shown as it will be once they're done.
 */
export function planNextWeek(split: WorkoutSplit, sessions: DoneSession[], todayIso: string, planStartIso?: string): WeekPlan {
  const now = planWeek(split, sessions, todayIso, planStartIso);
  const toDo = now.slots.flatMap((x) => slotEntries(x)
    .filter((e) => e.state !== "done" && e.dayId)
    // In the day's order, so the last of two on one date is the one next week carries on from.
    .map((e, i) => ({ startedAtMs: new Date(`${x.dateIso}T12:00:00`).getTime() + i, source: { dayId: e.dayId } })));
  const next = planWeek(split, [...sessions, ...toDo], addDays(weekStartIso(todayIso), 7), planStartIso);
  // Nothing in it is today.
  const later = <T extends { state: string }>(x: T): T => (x.state === "today" ? { ...x, state: "planned" } : x);
  return { ...next, slots: next.slots.map((x) => ({ ...later(x), ...(x.others ? { others: x.others.map(later) } : {}) })) };
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];

/**
 * The line under the week: "Tuesday's workout moved to today. Three to go, three days left."
 * Never "missed", never red.
 */
export function weekPlanLine(plan: WeekPlan, todayWeekday: number, target?: number): string {
  // "To go" counts toward this week's target when it's lower than the plan ("Make it 3").
  const toGo = target === undefined ? plan.remaining : Math.min(plan.remaining, Math.max(0, target - plan.done));
  const parts: string[] = [];
  const toToday = plan.moves.find((m) => m.toWeekday === todayWeekday);
  if (toToday) parts.push(`${WEEKDAY_NAMES[toToday.fromWeekday]}'s workout moved to today.`);
  else if (plan.moves.length) parts.push(`${WEEKDAY_NAMES[plan.moves[0]!.fromWeekday]}'s workout moved to ${WEEKDAY_NAMES[plan.moves[0]!.toWeekday]}.`);
  if (plan.leftOver.length) {
    parts.push(`${plan.leftOver.map((d) => d.dayName).join(" and ")} won't fit this week.`);
  } else if (toGo === 0) {
    parts.push("All done this week.");
  } else {
    const left = plan.daysLeft === 1 ? "today left" : `${NUMBER_WORDS[plan.daysLeft]?.toLowerCase() ?? plan.daysLeft} days left`;
    parts.push(`${NUMBER_WORDS[toGo] ?? toGo} to go, ${left}.`);
  }
  return parts.join(" ");
}
