// A lifter's own block (training blocks plan, "The block"; canvas B1–B9, B46–B48, B58–B60): a few weeks
// wrapped around a plan (their split, or nothing), each week with a type (normal, deload, heavy…), and what
// happens at the end. Called Mesocycle in code because "block" already means a workout block; the app says
// Block. Week types are the coach's (weekTypes.ts): one definition for coaches and lifters.

import { WEEK_TYPES, sessionWeek, type SessionWeek, type WeekType } from "./weekTypes";
import type { WorkoutSplit } from "./WorkoutSplit";
import { rotationSlots } from "./splitSchedule";
import { createId } from "./ids";

export type BlockDeload = "planned" | "when-needed" | "off";
export type BlockTemplateId = "build-deload" | "strength" | "find-first" | "own";

export type Mesocycle = {
  id: string;
  /** "Strength block"; unset = the split's name + " block". */
  name?: string;
  plan: { kind: "none" } | { kind: "split"; splitId: string } | { kind: "program"; programId: string };
  /** The block planner: a template, or later "when-needed", the 5/3/1 wave, a plugin. */
  planner: { id: string; prefs?: { deload?: BlockDeload } & Record<string, unknown> };
  /** One entry per week, null = normal; 1–16 long. */
  weeks: (WeekType | null)[];
  /** Weeks the lifter changed by hand; the planner leaves them alone. */
  pinnedWeeks?: number[];
  /** Monday of week 1. Unset = a draft. */
  startedAtMs?: number;
  /** Waiting: a break, or a coach's program took over. */
  pausedAtMs?: number;
  /** Why it waits, for what Home says. */
  pausedFor?: "break" | "coach";
  endedAtMs?: number;
  endsWith: "ask" | "repeat";
  /** Which time round this is (Run it again): 2, 3… */
  round?: number;
  /** A queued block (seasons, later). */
  next?: string;
  createdAtMs: number;
  updatedAtMs: number;
  deletedAtMs?: number;
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** A block waits on its own after this long without a workout (B8). */
export const BREAK_DAYS = 10;

/** Local Monday 00:00 of the week `ms` falls in. */
export function mondayOf(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** The Monday after `ms` (today when it is a Monday morning: "from Monday" means the next week's start). */
export function nextMonday(ms: number): number {
  const m = mondayOf(ms);
  return m + WEEK;
}

const type = (k: Exclude<keyof typeof WEEK_TYPES, "normal">): WeekType => {
  const { label: _l, text: _t, ...t } = WEEK_TYPES[k];
  return t;
};

/** The four shapes setup offers (B4), each a built-in block planner. */
export const BLOCK_TEMPLATES: { id: BlockTemplateId; label: string; text: string; length: number }[] = [
  { id: "build-deload", label: "Build and deload", text: "Weeks that build, then a deload", length: 5 },
  { id: "strength", label: "Strength", text: "Weeks that build, a heavy week, a deload", length: 5 },
  { id: "find-first", label: "Find weights first", text: "Find your weights, weeks that build, a deload", length: 5 },
  { id: "own", label: "Your own", text: "Choose each week", length: 5 },
];

export function templateLabel(id: string): string {
  return BLOCK_TEMPLATES.find((t) => t.id === id)?.label ?? id;
}

/** What a template plans for `length` weeks. "When I need it" and "Off" plan no deload; a when-needed
 * block asks for one when lifts stall (phase 3). */
export function templateWeeks(id: string, length: number, deload: BlockDeload = "planned"): (WeekType | null)[] {
  const n = Math.max(1, Math.min(16, Math.round(length)));
  const weeks: (WeekType | null)[] = Array.from({ length: n }, () => null);
  const last = deload === "planned" && n >= 2;
  if (last) weeks[n - 1] = type("deload");
  if (id === "strength" && n >= (last ? 3 : 2)) weeks[n - (last ? 2 : 1)] = type("heavy");
  if (id === "find-first" && n >= 2) weeks[0] = type("find");
  return weeks;
}

/** The planner's weeks again for a new length or deload choice; weeks changed by hand stay. */
export function replanWeeks(m: Mesocycle, length = m.weeks.length, deload = m.planner.prefs?.deload ?? "planned"): Mesocycle {
  const planned = m.planner.id === "own"
    ? Array.from({ length }, (_, i) => (i < m.weeks.length ? m.weeks[i]! : null))
    : templateWeeks(m.planner.id, length, deload);
  const pinned = (m.pinnedWeeks ?? []).filter((w) => w <= length);
  const weeks = planned.map((w, i) => (pinned.includes(i + 1) ? m.weeks[i] ?? null : w));
  return { ...m, weeks, pinnedWeeks: pinned, planner: { ...m.planner, prefs: { ...m.planner.prefs, deload } } };
}

/** A new block (not saved). Starts next Monday unless told otherwise; a draft when `startAtMs` is null. */
export function newMesocycle(input: {
  plan: Mesocycle["plan"];
  template?: string;
  length?: number;
  deload?: BlockDeload;
  endsWith?: Mesocycle["endsWith"];
  name?: string;
  startAtMs?: number | null;
  nowMs: number;
}): Mesocycle {
  const template = input.template ?? "build-deload";
  const deload = input.deload ?? "planned";
  return {
    id: createId("meso"),
    ...(input.name ? { name: input.name } : {}),
    plan: input.plan,
    planner: { id: template, prefs: { deload } },
    weeks: templateWeeks(template, input.length ?? 5, deload),
    ...(input.startAtMs === null ? {} : { startedAtMs: mondayOf(input.startAtMs ?? nextMonday(input.nowMs)) }),
    endsWith: input.endsWith ?? "ask",
    createdAtMs: input.nowMs,
    updatedAtMs: input.nowMs,
  };
}

/** Change one week's type by hand (B5, B24 "Make it a normal week"); the planner leaves it alone after. */
export function setBlockWeek(m: Mesocycle, week: number, t: WeekType | null, nowMs: number): Mesocycle {
  if (week < 1 || week > m.weeks.length) return m;
  const weeks = m.weeks.map((w, i) => (i === week - 1 ? (t && t.kind !== "normal" ? t : null) : w));
  return { ...m, weeks, pinnedWeeks: [...new Set([...(m.pinnedWeeks ?? []), week])].sort((a, b) => a - b), updatedAtMs: nowMs };
}

export type BlockStatus = "draft" | "upcoming" | "running" | "paused" | "done" | "ended";

/** A split workout this block counts: done, from that split. */
type Done = { startedAtMs: number; endedAtMs?: number | null; source?: { kind?: string; parentId?: string } | null };

/** Which week of the block `atMs` is in (1-based; past the end = length + 1…). Weekday splits and no split
 * count calendar weeks from the start; a rotation counts passes through its training days, since rotations
 * wait for you. A paused block stays in the week it paused in. */
export function blockWeekNumber(m: Mesocycle, atMs: number, split?: WorkoutSplit | null, sessions: Done[] = []): number {
  if (!m.startedAtMs) return 1;
  const at = m.pausedAtMs ?? atMs;
  if (m.plan.kind === "split" && split && (split.schedule ?? "rotation") === "rotation") {
    const perPass = rotationSlots(split).filter((s) => !s[0]!.rest).length || 1;
    const done = sessions.filter((s) => s.endedAtMs != null && s.startedAtMs >= m.startedAtMs! && s.startedAtMs <= at
      && s.source?.kind === "split" && s.source.parentId === split.id).length;
    return Math.floor(done / perPass) + 1;
  }
  return Math.floor(Math.round((mondayOf(at) - m.startedAtMs) / DAY) / 7) + 1;
}

export function blockStatus(m: Mesocycle, atMs: number, week?: number): BlockStatus {
  if (!m.startedAtMs) return "draft";
  if (m.endedAtMs != null) return "ended";
  if (m.pausedAtMs != null) return "paused";
  if (m.startedAtMs > atMs) return "upcoming";
  if ((week ?? blockWeekNumber(m, atMs)) > m.weeks.length) return "done";
  return "running";
}

export type BlockToday = {
  block: Mesocycle;
  status: BlockStatus;
  /** 1-based, at most the block's length. */
  number: number;
  of: number;
  type: WeekType | null;
  /** What goes on a workout done now (SessionSource.week). */
  week: SessionWeek;
  /** The week's Monday (calendar blocks). */
  weekStartMs?: number;
};

export function blockToday(m: Mesocycle, atMs: number, split?: WorkoutSplit | null, sessions: Done[] = []): BlockToday {
  const raw = blockWeekNumber(m, atMs, split, sessions);
  const status = blockStatus(m, atMs, raw);
  const number = Math.max(1, Math.min(raw, m.weeks.length));
  const t = m.weeks[number - 1] ?? null;
  const calendar = !(m.plan.kind === "split" && split && (split.schedule ?? "rotation") === "rotation");
  return {
    block: m, status, number, of: m.weeks.length, type: t,
    week: sessionWeek(t, number, m.weeks.length, m.id),
    ...(calendar && m.startedAtMs ? { weekStartMs: m.startedAtMs + (number - 1) * WEEK } : {}),
  };
}

/** The block's title: its name, or the split's name + " block" (B2: "Upper / Lower block"). */
export function blockTitle(m: Pick<Mesocycle, "name" | "round">, splitName?: string): string {
  const base = m.name?.trim() || (splitName ? `${splitName} block` : "Your block");
  return m.round && m.round > 1 ? `${base}, round ${m.round}` : base;
}

/** A block that should wait for a break (B8): running on a split, and nothing done for BREAK_DAYS. */
export function shouldPauseForBreak(m: Mesocycle, lastWorkoutMs: number | null, atMs: number): boolean {
  if (blockStatus(m, atMs) !== "running" || m.plan.kind === "none") return false;
  const since = Math.max(lastWorkoutMs ?? 0, m.startedAtMs ?? 0);
  return atMs - since > BREAK_DAYS * DAY;
}

export function pauseBlock(m: Mesocycle, atMs: number, why: "break" | "coach"): Mesocycle {
  if (m.pausedAtMs != null) return m;
  return { ...m, pausedAtMs: atMs, pausedFor: why, updatedAtMs: atMs };
}

/** Back from a pause (B8: "Pick up at week 3" or "Start week 3 again"): that week starts this Monday. */
export function resumeBlock(m: Mesocycle, atMs: number, split?: WorkoutSplit | null, sessions: Done[] = []): Mesocycle {
  if (m.pausedAtMs == null || !m.startedAtMs) return m;
  const week = Math.min(blockWeekNumber(m, atMs, split, sessions), m.weeks.length);
  const { pausedAtMs: _p, pausedFor: _f, ...rest } = m;
  const calendar = !(m.plan.kind === "split" && split && (split.schedule ?? "rotation") === "rotation");
  return { ...rest, ...(calendar ? { startedAtMs: mondayOf(atMs) - (week - 1) * WEEK } : {}), updatedAtMs: atMs };
}

/** Back after a break, easing in (B8): one Intro week (load −10%) goes in before the week it waited at, so
 * the block ends a week later. */
export function easeBackIn(m: Mesocycle, atMs: number, split?: WorkoutSplit | null, sessions: Done[] = []): Mesocycle {
  const resumed = resumeBlock(m, atMs, split, sessions);
  const at = Math.min(blockWeekNumber(m, atMs, split, sessions), m.weeks.length) - 1;
  const intro = type("intro");
  const weeks = [...resumed.weeks.slice(0, at), intro, ...resumed.weeks.slice(at)].slice(0, 16);
  const pinnedWeeks = [...(resumed.pinnedWeeks ?? []).map((w) => (w > at ? w + 1 : w)), at + 1];
  return { ...resumed, weeks, pinnedWeeks, updatedAtMs: atMs };
}

export function endBlock(m: Mesocycle, atMs: number): Mesocycle {
  return { ...m, endedAtMs: atMs, updatedAtMs: atMs };
}

/** Run it again (B10, B11): the same block, a new round from Monday; weights plan from today's numbers. */
export function runAgain(m: Mesocycle, atMs: number): Mesocycle {
  return {
    ...m, id: createId("meso"), startedAtMs: nextMonday(atMs), round: (m.round ?? 1) + 1,
    pausedAtMs: undefined, pausedFor: undefined, endedAtMs: undefined, deletedAtMs: undefined,
    createdAtMs: atMs, updatedAtMs: atMs,
  };
}

/** One easier week with no plan (B58 "Make it easier", B60): a one-week block next week. */
export function easierWeek(atMs: number): Mesocycle {
  return { ...newMesocycle({ plan: { kind: "none" }, template: "own", length: 1, nowMs: atMs }), weeks: [type("deload")], pinnedWeeks: [1], name: "Easier week" };
}

/** "Do this every 5th week" (B46, B60): the easier week becomes the last week of a block of `length`
 * that repeats, so the next easier week comes round on time. */
export function everyNthWeek(m: Mesocycle, length: number, atMs: number): Mesocycle {
  const at = m.weeks.findIndex((w) => w?.kind === "deload");
  const easyMonday = (m.startedAtMs ?? nextMonday(atMs)) + Math.max(0, at) * WEEK;
  return {
    ...m, name: undefined, planner: { id: "build-deload", prefs: { deload: "planned" } },
    weeks: templateWeeks("build-deload", length, "planned"), pinnedWeeks: [],
    startedAtMs: easyMonday - (length - 1) * WEEK, endsWith: "repeat", updatedAtMs: atMs,
  };
}

/** The block that's on now: running, paused or just done (waiting for its review), newest first. */
export function currentBlock(blocks: Mesocycle[], atMs: number): Mesocycle | null {
  return blocks
    .filter((b) => !b.deletedAtMs && b.startedAtMs && b.endedAtMs == null)
    .sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0))
    .find((b) => blockStatus(b, atMs) !== "upcoming" || b.startedAtMs! - atMs <= WEEK) ?? null;
}

/** A finished block set to repeat (endsWith "repeat"): ended on its last day, and the next round starting
 * straight after. Null when it isn't due. */
export function repeatIfDue(m: Mesocycle, atMs: number): { ended: Mesocycle; next: Mesocycle } | null {
  if (m.endsWith !== "repeat" || blockStatus(m, atMs) !== "done" || !m.startedAtMs) return null;
  const end = m.startedAtMs + m.weeks.length * WEEK;
  return { ended: endBlock(m, end - 1), next: { ...runAgain(m, atMs), startedAtMs: end } };
}

/** Home offers an easier week to someone with no plan (B58): five weeks running with 3+ workouts each,
 * and none of them easier on purpose. */
export function easierWeekDue(sessions: { startedAtMs: number; endedAtMs?: number | null }[], atMs: number, weeks = 5): boolean {
  const thisMonday = mondayOf(atMs);
  for (let w = 1; w <= weeks; w++) {
    const from = thisMonday - w * WEEK, to = from + WEEK;
    if (sessions.filter((s) => s.endedAtMs != null && s.startedAtMs >= from && s.startedAtMs < to).length < 3) return false;
  }
  return true;
}
