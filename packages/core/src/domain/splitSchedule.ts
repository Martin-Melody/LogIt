import { createId } from "./ids";
import { addDays, dayOfWeek, daysBetween, weekStartIso } from "./dateIso";
import { touchSplit, type PlannedBlock, type PlannedGroup, type SplitDay, type WorkoutSplit } from "./WorkoutSplit";
import { dayIdsDoneOn, localIso, planNextWeek, planWeek, slotEntries, weekdayInWeek, type WeekPlan, type WeekSlot } from "./weekPlan";
export { weekdayInWeek };

/**
 * Which of a weekday split's workouts fall on a date. With `progress.week`, this week and next are Home's
 * (homeWeek: missed workouts asked about, not moved onto today), so Start, the widgets and the split's page
 * offer what Home's card does. Without it, and after next week, each is on its weekday.
 */
function daysOnDate(split: WorkoutSplit, scheduled: SplitDay[], progress: SplitProgress, todayIso: string) {
  const hw = progress.week ? homeWeek(split, progress.week.sessions, todayIso, progress.week.planStartIso) : null;
  const thisMonday = weekStartIso(todayIso);
  const nextMonday = addDays(thisMonday, 7);
  const weekOf = (iso: string) => (weekStartIso(iso) === thisMonday ? hw?.week : weekStartIso(iso) === nextMonday ? hw?.nextWeek : null);
  return (iso: string): SplitDay[] => {
    const slot = weekOf(iso)?.slots.find((s) => s.dateIso === iso);
    if (!slot) return scheduled.filter((d) => weekdayInWeek(d, weekStartIso(iso)) === dayOfWeek(iso));
    const entries = slotEntries(slot);
    // What's still to do on the date; today all done, the ones done.
    const ids = (entries.some((e) => e.state !== "done") ? entries.filter((e) => e.state !== "done") : iso === todayIso ? entries : []).map((e) => e.dayId);
    return ids.map((id) => scheduled.find((d) => d.id === id)).filter((d): d is SplitDay => !!d);
  };
}

/**
 * Move a day to another weekday (or skip it: `to` null) in one week only (round 30 call A: "Move to…",
 * "Skip this day", "Skip it"). Moves from weeks gone by are dropped. A move onto its own weekday is kept:
 * in a week that carries on the day isn't shown on its own weekday, so that's a real move.
 */
export function moveDayInWeek(split: WorkoutSplit, dayId: string, mondayIso: string, to: number | null, own = false): WorkoutSplit {
  return touchSplit({
    ...split,
    days: split.days.map((d) => {
      if (d.id !== dayId) return d;
      const kept = (d.weekMoves ?? []).filter((m) => m.week !== mondayIso && m.week >= addDays(mondayIso, -7));
      // shortcut: one entry a week, so moving a day whose weekday changed "from next week" forgets the weekday
      // it kept (only shows if that week also carries on); keep both entries if that ever matters.
      return { ...d, weekMoves: [...kept, { week: mondayIso, to, ...(own ? { own } : {}) }] };
    }),
  });
}

/**
 * Home's two weeks on a weekday split (round 30 call A, Nina): the one answer to "what's on which date" this
 * week and next. The week strip (both weeks), the Missed box, the Today card's today / Next / Then and the day
 * sheet all read this, so they can't disagree.
 *
 * A workout missed this week is asked about, oldest first ("Do it today" / "Skip it"). Until it's answered it
 * is left out, as if skipped: today is what today would be without it (never another missed workout moved
 * onto today), and next week is as it will be once the rest of this week is done. The split's order still
 * moves on: a missed workout that's skipped opens next week (decision 1).
 */
export type HomeWeek = {
  /** The split as Home reads it: this week's unanswered missed workouts skipped. */
  split: WorkoutSplit;
  /** Missed this week and not done or skipped yet, oldest first: Home asks about the first. */
  missed: WeekSlot[];
  week: WeekPlan;
  nextWeek: WeekPlan;
  /** Today and the next workout, read off the two weeks. */
  plan: SplitPlan;
  /** The workouts after today in both weeks, in date order: the card's Next and Then rows. */
  upcoming: TimelineEntry[];
  /** "N of this": the workouts this week holds as now planned (done, still due, missed and not answered yet). */
  of: number;
};

