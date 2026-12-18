// Seasons (training blocks phase 6; B34–B38, B41): blocks in a row ending on the day that matters. A season is
// just its blocks, each tagged with the same `season` (so they sync like any block, no new storage): Build,
// Strength, Peak and Meet week, planned back from the date. Peak tapers into meet week; meet week is openers
// and rest. Losing weeks shortens Build first, then Strength, never Peak below two weeks.

import type { Mesocycle } from "./mesocycle";
import { mondayOf, newMesocycle, templateWeeks } from "./mesocycle";
import { WEEK_TYPES, type WeekType } from "./weekTypes";
import { liftStrengthNow } from "./exerciseHistory";
import { estimatesFrom } from "./programPlan";
import type { StartingLift } from "./startingLift";
import type { WorkoutSession } from "./workout";

const WEEK = 7 * 86_400_000;
const step = (kg: number) => Math.round(kg / 2.5) * 2.5;

export type SeasonAim =
  | { kind: "event"; eventId: string; title: string; group?: string }
  | { kind: "goal"; text: string; exercise?: string; kg?: number }
  | { kind: "date" }
  /** Training for a meet (F2): the total aimed for, squat + bench + deadlift in kg. */
  | { kind: "meet"; total?: MeetTotal };
export type MeetTotal = { squat: number; bench: number; deadlift: number };
export type SeasonPart = "build" | "strength" | "peak" | "meet";
export type SeasonTag = { id: string; name: string; dateMs: number; aim: SeasonAim; part: SeasonPart; /** A season planner plugin's name, when one planned it. */ plannedBy?: string };

export const PART_LABEL: Record<SeasonPart, string> = { build: "Build", strength: "Strength", peak: "Peak", meet: "Meet week" };

/** Weeks for each part from the weeks there are (meet week included). Null when under 3. */
export function fitSeason(total: number): Record<SeasonPart, number> | null {
  if (total < 3) return null;
  const meet = 1;
  let left = total - meet;
  const peak = Math.min(3, Math.max(2, left >= 8 ? 3 : 2));
  left -= peak;
  let strength = Math.min(5, left);
  let build = left - strength;
  // A build under 3 weeks isn't worth its deload: it goes into Strength (up to 8), else stays.
  if (build > 0 && build < 3) { const give = Math.min(build, 8 - strength); strength += give; build -= give; }
  return { build, strength, peak, meet };
}

/** Peak's weeks: heavy work, a heavy single (RPE 8–9) two weeks out, then a taper. */
export function peakWeeks(n: number): (WeekType | null)[] {
  const single: WeekType = { kind: "own", name: "Heavy single", reps: 1, rpe: [8, 9], backoff: { sets: 2, reps: 3, pct: 85 }, progression: "moves" };
  const taper: WeekType = { kind: "own", name: "Taper", setsTimes: 0.5, progression: "pauses" };
  const { label: _l, text: _t, ...heavy } = WEEK_TYPES.heavy;
  const w: (WeekType | null)[] = Array.from({ length: n }, () => ({ ...heavy }));
  w[n - 1] = taper;
  if (n >= 2) w[n - 2] = single;
  return w;
}

/** Meet week: a single at each opener, then rest. */
export const MEET_WEEK: WeekType = { kind: "own", name: "Meet week", reps: 1, pctOfMax: 90, setsTimes: 0.34, progression: "pauses" };

/** The weeks from `fromMs`'s Monday to the meet's week, meet week included. */
export function seasonWeeks(fromMs: number, dateMs: number): number {
  // Rounded: a clock change between the two Mondays makes the gap an hour off whole weeks.
  return Math.round((mondayOf(dateMs) - mondayOf(fromMs)) / WEEK) + 1;
}

/** Whole weeks from now to the meet's week (Monday to Monday): the one "weeks away" every screen shows. */
export function weeksToMeet(nowMs: number, dateMs: number): number {
  return Math.max(0, Math.round((mondayOf(dateMs) - mondayOf(nowMs)) / WEEK));
}

