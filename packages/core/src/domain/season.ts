// Seasons (training blocks phase 6; B34–B38, B41): blocks in a row ending on the day that matters. A season is
// just its blocks, each tagged with the same `season` (so they sync like any block, no new storage): Build,
// Strength, Peak and Meet week, planned back from the date. Peak tapers into meet week; meet week is openers
// and rest. Losing weeks shortens Build first, then Strength, never Peak below two weeks.

import type { Mesocycle } from "./mesocycle";
import { mondayOf, newMesocycle, templateWeeks } from "./mesocycle";
import { WEEK_TYPES, type WeekType } from "./weekTypes";

const WEEK = 7 * 86_400_000;
const step = (kg: number) => Math.round(kg / 2.5) * 2.5;

export type SeasonAim =
  | { kind: "event"; eventId: string; title: string; group?: string }
  | { kind: "goal"; text: string; exercise?: string; kg?: number }
  | { kind: "date" };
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

/** A season's blocks (not saved), back to back from `fromMs`'s Monday. */
export function planSeason(input: { splitId: string; dateMs: number; fromMs: number; nowMs: number; aim: SeasonAim; name: string; id: string; parts?: Record<SeasonPart, number>; weeksFor?: Partial<Record<SeasonPart, (WeekType | null)[]>>; plannedBy?: string }): Mesocycle[] | null {
  const parts = input.parts ?? fitSeason(seasonWeeks(input.fromMs, input.dateMs));
  if (!parts) return null;
  let at = mondayOf(input.fromMs);
  const out: Mesocycle[] = [];
  for (const part of ["build", "strength", "peak", "meet"] as SeasonPart[]) {
    const n = parts[part];
    if (!n) continue;
    const template = part === "build" ? "build-deload" : part === "strength" ? "strength" : "own";
    const base = newMesocycle({ plan: { kind: "split", splitId: input.splitId }, template, length: n, endsWith: "ask", startAtMs: at, nowMs: input.nowMs });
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
  // 0 before the season starts.
  const week = Math.min(of, Math.max(0, Math.round((mondayOf(atMs) - mondayOf(first.startedAtMs!)) / WEEK) + 1));
  const s = first.season;
  return { id, name: s.name, dateMs: s.dateMs, aim: s.aim, parts, week, of, weeksToGo: Math.max(0, Math.round((mondayOf(s.dateMs) - mondayOf(atMs)) / WEEK)), now: parts.find((p) => p.status === "now")?.part ?? null };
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
    const weeks = n === p.weeks || p.part === "meet" ? p.block.weeks
      : p.part === "peak" ? peakWeeks(n) : templateWeeks(p.part === "build" ? "build-deload" : "strength", n);
    out.push({ ...p.block, weeks, startedAtMs: mondayOf(at) });
    at = mondayOf(at + n * WEEK + WEEK / 14); // half a day on: a clock change can't land it on the Sunday
  }
  return out;
}

/** What a season planner plugin is given. */
export function seasonPlannerInput(weeks: number, aim: SeasonAim, fromMs: number, dateMs: number) {
  return { weeks, aim: aim.kind === "event" ? { kind: aim.kind, title: aim.title } : aim.kind === "goal" ? { kind: aim.kind, text: aim.text, exercise: aim.exercise, kg: aim.kg } : { kind: aim.kind }, fromMs, dateMs, logit: fitSeason(weeks) };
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