/** Days without a lift before the next session starts lighter, and before a missed day stops being news. */
export const BREAK_DAYS = 14;

export function homeWeek(
  split: WorkoutSplit,
  sessions: NonNullable<SplitProgress["week"]>["sessions"],
  todayIso: string,
  planStartIso?: string,
): HomeWeek {
  const monday = weekStartIso(todayIso);
  const missed: WeekSlot[] = [];
  let shown = split;
  let week = planWeek(shown, sessions, todayIso, planStartIso);
  // A workout from a day gone by was missed: ask about it, and see what the week is without it (then the next
  // one). Usually it has moved onto today; with today trained it would push tomorrow's along instead.
  const movedOntoToday = () => {
    const t = (dayOfWeek(todayIso) + 6) % 7;
    for (const slot of week.slots) {
      if (slot.dateIso < todayIso) continue;
      const e = slotEntries(slot).find((x) => x.state !== "done" && x.movedFromWeekday !== undefined && (x.movedFromWeekday + 6) % 7 < t);
      // As a slot of its own (one workout): what the Missed box and the strip read.
      if (e) return { dateIso: slot.dateIso, weekday: slot.weekday, ...e };
    }
    return undefined;
  };
  for (let m = movedOntoToday(); m?.dayId && missed.length < 7; m = movedOntoToday()) {
    missed.push(m);
    shown = moveDayInWeek(shown, m.dayId, monday, null);
    week = planWeek(shown, sessions, todayIso, planStartIso);
  }
  // Back after a break: what was missed inside it isn't news (Home says "welcome back" instead).
  const lastMs = Math.max(0, ...sessions.map((s) => s.startedAtMs));
  if (lastMs && daysBetween(localIso(lastMs), todayIso) >= BREAK_DAYS) missed.length = 0;
  const nextWeek = planNextWeek(shown, sessions, todayIso, planStartIso);
  const byId = new Map(split.days.map((d) => [d.id, d]));
  const upcoming: TimelineEntry[] = [...week.slots, ...nextWeek.slots]
    .filter((x) => x.dateIso > todayIso)
    .flatMap((x) => slotEntries(x)
      .filter((e) => e.state !== "done" && e.dayId && byId.has(e.dayId))
      .map((e) => ({ dateIso: x.dateIso, day: byId.get(e.dayId!)!, done: false })));
  const today = week.slots.find((x) => x.dateIso === todayIso);
  const doneIds = dayIdsDoneOn(sessions, todayIso);
  const doneToday = sortedDays(split).filter((d) => doneIds.includes(d.id));
  const laterToday = (today ? slotEntries(today) : []).filter((e) => e.state === "today" && e.dayId && byId.has(e.dayId)).map((e) => byId.get(e.dayId!)!);
  const first = upcoming[0];
  const next = first ? { dateIso: first.dateIso, days: upcoming.filter((e) => e.dateIso === first.dateIso).map((e) => e.day!) } : null;
  return {
    split: shown, missed, week, nextWeek, upcoming,
    of: week.done + week.slots.flatMap(slotEntries).filter((e) => e.state !== "done").length + missed.length,
    // Today done with something that isn't one of the split's days (an empty workout) is a rest day here.
    plan: { doneToday, laterToday, restToday: !laterToday.length && !doneToday.length, next, startNext: laterToday[0] ?? next?.days[0] ?? null },
  };
}

/**
 * The dates that get a workout reminder, read off Home's two weeks so a reminder can't name a workout Home
 * doesn't show: moved and skipped days, renamed days and a workout already done today all follow the plan.
 * From today to the end of next week; `name` is the workouts still to do that date ("Push", "Push and Mobility").
 */