/** A season's blocks (not saved), back to back from `fromMs`'s Monday. */
export function planSeason(input: { splitId?: string; /** What the blocks follow (F2: a program); else the split, else whatever's logged. */ plan?: Mesocycle["plan"]; dateMs: number; fromMs: number; nowMs: number; aim: SeasonAim; name: string; id: string; parts?: Record<SeasonPart, number>; weeksFor?: Partial<Record<SeasonPart, (WeekType | null)[]>>; plannedBy?: string }): Mesocycle[] | null {
  const parts = input.parts ?? fitSeason(seasonWeeks(input.fromMs, input.dateMs));
  if (!parts) return null;
  let at = mondayOf(input.fromMs);
  const out: Mesocycle[] = [];
  const plan: Mesocycle["plan"] = input.plan ?? (input.splitId ? { kind: "split", splitId: input.splitId } : { kind: "none" });
  for (const part of ["build", "strength", "peak", "meet"] as SeasonPart[]) {
    const n = parts[part];
    if (!n) continue;
    const template = part === "build" ? "build-deload" : part === "strength" ? "strength" : "own";
    const base = newMesocycle({ plan, template, length: n, endsWith: "ask", startAtMs: at, nowMs: input.nowMs });
    const weeks = input.weeksFor?.[part] ?? (part === "peak" ? peakWeeks(n) : part === "meet" ? [MEET_WEEK] : templateWeeks(template, n));
    out.push({ ...base, name: `${PART_LABEL[part]} block`.replace("Meet week block", "Meet week"), weeks, season: { id: input.id, name: input.name, dateMs: input.dateMs, aim: input.aim, part, ...(input.plannedBy ? { plannedBy: input.plannedBy } : {}) } });
    at = mondayOf(at + n * WEEK + WEEK / 14); // half a day on: a clock change can't land it on the Sunday
  }
  return out;
}

export type SeasonView = {
  id: string; name: string; dateMs: number; aim: SeasonAim;
  parts: { part: SeasonPart; block: Mesocycle; from: number; weeks: number; status: "done" | "now" | "next" }[];
  week: number; of: number; weeksToGo: number; now: SeasonPart | null;
};

/** A season as it stands at `atMs`, from its blocks. */
export function seasonView(blocks: readonly Mesocycle[], id: string, atMs: number): SeasonView | null {
  const mine = blocks.filter((b) => b.season?.id === id && !b.deletedAtMs && b.startedAtMs).sort((a, b) => a.startedAtMs! - b.startedAtMs!);
  const first = mine[0];
  if (!first?.season) return null;
  const parts = mine.map((b) => {
    const from = b.startedAtMs!, end = from + b.weeks.length * WEEK;
    return { part: b.season!.part, block: b, from, weeks: b.weeks.length, status: (atMs >= end || b.endedAtMs != null ? "done" : atMs >= from ? "now" : "next") as "done" | "now" | "next" };
  });
  const of = parts.reduce((n, p) => n + p.weeks, 0);
  // The weeks before the part on now, then its own week: after a shift (F3) the weeks off aren't counted.
  const at = parts.findIndex((p) => p.status === "now");
  const week = at >= 0
    ? Math.min(of, parts.slice(0, at).reduce((n, p) => n + p.weeks, 0) + Math.round((mondayOf(atMs) - mondayOf(parts[at]!.from)) / WEEK) + 1)
    // 0 before the season starts.
    : Math.min(of, Math.max(0, Math.round((mondayOf(atMs) - mondayOf(first.startedAtMs!)) / WEEK) + 1));
  const s = first.season;
  return { id, name: s.name, dateMs: s.dateMs, aim: s.aim, parts, week, of, weeksToGo: weeksToMeet(atMs, s.dateMs), now: parts.find((p) => p.status === "now")?.part ?? null };
}

