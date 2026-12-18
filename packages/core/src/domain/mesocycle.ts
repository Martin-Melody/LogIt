// A lifter's own block (training blocks plan, "The block"; canvas B1–B9, B46–B48, B58–B60): a few weeks
// wrapped around a plan (their split, or nothing), each week with a type (normal, deload, heavy…), and what
// happens at the end. Called Mesocycle in code because "block" already means a workout block; the app says
// Block. Week types are the coach's (weekTypes.ts): one definition for coaches and lifters.

import { WEEK_TYPES, isEasierWeek, sessionWeek, weekTypeLabel, type SessionWeek, type WeekType } from "./weekTypes";
import type { WorkoutSplit } from "./WorkoutSplit";
import { rotationSlots } from "./splitSchedule";
import { createId } from "./ids";
import { addWeeks, weekIndex } from "./time";
import type { StrengthBlockData, WorkoutSession } from "./workout";

export type BlockDeload = "planned" | "when-needed" | "off";
export type BlockCell = { sets?: number; reps?: number; weight?: number };

export const cellKey = (week: number, dayId: string, plannedBlockId: string) => `${week}|${dayId}|${plannedBlockId}`;

/** Type a cell, or clear it (null). `everyDay`: the same change on every day with that exercise (B14 menu). */
export function setBlockCell(m: Mesocycle, week: number, at: { dayId: string; blockId: string }[], cell: BlockCell | null, nowMs: number): Mesocycle {
  const cells = { ...(m.cells ?? {}) };
  for (const a of at) {
    const k = cellKey(week, a.dayId, a.blockId);
    if (cell) cells[k] = cell; else delete cells[k];
  }
  return { ...m, cells, updatedAtMs: nowMs };
}

/** A typed cell copied to every later week of the block (B14 "Fill to the end"). */
export function fillCellToEnd(m: Mesocycle, week: number, dayId: string, blockId: string, nowMs: number): Mesocycle {
  const c = m.cells?.[cellKey(week, dayId, blockId)];
  if (!c) return m;
  const cells = { ...(m.cells ?? {}) };
  for (let w = week + 1; w <= m.weeks.length; w++) cells[cellKey(w, dayId, blockId)] = c;
  return { ...m, cells, updatedAtMs: nowMs };
}

/** A whole week copied onto others (B14 Copy week / Paste / Fill to the end): its type and typed cells. */
export function copyWeek(m: Mesocycle, from: number, to: number[], nowMs: number): Mesocycle {
  let out = m;
  for (const w of to) {
    if (w < 1 || w > m.weeks.length || w === from) continue;
    out = setBlockWeek(out, w, m.weeks[from - 1] ?? null, nowMs);
    const cells = { ...(out.cells ?? {}) };
    for (const k of Object.keys(cells)) if (k.startsWith(`${w}|`)) delete cells[k];
    for (const [k, v] of Object.entries(m.cells ?? {})) if (k.startsWith(`${from}|`)) cells[`${w}|${k.slice(String(from).length + 1)}`] = v;
    out = { ...out, cells };
  }
  return out;
}

/** A week put in before `at` (B14 Insert a week): later weeks and their typed cells move down one. */
export function insertWeek(m: Mesocycle, at: number, nowMs: number): Mesocycle {
  if (m.weeks.length >= 16) return m;
  const i = Math.max(0, Math.min(at - 1, m.weeks.length));
  const weeks = [...m.weeks.slice(0, i), null, ...m.weeks.slice(i)];
  const shift = (w: number) => (w > i ? w + 1 : w);
  const cells = Object.fromEntries(Object.entries(m.cells ?? {}).map(([k, v]) => { const [w, ...rest] = k.split("|"); return [[shift(Number(w)), ...rest].join("|"), v]; }));
  return { ...m, weeks, cells, pinnedWeeks: (m.pinnedWeeks ?? []).map(shift), updatedAtMs: nowMs };
}