export function reminderDays(hw: Pick<HomeWeek, "week" | "nextWeek">, todayIso: string): { dateIso: string; name: string }[] {
  return [...hw.week.slots, ...hw.nextWeek.slots].flatMap((slot) => {
    const names = slotEntries(slot).filter((e) => e.state !== "done").map((e) => e.dayName ?? "Training");
    return slot.dateIso >= todayIso && names.length ? [{ dateIso: slot.dateIso, name: names.join(" and ") }] : [];
  });
}

/**
 * Where a split puts you on the calendar: what's done today, what's still to do today, and
 * when the next workout is. Two ways a split can run:
 *
 * - **Rotation** (default): the days follow each other whenever you train. Rest days take
 *   up one calendar day each; a day marked `sameDayAsPrevious` is a second workout on the
 *   same day. Workouts never get skipped: miss a day and the plan waits for you. Rest days
 *   do pass on their own, though, so after a long gap you're straight back to training.
 * - **Weekdays**: each day sits on a weekday. The calendar decides; days without a workout
 *   are rest days. Several days on one weekday are several workouts that day.
 */

export type SplitProgress = {
  /** The day done most recently, and the local date it was done. */
  last: { dayId: string; dateIso: string } | null;
  /** Days done today (any order), when known. */
  doneTodayIds?: string[];
  /**
   * Weekday schedules that carry a missed workout forward (plans from onboarding, design
   * canvas O8): the workouts done lately, so this week's days can move (weekPlan.ts).
   * Unset: each workout stays on its weekday.
   */
  week?: { sessions: { startedAtMs: number; source?: { dayId?: string } | null }[]; planStartIso?: string };
};

export type SplitPlan = {
  /** Workout days from this split done today. */
  doneToday: SplitDay[];
  /** Still to do today, in order. */
  laterToday: SplitDay[];
  /** Today is a planned rest day (and nothing's left for today). */
  restToday: boolean;
  /** The next date with a workout after today, and its days. */
  next: { dateIso: string; days: SplitDay[] } | null;
  /** What starting a workout now should start: today's next one, else the next planned. */
  startNext: SplitDay | null;
};