/** Every season among the blocks, newest first. */
export function seasonIds(blocks: readonly Mesocycle[]): string[] {
  const seen = new Map<string, number>();
  for (const b of blocks) if (b.season && !b.deletedAtMs) seen.set(b.season.id, Math.max(seen.get(b.season.id) ?? 0, b.season.dateMs));
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Change one part's length: the parts before Peak give or take, the date stays (B41). */
export function resizePart(parts: Record<SeasonPart, number>, part: SeasonPart, weeks: number): { parts: Record<SeasonPart, number>; note?: string } | null {
  const total = parts.build + parts.strength + parts.peak + parts.meet;
  if (part === "meet") return null;
  const next = { ...parts, [part]: Math.max(part === "peak" ? 2 : 0, weeks) };
  let over = next.build + next.strength + next.peak + next.meet - total;
  // Take (or give) from the others, earliest first, keeping Peak at 2 or more.
  for (const p of (["build", "strength", "peak"] as SeasonPart[]).filter((x) => x !== part)) {
    if (over === 0) break;
    const min = p === "peak" ? 2 : 0;
    const can = over > 0 ? Math.max(0, next[p] - min) : -over;
    const d = Math.min(can, Math.abs(over));
    next[p] += over > 0 ? -d : d;
    over += over > 0 ? -d : d;
  }
  if (over !== 0) return null;
  const note = next.peak !== parts.peak && part !== "peak" ? `Peak ${next.peak > parts.peak ? "grows" : "drops"} to ${next.peak} weeks to fit.` : undefined;
  return { parts: next, ...(note ? { note } : {}) };
}

/** Move a part whole by `by` weeks (B41): the part before takes (or gives) the weeks, the part after the
 * opposite, its own length stays. Null at the ends (the first part, or Peak with meet week after it) or when a
 * part would go under its least (Peak 2, the rest 1). */
export function movePart(parts: Record<SeasonPart, number>, part: SeasonPart, by: number): Record<SeasonPart, number> | null {
  const order = (["build", "strength", "peak", "meet"] as SeasonPart[]).filter((p) => parts[p] > 0);
  const i = order.indexOf(part), prev = order[i - 1], next = order[i + 1];
  if (!by || !prev || !next || next === "meet") return null;
  const out = { ...parts, [prev]: parts[prev] + by, [next]: parts[next] - by };
  const least = (p: SeasonPart) => (p === "peak" ? 2 : 1);
  return out[prev] >= least(prev) && out[next] >= least(next) ? out : null;
}

/** Expected max on the day: today's estimate plus the recent weekly gain for each training week left
 * (easier weeks don't count). */
export function expectedOnDay(e1rmKg: number, perWeekKg: number, trainingWeeksLeft: number): number {
  return Math.round((e1rmKg + Math.max(0, perWeekKg) * Math.max(0, trainingWeeksLeft)) * 2) / 2;
}

/** Openers, second and third attempts from the expected max (about 91%, 96%, 100%). */
export function attempts(expectedKg: number): [number, number, number] {
  return [step(expectedKg * 0.91), step(expectedKg * 0.96), step(expectedKg)];
}

/** Training weeks left in a season (from `atMs`), easier weeks left out. */
export function trainingWeeksLeft(v: SeasonView, atMs: number): number {
  let n = 0;
  for (const p of v.parts) p.block.weeks.forEach((t, i) => { if (p.from + i * WEEK >= mondayOf(atMs) && t?.progression !== "pauses") n++; });
  return n;
}

/** The season's blocks with new part lengths (B41), back to back from its first; null when it would change a
 * part that's done, cut the running one shorter than it has run, or drop a part. */
export function refitSeason(v: SeasonView, next: Record<SeasonPart, number>, atMs: number): Mesocycle[] | null {
  let at = v.parts[0]?.from ?? 0;
  const out: Mesocycle[] = [];
  for (const p of v.parts) {
    const n = next[p.part];
    if (n < 1 || (p.status === "done" && n !== p.weeks)) return null;
    if (p.status === "now" && n < Math.round((mondayOf(atMs) - mondayOf(p.from)) / WEEK) + 1) return null;
    // Done and running parts stay where they are (a shifted season has its weeks off before the running one).
    if (p.status !== "next") at = p.from;
    out.push({ ...p.block, weeks: partWeeks(p, n), startedAtMs: mondayOf(at) });
    at = plusWeeks(at, n);
  }
  return out;
}

/** A part's weeks at a new length: as they were when it's the same, else planned again. */
function partWeeks(p: SeasonView["parts"][number], n: number): (WeekType | null)[] {
  return n === p.weeks || p.part === "meet" ? p.block.weeks
    : p.part === "peak" ? peakWeeks(n) : templateWeeks(p.part === "build" ? "build-deload" : "strength", n);
}

// Half a day on: a clock change can't land it on the Sunday.
const plusWeeks = (ms: number, n: number) => mondayOf(ms + n * WEEK + WEEK / 14);

/** "Shift the season" after weeks off (F3): back `by` weeks, so the week you'd missed starts this Monday.
 * "move": everything after moves later, the meet too. "keep": the meet stays, and the weeks come off the part
 * you're back in, then the ones after it (Build first, then Strength, Peak never under 2; meet week stays).
 * The parts before stay as they were. Null when it doesn't fit (back past the start, or too close to keep). */
export function shiftSeason(v: SeasonView, by: number, mode: "keep" | "move", atMs: number): Mesocycle[] | null {
  if (by < 1 || !v.week) return null;
  const pos = v.week - by;
  if (pos < 1) return null;
  // The part the new week falls in, and the week in it.
  let i = 0, cum = 0;
  while (i < v.parts.length - 1 && cum + v.parts[i]!.weeks < pos) cum += v.parts[i++]!.weeks;
  const into = pos - cum;
  const lengths = v.parts.map((p) => p.weeks);
  const from = mondayOf(atMs) - (into - 1) * WEEK;
  const endOf = () => lengths.slice(i).reduce((at, n) => plusWeeks(at, n), from);
  const last = v.parts.at(-1)!;
  // Weeks past the old end: `by`, plus any weeks off left from an earlier shift.
  const over = Math.round((endOf() - plusWeeks(last.from, last.weeks)) / WEEK);
  if (mode === "keep") {
    let cut = over;
    // The part you're back in keeps the weeks up to now, the ones after a week each (Peak two); Peak gives last.
    const later = v.parts.map((_, j) => j).filter((j) => j > i && v.parts[j]!.part !== "meet");
    for (const j of [i, ...later.filter((j) => v.parts[j]!.part !== "peak"), ...later.filter((j) => v.parts[j]!.part === "peak")]) {
      const p = v.parts[j]!;
      if (p.part === "meet") continue;
      const d = Math.min(cut, Math.max(0, lengths[j]! - Math.max(j === i ? into : 1, p.part === "peak" ? 2 : 1)));
      lengths[j] = lengths[j]! - d; cut -= d;
    }
    if (cut > 0) return null;
  }
  let at = from;
  const out: Mesocycle[] = [];
  for (let j = i; j < v.parts.length; j++) {
    const p = v.parts[j]!, n = lengths[j]!;
    const { endedAtMs: _e, ...b } = p.block;
    out.push({ ...b, weeks: partWeeks(p, n), startedAtMs: at, updatedAtMs: atMs });
    at = plusWeeks(at, n);
  }
  if (mode === "keep") return out;
  return out.map((b) => ({ ...b, season: { ...b.season!, dateMs: b.season!.dateMs + over * WEEK } }));
}

/** A meet season's blocks with the total set (or cleared): every block carries the season's aim. Empty if it isn't a meet. */
export function withMeetTotal(blocks: readonly Mesocycle[], id: string, total: MeetTotal | null, atMs: number): Mesocycle[] {
  return blocks.filter((b) => b.season?.id === id && b.season.aim.kind === "meet" && !b.deletedAtMs)
    .map((b) => ({ ...b, updatedAtMs: atMs, season: { ...b.season!, aim: { kind: "meet" as const, ...(total ? { total } : {}) } } }));
}

/** Squat + bench + deadlift. */
export const totalKg = (t: MeetTotal) => t.squat + t.bench + t.deadlift;

/** The big three's names among the lifts with an estimate (F2, B37): the competition lifts, not a front squat
 * or a Romanian deadlift. */
export function bigThreeNames(names: Iterable<string>): Partial<Record<keyof MeetTotal, string>> {
  const out: Partial<Record<keyof MeetTotal, string>> = {};
  // Shortest first: plain "Squat" before "Pause Squat".
  const list = [...names].filter((n) => !/split|goblet|romanian|front|stiff|dumbbell|incline|decline|close/i.test(n)).sort((a, b) => a.length - b.length);
  const find = (re: RegExp) => list.find((n) => re.test(n));
  const sq = find(/\bsquat\b/i), be = find(/bench press/i), dl = find(/^deadlift|conventional deadlift|sumo deadlift/i);
  if (sq) out.squat = sq;
  if (be) out.bench = be;
  if (dl) out.deadlift = dl;
  return out;
}

/** Squat, bench and deadlift's estimated max now (F2), each when there is one, bests typed at setup counting; the
 * total when all three are. The meet dialog, the meet page and the season page all read it from here. */
export function bigThreeNow(sessions: WorkoutSession[], startingLifts: readonly StartingLift[] = [], now = Date.now()): { lifts: Partial<MeetTotal>; total: number | null } {
  const names = bigThreeNames([...estimatesFrom(sessions, now).keys(), ...startingLifts.map((l) => l.exerciseName.trim().toLowerCase())]);
  const lifts: Partial<MeetTotal> = {};
  for (const k of ["squat", "bench", "deadlift"] as const) {
    const kg = names[k] ? liftStrengthNow(sessions, names[k], now, startingLifts) : null;
    if (kg) lifts[k] = Math.round(kg * 2) / 2;
  }
  return { lifts, total: lifts.squat && lifts.bench && lifts.deadlift ? totalKg(lifts as MeetTotal) : null };
}

/** What a season planner plugin is given. */
export function seasonPlannerInput(weeks: number, aim: SeasonAim, fromMs: number, dateMs: number) {
  return { weeks, aim: aim.kind === "event" ? { kind: aim.kind, title: aim.title } : aim.kind === "goal" ? { kind: aim.kind, text: aim.text, exercise: aim.exercise, kg: aim.kg } : aim.kind === "meet" ? { kind: aim.kind, ...(aim.total ? { totalKg: totalKg(aim.total) } : {}) } : { kind: aim.kind }, fromMs, dateMs, logit: fitSeason(weeks) };
}

const weekTypeOrNull = (w: unknown): WeekType | null => (w && typeof w === "object" && typeof (w as WeekType).kind === "string" ? (w as WeekType) : null);

/** A season planner plugin's answer, checked: whole weeks that add up to the season, meet week one week, and
 * any weeks it gives for a part as long as that part. Null when it doesn't fit (LogIt's plan is used). */
export function seasonFromPlugin(out: unknown, total: number): { parts: Record<SeasonPart, number>; weeksFor: Partial<Record<SeasonPart, (WeekType | null)[]>>; reasoning?: string } | null {
  if (!out || typeof out !== "object") return null;
  const o = out as { parts?: Record<string, unknown>; weeks?: Record<string, unknown>; reasoning?: unknown };
  const order: SeasonPart[] = ["build", "strength", "peak", "meet"];
  const parts = Object.fromEntries(order.map((p) => [p, Number(o.parts?.[p] ?? 0)])) as Record<SeasonPart, number>;
  if (order.some((p) => !Number.isInteger(parts[p]) || parts[p] < 0) || parts.meet !== 1 || order.reduce((n, p) => n + parts[p], 0) !== total) return null;
  if (parts.build + parts.strength + parts.peak === 0) return null;
  const weeksFor: Partial<Record<SeasonPart, (WeekType | null)[]>> = {};
  for (const p of order) {
    const w = o.weeks?.[p];
    if (p !== "meet" && Array.isArray(w) && w.length === parts[p]) weeksFor[p] = w.map(weekTypeOrNull);
  }
  return { parts, weeksFor, ...(typeof o.reasoning === "string" && o.reasoning.trim() ? { reasoning: o.reasoning.trim().slice(0, 300) } : {}) };
}