/** Start a draft (B61): it begins on its planned Monday. */
export function startDraft(m: Mesocycle, nowMs: number): Mesocycle {
  const { plannedStartMs, ...rest } = m;
  return { ...rest, startedAtMs: mondayOf(plannedStartMs ?? nextMonday(nowMs)), updatedAtMs: nowMs };
}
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
  /** A draft's Monday to start on (B61): nothing starts until the lifter presses Start. */
  plannedStartMs?: number;
  /** Numbers typed into the plan for one week (B14 desk): key `${week}|${dayId}|${plannedBlockId}`. They
   * stay put; the progression plans the rest. */
  cells?: Record<string, BlockCell>;
  /** Sets added or taken per exercise for this block (next block's sets from what worked, B43, B56): key
   * `${dayId}|${plannedBlockId}` → change. The split stays as it is. */
  setChanges?: Record<string, number>;
  /** Why this block's sets changed, when they changed on their own (Adjust automatically, B56): shown on Home
   * with Undo per muscle until dismissed. */
  setsNote?: { rows: { muscle: string; from: number; to: number; why: string }[]; blocks: number; dismissed?: boolean };
  /** Waiting: a break, or a coach's program took over. */
  pausedAtMs?: number;
  /** Why it waits, for what Home says. */
  pausedFor?: "break" | "coach";
  endedAtMs?: number;
  endsWith: "ask" | "repeat";
  /** Which time round this is (Run it again): 2, 3… */
  round?: number;
  /** The week planner's changes, per block week (B30): worked out once at the week's start, so they stay
   * put and can be undone. */
  weekPlans?: Record<number, { changes: import("./weekPlanner").WeekChange[]; byKey: Record<string, number>; undone?: boolean; /** A week planner plugin's name. */ by?: string }>;
  /** Part of a season (B34): blocks in a row to a date, sharing this tag. */
  season?: import("./season").SeasonTag;
  /** A set moved off a stalled lift for the rest of the block (B44), once per lift per block. */
  movedSets?: { from: string; to: string; fromWeek: number }[];
  /** Lifts asked about and kept as they are (B44): not asked again this block. */
  keptLifts?: string[];
  /** "Not yet" on a proposed deload (B12): asks again after this. */
  deloadSnoozedUntil?: number;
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

/** Weeks for `days` since the last finished workout, to the nearest week and at least 1: the one count the
 * Welcome back card, the "starts lighter" line and the Shift sheet's default all use, so 26 days is "4 weeks" in all three. */
export const weeksAway = (days: number): number => Math.max(1, Math.round(days / 7));