export function sortedDays(split: WorkoutSplit): SplitDay[] {
  return [...split.days].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function isWorkoutDay(day: SplitDay): boolean {
  return !day.rest;
}

/** Rotation slots: each is one calendar day (a rest day, or a workout plus any same-day ones). */
export function rotationSlots(split: WorkoutSplit): SplitDay[][] {
  const slots: SplitDay[][] = [];
  for (const d of sortedDays(split)) {
    const prev = slots.at(-1);
    if (d.sameDayAsPrevious && !d.rest && prev && !prev[0]!.rest) prev.push(d);
    else slots.push([d]);
  }
  return slots;
}

const EMPTY: SplitPlan = { doneToday: [], laterToday: [], restToday: false, next: null, startNext: null };

export function planSplit(split: WorkoutSplit, progress: SplitProgress, todayIso: string): SplitPlan {
  return split.schedule === "weekdays"
    ? planWeekdays(split, progress, todayIso)
    : planRotation(split, progress, todayIso);
}

function doneTodaySet(split: WorkoutSplit, progress: SplitProgress, todayIso: string): Set<string> {
  const ids = new Set(progress.doneTodayIds ?? []);
  // A plan from onboarding knows today's workouts from the workouts themselves (one started
  // straight from onboarding never went through the plan screen that records the rotation).
  if (progress.week) for (const id of dayIdsDoneOn(progress.week.sessions, todayIso)) ids.add(id);
  if (progress.last?.dateIso === todayIso) ids.add(progress.last.dayId);
  // Only days still in the split.
  return new Set([...ids].filter((id) => split.days.some((d) => d.id === id)));
}

function planRotation(split: WorkoutSplit, progress: SplitProgress, todayIso: string): SplitPlan {
  const slots = rotationSlots(split);
  if (!slots.some((s) => !s[0]!.rest)) return EMPTY;
  const done = doneTodaySet(split, progress, todayIso);
  const doneToday = sortedDays(split).filter((d) => done.has(d.id));

  // Start just after the last day done; with nothing done yet, at the first slot today.
  const lastIdx = progress.last ? slots.findIndex((s) => s.some((d) => d.id === progress.last!.dayId)) : -1;
  let laterToday: SplitDay[] = [];
  let k: number;
  let cursor: string;
  if (lastIdx === -1) {
    k = 0;
    cursor = todayIso;
  } else if (progress.last!.dateIso === todayIso) {
    // The rest of today's slot is still for today.
    laterToday = slots[lastIdx]!.filter((d) => !done.has(d.id));
    k = lastIdx + 1;
    cursor = addDays(todayIso, 1);
  } else {
    // A slot left half done on an earlier day ended with that day.
    k = lastIdx + 1;
    cursor = addDays(progress.last!.dateIso, 1);
  }

  let restToday = false;
  let next: SplitPlan["next"] = null;
  // Walk forward; two laps is plenty to find the next workout.
  for (let step = 0; step < slots.length * 2 + 1 && !next; step++) {
    const slot = slots[(k + step) % slots.length]!;
    if (slot[0]!.rest) {
      if (cursor < todayIso) {
        cursor = addDays(cursor, 1); // passed while you were away
        continue;
      }
      if (cursor === todayIso && laterToday.length === 0 && doneToday.length === 0) restToday = true;
      cursor = addDays(cursor, 1);
      continue;
    }
    // A workout waits for you: never earlier than today.
    const date = cursor < todayIso ? todayIso : cursor;
    if (date === todayIso && laterToday.length === 0 && doneToday.length === 0) {
      laterToday = slot.filter((d) => !done.has(d.id));
    } else if (date > todayIso || (date === todayIso && (laterToday.length > 0 || doneToday.length > 0))) {
      // Today is spoken for already, so this is the next one.
      next = { dateIso: date > todayIso ? date : addDays(todayIso, 1), days: slot };
    }
    cursor = addDays(date, 1);
  }

  return { doneToday, laterToday, restToday, next, startNext: laterToday[0] ?? next?.days[0] ?? null };
}

function planWeekdays(split: WorkoutSplit, progress: SplitProgress, todayIso: string): SplitPlan {
  const days = sortedDays(split).filter((d) => !d.rest);
  const scheduled = days.filter((d) => d.weekday != null);
  const done = doneTodaySet(split, progress, todayIso);
  const doneToday = days.filter((d) => done.has(d.id));
  const onDate = daysOnDate(split, scheduled, progress, todayIso);

  const today = onDate(todayIso);
  // With the week known, its slots already say what is still today's (a missed one done today is an extra).
  const laterToday = progress.week ? today.filter((d) => !done.has(d.id)) : openToday(today, doneToday, done);
  let next: SplitPlan["next"] = null;
  for (let i = 1; i <= 7 && !next; i++) {
    const iso = addDays(todayIso, i);
    const ds = onDate(iso);
    if (ds.length) next = { dateIso: iso, days: ds };
  }
  const restToday = scheduled.length > 0 && today.length === 0 && doneToday.length === 0;
  // No weekdays set yet: behave like a plain list so Start still does something useful.
  const fallback = scheduled.length === 0 ? (days.find((d) => !done.has(d.id)) ?? days[0] ?? null) : null;
  return {
    doneToday,
    laterToday,
    restToday,
    next,
    startNext: laterToday[0] ?? next?.days[0] ?? fallback,
  };
}

// ── Editing ─────────────────────────────────────────────────────────────────

function withOrder(days: SplitDay[]): SplitDay[] {
  return days.map((d, i) => (d.orderIndex === i ? d : { ...d, orderIndex: i }));
}

/** A copy of a day (new ids for it, its blocks and groups) straight after it. */
export function duplicateDay(split: WorkoutSplit, dayId: string): { split: WorkoutSplit; copy: SplitDay | null } {
  const days = sortedDays(split);
  const idx = days.findIndex((d) => d.id === dayId);
  if (idx === -1) return { split, copy: null };
  const src = days[idx]!;
  const groupIds = new Map<string, string>((src.groups ?? []).map((g) => [g.id, createId("grp")]));
  const groups: PlannedGroup[] | undefined = src.groups?.map((g) => ({ ...g, id: groupIds.get(g.id)! }));
  const blocks: PlannedBlock[] = src.blocks.map((b) => ({
    ...b,
    id: createId("pb"),
    ...(b.groupId ? { groupId: groupIds.get(b.groupId) ?? b.groupId } : {}),
  }));
  const copy: SplitDay = {
    ...src,
    id: createId("day"),
    name: src.name ? `${src.name} (copy)` : undefined,
    blocks,
    ...(groups ? { groups } : {}),
    // A copy is its own calendar day: in order, and by weekday the next free weekday after it, else
    // none to pick (not two workouts on one weekday by surprise, round 30 Rory).
    sameDayAsPrevious: undefined,
    weekMoves: undefined,
    weekday: src.weekday == null ? undefined : freeWeekdayAfter(days, src.weekday),
  };
  const next = withOrder([...days.slice(0, idx + 1), copy, ...days.slice(idx + 1)]);
  return { split: touchSplit({ ...split, days: next }), copy: next[idx + 1]! };
}

function freeWeekdayAfter(days: SplitDay[], weekday: number): number | undefined {
  for (let i = 1; i < 7; i++) {
    const wd = (weekday + i) % 7;
    if (!days.some((d) => !d.rest && d.weekday === wd)) return wd;
  }
  return undefined;
}

/** A copy of a whole split under a new name: new ids for it and everything in it. */
export function duplicateSplit(split: WorkoutSplit, name = `${split.name} (copy)`): WorkoutSplit {
  const now = Date.now();
  const days = sortedDays(split).map((d) => {
    const groupIds = new Map<string, string>((d.groups ?? []).map((g) => [g.id, createId("grp")]));
    return {
      ...d,
      id: createId("day"),
      blocks: d.blocks.map((b) => ({
        ...b,
        id: createId("pb"),
        ...(b.groupId ? { groupId: groupIds.get(b.groupId) ?? b.groupId } : {}),
      })),
      ...(d.groups ? { groups: d.groups.map((g) => ({ ...g, id: groupIds.get(g.id)! })) } : {}),
    };
  });
  return { ...split, id: createId("split"), name: name.trim() || split.name, archived: false, createdAtMs: now, updatedAtMs: now, days };
}

export function addRestDay(split: WorkoutSplit): WorkoutSplit {
  const days = sortedDays(split);
  return touchSplit({
    ...split,
    days: [...days, { id: createId("day"), orderIndex: days.length, name: "Rest", blocks: [], rest: true }],
  });
}

export function removeDay(split: WorkoutSplit, dayId: string): WorkoutSplit {
  const days = sortedDays(split).filter((d) => d.id !== dayId);
  // The new first day can't be "same day as the one before".
  if (days[0]?.sameDayAsPrevious) days[0] = { ...days[0], sameDayAsPrevious: undefined };
  return touchSplit({ ...split, days: withOrder(days) });
}

export function setScheduleMode(split: WorkoutSplit, mode: WorkoutSplit["schedule"]): WorkoutSplit {
  return touchSplit({ ...split, schedule: mode === "weekdays" ? "weekdays" : undefined });
}

/**
 * A day's weekday. With `fromNextWeekOf` (today), the change starts next week (call A, board A3): this
 * week the day stays where it was (a day new to the week is skipped this week).
 */
export function setDayWeekday(split: WorkoutSplit, dayId: string, weekday: number | null, fromNextWeekOf?: string): WorkoutSplit {
  const day = split.days.find((d) => d.id === dayId);
  const monday = fromNextWeekOf ? weekStartIso(fromNextWeekOf) : null;
  const keep = monday && day && !day.weekMoves?.some((m) => m.week === monday) ? (day.weekday ?? null) : undefined;
  const next = touchSplit({
    ...split,
    days: split.days.map((d) => (d.id === dayId ? { ...d, weekday: weekday ?? undefined } : d)),
  });
  return monday && keep !== undefined ? moveDayInWeek(next, dayId, monday, keep, true) : next;
}

export function setSameDayAsPrevious(split: WorkoutSplit, dayId: string, on: boolean): WorkoutSplit {
  return touchSplit({
    ...split,
    days: split.days.map((d) => (d.id === dayId ? { ...d, sameDayAsPrevious: on || undefined } : d)),
  });
}

/**
 * Switching to weekdays: give days without one the next free weekday from Monday, rest days
 * dropped out of the count, so a 4-day Upper/Lower lands on Mon/Tue/Wed/Thu to adjust from.
 */
export function suggestWeekdays(split: WorkoutSplit): WorkoutSplit {
  const order = [1, 2, 3, 4, 5, 6, 0];
  let pos = 0;
  const days = sortedDays(split).map((d) => {
    if (d.rest) {
      pos++;
      return d;
    }
    if (d.weekday != null) return d;
    const wd = order[(d.sameDayAsPrevious ? Math.max(0, pos - 1) : pos) % 7]!;
    if (!d.sameDayAsPrevious) pos++;
    return { ...d, weekday: wd };
  });
  return touchSplit({ ...split, days });
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** A workout day's number among the split's workout days (rest days aren't counted). */
export function dayNumber(split: Pick<WorkoutSplit, "days">, dayId: string): number | null {
  const workouts = [...split.days].filter((d) => !d.rest).sort((a, b) => a.orderIndex - b.orderIndex);
  const i = workouts.findIndex((d) => d.id === dayId);
  return i === -1 ? null : i + 1;
}

/** "Day 2 — Lower", "Day 2" unnamed, "Rest day" for a rest day. */
export function splitDayTitle(split: Pick<WorkoutSplit, "days">, day: Pick<SplitDay, "id" | "name" | "rest" | "orderIndex">): string {
  if (day.rest) return "Rest day";
  const n = dayNumber(split, day.id) ?? day.orderIndex + 1;
  // A day already called "Day 1" (a coach program day with no name) isn't "Day 1 — Day 1" (bug hunt 4.18).
  if (day.name && /^day\s*\d+$/i.test(day.name.trim())) return day.name.trim();
  return day.name ? `Day ${n} — ${day.name}` : `Day ${n}`;
}

/** The day's name, else "Day N". */
export function splitDayName(split: Pick<WorkoutSplit, "days">, day: Pick<SplitDay, "id" | "name" | "rest" | "orderIndex">): string {
  if (day.rest) return "Rest day";
  return day.name?.trim() || `Day ${dayNumber(split, day.id) ?? day.orderIndex + 1}`;
}

// ── Timeline ────────────────────────────────────────────────────────────────

/** One page of the coming days: a workout on a date, or a rest day (`day: null`). */
export type TimelineEntry = { dateIso: string; day: SplitDay | null; done: boolean };

/**
 * Today and the days ahead, one entry per workout (two on a day = two entries) and one per
 * rest day. In order: until the split comes round again. By weekday: the next 7 days. Empty
 * when there's nothing to place (no workouts, or no weekdays set yet).
 */
export function splitTimeline(split: WorkoutSplit, progress: SplitProgress, todayIso: string): TimelineEntry[] {
  return split.schedule === "weekdays"
    ? weekdayTimeline(split, progress, todayIso)
    : rotationTimeline(split, progress, todayIso);
}

function rotationTimeline(split: WorkoutSplit, progress: SplitProgress, todayIso: string): TimelineEntry[] {
  const slots = rotationSlots(split);
  const n = slots.length;
  if (!slots.some((s) => !s[0]!.rest)) return [];
  const done = doneTodaySet(split, progress, todayIso);
  const out: TimelineEntry[] = [];
  const lastIdx = progress.last ? slots.findIndex((s) => s.some((d) => d.id === progress.last!.dayId)) : -1;

  let k: number;
  let cursor: string;
  if (lastIdx !== -1 && progress.last!.dateIso === todayIso) {
    // Today's slot: what's done and what's still to come.
    const slot = slots[lastIdx]!;
    // A day done today from elsewhere in the split (picked by hand) leads the page list.
    for (const d of sortedDays(split)) if (done.has(d.id) && !slot.includes(d)) out.push({ dateIso: todayIso, day: d, done: true });
    for (const d of slot) out.push({ dateIso: todayIso, day: d, done: done.has(d.id) });
    k = lastIdx + 1;
    cursor = addDays(todayIso, 1);
  } else {
    k = lastIdx === -1 ? 0 : lastIdx + 1;
    cursor = lastIdx === -1 ? todayIso : addDays(progress.last!.dateIso, 1);
    // Rest days that passed while you were away are gone.
    let guard = 0;
    while (slots[k % n]![0]!.rest && cursor < todayIso && guard++ < n) {
      cursor = addDays(cursor, 1);
      k++;
    }
    const slot = slots[k % n]!;
    if (slot[0]!.rest) out.push({ dateIso: todayIso, day: null, done: false });
    else for (const d of slot) out.push({ dateIso: todayIso, day: d, done: false });
    k++;
    cursor = addDays(todayIso, 1);
  }

  // The rest of one lap, so the split comes round once.
  for (let s = 0; s < n - 1; s++) {
    const slot = slots[(k + s) % n]!;
    if (slot[0]!.rest) out.push({ dateIso: cursor, day: null, done: false });
    else for (const d of slot) out.push({ dateIso: cursor, day: d, done: false });
    cursor = addDays(cursor, 1);
  }
  return out;
}

/**
 * Today's scheduled workouts still to do. A workout from another weekday done today stands
 * in for one of today's (you swapped days), so it isn't asked for twice.
 */
function openToday(today: SplitDay[], doneToday: SplitDay[], done: Set<string>): SplitDay[] {
  const swappedIn = doneToday.filter((d) => !today.includes(d)).length;
  return today.filter((d) => !done.has(d.id)).slice(swappedIn);
}

function weekdayTimeline(split: WorkoutSplit, progress: SplitProgress, todayIso: string): TimelineEntry[] {
  const days = sortedDays(split).filter((d) => !d.rest);
  const scheduled = days.filter((d) => d.weekday != null);
  if (scheduled.length === 0) return [];
  const done = doneTodaySet(split, progress, todayIso);
  const onDate = daysOnDate(split, scheduled, progress, todayIso);
  const out: TimelineEntry[] = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDays(todayIso, i);
    const onDay = onDate(iso);
    if (i === 0) {
      // Something from another weekday done today shows as done, first, and takes the
      // place of one of today's own.
      const doneToday = days.filter((d) => done.has(d.id));
      for (const d of doneToday) if (!onDay.includes(d)) out.push({ dateIso: iso, day: d, done: true });
      const open = new Set(openToday(onDay, doneToday, done));
      for (const d of onDay) {
        if (done.has(d.id)) out.push({ dateIso: iso, day: d, done: true });
        else if (open.has(d)) out.push({ dateIso: iso, day: d, done: false });
      }
      if (out.length === 0) out.push({ dateIso: iso, day: null, done: false });
      continue;
    }
    if (onDay.length === 0) out.push({ dateIso: iso, day: null, done: false });
    else for (const d of onDay) out.push({ dateIso: iso, day: d, done: false });
  }
  return out;
}

/**
 * The page the card opens on: today. Today's next workout still to do if there is one,
 * else today's first page (a done workout or a rest day). The timeline starts today.
 */
export function defaultTimelineIndex(timeline: TimelineEntry[], _plan?: SplitPlan): number {
  if (timeline.length === 0) return 0;
  const today = timeline[0]!.dateIso;
  const open = timeline.findIndex((e) => e.dateIso === today && e.day && !e.done);
  return open === -1 ? 0 : open;
}

/** The first workout still to do after the given page. */
export function nextWorkoutAfter(timeline: TimelineEntry[], index: number): TimelineEntry | null {
  return timeline.slice(index + 1).find((e) => e.day && !e.done) ?? null;
}