/** Local Monday 00:00 of the week `ms` falls in. */
export function mondayOf(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** The Monday after `ms` (today when it is a Monday morning: "from Monday" means the next week's start). */
export function nextMonday(ms: number): number {
  return addWeeks(mondayOf(ms), 1);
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

/** Every planner LogIt has (B28): the four shapes setup offers, plus Deload when needed and the 5/3/1 wave. */
export const BLOCK_PLANNERS: { id: string; label: string; text: string }[] = [
  ...BLOCK_TEMPLATES.filter((t) => t.id !== "own"),
  { id: "when-needed", label: "Deload when needed", text: "No set length; asks when lifts stall" },
  { id: "531", label: "5/3/1 waves", text: "5s, 3s, 5/3/1, then a light week, from a training max" },
  { id: "own", label: "Your own", text: "Choose each week" },
];

export function templateLabel(id: string): string {
  if (id.startsWith("plugin:")) return id.slice("plugin:".length).split(".").at(-1)!.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  return BLOCK_PLANNERS.find((t) => t.id === id)?.label ?? id;
}

/** The 5/3/1 wave (B28): 5s, 3s, 5/3/1 on a training max (90% of your max), each last set as many as you
 * can, then a light week; repeats for longer blocks. */
function wave531(n: number): (WeekType | null)[] {
  const W: WeekType[] = [
    { kind: "own", name: "5s", reps: 5, pctOfMax: 76, lastSetAmrap: true, progression: "moves" },
    { kind: "own", name: "3s", reps: 3, pctOfMax: 81, lastSetAmrap: true, progression: "moves" },
    { kind: "own", name: "5/3/1", reps: 1, pctOfMax: 85, lastSetAmrap: true, progression: "moves" },
    type("deload"),
  ];
  return Array.from({ length: n }, (_, i) => W[i % 4]!);
}

/** What a template plans for `length` weeks. "When I need it" and "Off" plan no deload; a when-needed
 * block asks for one when lifts stall (phase 3). */
export function templateWeeks(id: string, length: number, deload: BlockDeload = "planned"): (WeekType | null)[] {
  const n = Math.max(1, Math.min(16, Math.round(length)));
  if (id === "531") return wave531(n);
  if (id === "when-needed") return Array.from({ length: n }, () => null);
  const weeks: (WeekType | null)[] = Array.from({ length: n }, () => null);
  const last = deload === "planned" && n >= 2;
  if (last) weeks[n - 1] = type("deload");
  if (id === "strength" && n >= (last ? 3 : 2)) weeks[n - (last ? 2 : 1)] = type("heavy");
  if (id === "find-first" && n >= 2) weeks[0] = type("find");
  return weeks;
}

/** The planner's weeks again for a new length or deload choice; weeks changed by hand stay. */
export function replanWeeks(m: Mesocycle, length = m.weeks.length, deload = m.planner.prefs?.deload ?? "planned"): Mesocycle {
  // Your own weeks and a plugin's (planned when picked) stay; a longer block adds normal weeks.
  const planned = m.planner.id === "own" || m.planner.id.startsWith("plugin:")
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
  return weekIndex(m.startedAtMs, mondayOf(at)) + 1;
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
    ...(calendar && m.startedAtMs ? { weekStartMs: addWeeks(m.startedAtMs, number - 1) } : {}),
  };
}

/** The block's title: its name, or the split's name + " block" (B2: "Upper / Lower block"). */
export function blockTitle(m: Pick<Mesocycle, "name" | "round">, splitName?: string): string {
  const base = m.name?.trim() || (splitName ? `${splitName} block` : "Your block");
  return m.round && m.round > 1 ? `${base}, round ${m.round}` : base;
}

/** A block that should wait for a break (B8): running on a split, and nothing done for BREAK_DAYS. */
export function shouldPauseForBreak(m: Mesocycle, lastWorkoutMs: number | null, atMs: number): boolean {
  // A season's blocks keep to the date: missed weeks just pass (B35), so they never wait.
  if (blockStatus(m, atMs) !== "running" || m.plan.kind === "none" || m.season) return false;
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
  return { ...rest, ...(calendar ? { startedAtMs: addWeeks(mondayOf(atMs), -(week - 1)) } : {}), updatedAtMs: atMs };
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
  const easyMonday = addWeeks(m.startedAtMs ?? nextMonday(atMs), Math.max(0, at));
  return {
    ...m, name: undefined, planner: { id: "build-deload", prefs: { deload: "planned" } },
    weeks: templateWeeks("build-deload", length, "planned"), pinnedWeeks: [],
    startedAtMs: addWeeks(easyMonday, -(length - 1)), endsWith: "repeat", updatedAtMs: atMs,
  };
}

/** The block that's on now: running, paused or just done (waiting for its review), newest first. */
export function currentBlock(blocks: Mesocycle[], atMs: number): Mesocycle | null {
  return blocks
    .filter((b) => !b.deletedAtMs && b.startedAtMs && b.endedAtMs == null)
    .sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0))
    // A running block first (a season's next block starts the Monday after), then one starting within a week.
    .sort((a, b) => Number(blockStatus(b, atMs) === "running") - Number(blockStatus(a, atMs) === "running"))
    .find((b) => blockStatus(b, atMs) !== "upcoming" || b.startedAtMs! - atMs <= WEEK) ?? null;
}

/** A finished block set to repeat (endsWith "repeat"): ended on its last day, and the next round starting
 * straight after. Null when it isn't due. */
export function repeatIfDue(m: Mesocycle, atMs: number): { ended: Mesocycle; next: Mesocycle } | null {
  if (m.endsWith !== "repeat" || blockStatus(m, atMs) !== "done" || !m.startedAtMs) return null;
  const end = addWeeks(m.startedAtMs, m.weeks.length);
  return { ended: endBlock(m, end - 1), next: { ...runAgain(m, atMs), startedAtMs: end } };
}

/** Home offers an easier week to someone with no plan (B58): five weeks running with 3+ workouts each,
 * and none of them easier on purpose. */
export function easierWeekDue(sessions: { startedAtMs: number; endedAtMs?: number | null }[], atMs: number, weeks = 5): boolean {
  const thisMonday = mondayOf(atMs);
  for (let w = 1; w <= weeks; w++) {
    const from = addWeeks(thisMonday, -w), to = addWeeks(from, 1);
    if (sessions.filter((s) => s.endedAtMs != null && s.startedAtMs >= from && s.startedAtMs < to).length < 3) return false;
  }
  return true;
}

/** A typed cell on a planned strength block (B14): its working sets become `sets` of them, at the typed
 * reps and weight; warm-ups stay. */
export function applyBlockCell(session: WorkoutSession, blockId: string, cell: BlockCell): WorkoutSession {
  return {
    ...session,
    blocks: session.blocks.map((b) => {
      if (b.id !== blockId || b.type !== "strength") return b;
      const data = b.data as StrengthBlockData;
      const warm = data.sets.filter((x) => x.setType === "warmup");
      const work = data.sets.filter((x) => x.setType !== "warmup");
      if (!work.length) return b;
      const n = cell.sets ?? work.length;
      const sets = Array.from({ length: n }, (_, i) => {
        const base = work[Math.min(i, work.length - 1)]!;
        const reps = cell.reps ?? base.reps;
        const weight = cell.weight ?? base.weight;
        return { ...base, id: i < work.length ? base.id : createId("set"), orderIndex: warm.length + i, reps, weight, ...(base.target ? { target: { ...base.target, reps, weight } } : {}) };
      });
      return { ...b, data: { ...data, sets: [...warm, ...sets] } };
    }),
  };
}

/** "Deload when needed" (B12): with no planned deload, Home proposes one when two or more of the block's main
 * lifts have stopped (plateaued or regressing), or six weeks went by without an easier week. Null when not due,
 * when next week is already easier, or while a "Not yet" lasts (a week). */
export function deloadProposal(
  t: { block: Mesocycle; status: string; number: number; type: WeekType | null },
  lifts: { exerciseName: string; status: string; statusDetail: string }[],
  mainLifts: string[],
  lastEasierMs: number | null,
  atMs: number,
): { reason: string; lifts: { name: string; status: "Flat" | "Down"; detail: string }[] } | null {
  const b = t.block;
  if (t.status !== "running" || (b.planner.prefs?.deload !== "when-needed" && b.planner.id !== "when-needed")) return null;
  const next = b.weeks[t.number] ?? null;
  if ((t.type && t.type.progression === "pauses") || (next && next.progression === "pauses")) return null;
  if (b.deloadSnoozedUntil && b.deloadSnoozedUntil > atMs) return null;
  const main = new Set(mainLifts.map((n) => n.trim().toLowerCase()));
  const stuck = lifts.filter((l) => main.has(l.exerciseName.trim().toLowerCase()) && (l.status === "plateaued" || l.status === "regressing"))
    .map((l) => ({ name: l.exerciseName, status: l.status === "regressing" ? "Down" as const : "Flat" as const, detail: l.statusDetail }));
  const weeksSince = lastEasierMs != null ? weekIndex(lastEasierMs, atMs) : b.startedAtMs ? weekIndex(b.startedAtMs, atMs) : 0;
  if (stuck.length >= 2) return { reason: `${stuck.length === 2 ? "Two" : stuck.length} main lifts have stopped moving${weeksSince >= 3 ? `, and your last deload was ${weeksSince} weeks ago` : ""}.`, lifts: stuck };
  if (weeksSince >= 6) return { reason: `It's been ${weeksSince} weeks without an easier week.`, lifts: stuck };
  return null;
}

/** "Make next week a deload" (B12, B27): the week after this one becomes a deload; the block grows by one if
 * this is its last week. */
export function deloadNextWeek(m: Mesocycle, thisWeek: number, atMs: number): Mesocycle {
  const deload = type("deload");
  const grown = thisWeek >= m.weeks.length ? { ...m, weeks: [...m.weeks, null].slice(0, 16) } : m;
  return setBlockWeek(grown, Math.min(thisWeek + 1, grown.weeks.length), deload, atMs);
}

/** The weeks planned easier on purpose (deloads, a taper, meet week) in the blocks, by the calendar, for bands
 * on a chart (B21). shortcut: from each block's start date, so a rotation block or one that paused draws its
 * bands where the calendar puts them; good enough for a band, not for counting. */
export function easierSpans(blocks: readonly Mesocycle[]): { fromMs: number; toMs: number; label: string }[] {
  const out: { fromMs: number; toMs: number; label: string }[] = [];
  for (const b of blocks) {
    if (!b.startedAtMs || b.deletedAtMs) continue;
    b.weeks.forEach((t, i) => {
      const fromMs = addWeeks(b.startedAtMs!, i);
      if (t && isEasierWeek(t) && (b.endedAtMs == null || fromMs < b.endedAtMs)) out.push({ fromMs, toMs: addWeeks(fromMs, 1), label: weekTypeLabel(t) });
    });
  }
  return out.sort((a, b) => a.fromMs - b.fromMs);
}

/** "2 deloads and the taper": what the spans before `atMs` were, in words. */
export function easierSpansText(spans: readonly { fromMs: number; label: string }[], atMs: number): string | null {
  const past = spans.filter((s) => s.fromMs < atMs);
  if (!past.length) return null;
  const counts = new Map<string, number>();
  for (const s of past) counts.set(s.label, (counts.get(s.label) ?? 0) + 1);
  const words = [...counts].map(([label, n]) => (n === 1 && label !== "Deload" ? `the ${label.toLowerCase()}` : `${n} ${label.toLowerCase()}${n === 1 ? "" : "s"}`));
  return words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}
