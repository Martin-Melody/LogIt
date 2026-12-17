// What a program's rule plans for each exercise, week by week (canvas PG3 "Every week").
// On a client's copy the numbers come from their own strength estimates and what they've done;
// on one of your programs there are no numbers until it's someone's, so the rule is said in
// words ("6–8 reps, from their estimate") unless you preview it with a client's lifts.
//
// The built-in rules:
// - Fixed: the numbers as typed.
// - Linear: fill the rep range one rep a week, then add the step and start at the bottom again
//   (a fixed rep count adds the step every week).
// - LogIt Adaptive: weight from their strength estimate for the target reps, leaving
//   `repsInReserve` (2) in the tank; the estimate is planned to grow 1.25% a week.
// - 4-week wave: 5s, 3s, 5/3/1, then a light week, as percentages of a training max (90% of
//   their estimate); the cell shows the top set.
// Lighter weeks: about half the sets at the bottom of the range, same weight as the week before.
// A number the coach typed over the rule (pinned) stays put. A week they've done shows what
// they did.

import { formatWeight, type WeightUnit } from "./units";
import { loadFromPercent } from "./oneRepMax";
import { getExercises, type WorkoutSession } from "./workout";
import { loggedExercises } from "./loggedSets";
import type { ProgressionOutput } from "./progression";
import { inWeek, phaseAt, ruleFor, strengthSummary, type CoachProgram, type ProgramRule, type ProgramSet, type ProgramStrength, type ProgramWeek, phaseBlock, numbersAt } from "./CoachProgram";
import { weekTypeOf, weekTypeLabel, weekSets, weekWeight, weekReps } from "./weekTypes";

export type PlanCell = {
  /** done: what they did; pinned: typed by the coach; rule: planned by the rule; words: no numbers yet. */
  source: "done" | "pinned" | "rule" | "words";
  weight?: number;
  /** "8", "6–8", "5/3/1" or "AMRAP". */
  reps?: string;
  sets: number;
  /** The rule in words when there are no numbers. */
  words?: string;
};

export type PlanContext = {
  /** The reader's unit, for a rule's words. Default kg. */
  weightUnit?: WeightUnit;
  /** Their strength estimate for an exercise (kg), when known. */
  e1rm?: (exerciseName: string) => number | null;
  /** What they did in a week, when they've done it. */
  done?: (weekNumber: number, block: ProgramStrength) => { weight: number; reps: number } | null;
};

const STEP = 2.5;
const round = (kg: number) => Math.round(Math.round(kg / STEP) * STEP * 1000) / 1000;
const working = (b: ProgramStrength) => [...b.sets].filter((s) => s.setType !== "warmup").sort((a, c) => a.orderIndex - c.orderIndex);
const range = (s: ProgramSet): [number, number] | null =>
  s.setType === "amrap" && s.reps == null ? null : s.reps != null ? [s.reps, s.reps] : s.repsMin != null ? [s.repsMin, s.repsMax ?? s.repsMin] : null;
const repsText = (s: ProgramSet) => {
  if (s.setType === "amrap") return s.reps != null ? `${s.reps}+` : "AMRAP";
  const r = range(s);
  return !r ? undefined : r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`;
};

/** Adaptive: the load for `reps` with `rir` left, from an estimate (Epley, inverted). */
export function loadFor(e1rm: number, reps: number, rir = 2): number {
  return round(e1rm / (1 + (reps + rir) / 30));
}

const WAVE = [
  { reps: "5", pct: 85 },
  { reps: "3", pct: 90 },
  { reps: "5/3/1", pct: 95 },
  { reps: "5", pct: 60 },
] as const;

/** Every planned cell of one exercise, weeks in order. */
export function planExercise(program: CoachProgram, blockId: string, ctx: PlanContext = {}): (PlanCell | null)[] {
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const out: (PlanCell | null)[] = [];
  let k = -1; // index among the normal (not lighter) weeks
  let lastWeight: number | undefined;
  let phaseId: string | null | undefined;
  let stretch: { from: number; k: number } | undefined;
  for (const w of weeks) {
    // A new phase starts its own progression from the estimate (canvas SP5).
    const ph = phaseAt(program, w.weekNumber)?.id ?? null;
    if (phaseId !== undefined && ph !== phaseId) { k = -1; lastWeight = undefined; stretch = undefined; }
    phaseId = ph;
    const block = findBlock(w, blockId);
    // Not in this week (6.7): "—", and its progression counts only the weeks it runs.
    if (!block || !inWeek(block, w.weekNumber)) { out.push(null); continue; }
    // A week whose type pauses the progression (a deload) plans from where it was; the next carries on.
    const wt = weekTypeOf(w);
    if (wt?.progression !== "pauses" && !w.again) ++k;
    // Weeks with their own numbers (typed into the plan table, "Weeks 3–8") start from them: a Linear step counts
    // from the first of those weeks, so the 105 typed into week 3 is 105 there and 107.5 in week 4 (round 30, Pat).
    const own = ownWeeksOf(w, blockId);
    if (own && own.from !== stretch?.from) stretch = { from: own.from, k };
    else if (!own) stretch = undefined;
    const cell = planWeek(program, w, block, ctx, k, lastWeight, stretch ? stretch.k : 0);
    if (cell.weight != null) lastWeight = cell.weight;
    out.push(cell);
  }
  return out;
}

/** The weeks this week's own numbers cover (the plan table's typed weeks), or null when it follows the row. */
function ownWeeksOf(w: ProgramWeek, id: string): { from: number; to: number } | null {
  for (const d of w.days) for (const b of d.blocks) if (b.id === id && b.type === "strength") return b.byWeeks?.find((x) => x.weeks.from <= w.weekNumber && w.weekNumber <= x.weeks.to)?.weeks ?? null;
  return null;
}

function findBlock(w: ProgramWeek, id: string): ProgramStrength | null {
  // As it is that week (canvas PX3): a stretch's own sets, reps and progression.
  for (const d of w.days) for (const b of d.blocks) if (b.id === id && b.type === "strength") return numbersAt(b, w.weekNumber);
  return null;
}

function planWeek(program: CoachProgram, week: ProgramWeek, block: ProgramStrength, ctx: PlanContext, k: number, lastWeight: number | undefined, kFrom = 0): PlanCell {
  const sets = working(block);
  const first = sets[0];
  const count = sets.length;
  const done = ctx.done?.(week.weekNumber, block);
  if (done) return { source: "done", weight: done.weight, reps: String(done.reps), sets: count };
  // A number the coach typed keeps its weight and reps, but the week still sets how many: a deload's half
  // (round 29: typing a lighter weight into a deload week brought back all its sets).
  const pinned = sets.find((s) => s.pinned);
  if (pinned) return { source: "pinned", weight: pinned.weight, reps: repsText(pinned), sets: weekSets(weekTypeOf(week), count) };
  if (!first) return { source: "words", sets: 0, words: "No working sets" };

  // A circuit that moves by its own setting (same every week, or a round every two weeks) keeps
  // its members' numbers as typed; "each exercise's own progression" lets theirs run (6.6 r2).
  const group = block.supersetGroup ? week.days.flatMap((d) => d.groups ?? []).find((g) => g.id === block.supersetGroup) : undefined;
  const rule = group?.kind === "circuit" && group.progression !== "each" ? ({ kind: "fixed" } as ProgramRule) : ruleFor(program, block, week.weekNumber);
  // A rule built from blocks can set its own rep range; it wins over the exercise's.
  const r = (rule.kind === "own" && rule.recipe?.repRange) || range(first);
  // The week's type changes what the progression planned (canvas PB5): sets, load, reps, a test set.
  const wt = weekTypeOf(week);
  if (wt?.progression === "pauses") {
    const sets = weekSets(wt, count);
    return lastWeight != null
      ? { source: "rule", weight: weekWeight(wt, lastWeight), reps: weekReps(wt, String(r?.[0] ?? repsText(first) ?? "")), sets }
      : { source: "words", sets, words: `${sets} ${sets === 1 ? "set" : "sets"}, ${weekTypeLabel(wt).toLowerCase()} week` };
  }
  // A hold or a carry isn't a load a rule can add to: a plank read "1, +2.5 kg each week" (round 27, J11).
  if (block.measure === "time" || block.measure === "distance" || block.measure === "reps") return { source: "words", sets: count, words: strengthSummary(block) || "As typed" };
  // Linear adds its step from where the typed numbers start (their own weeks), the others from week 1.
  const linear = rule.kind === "linear" || (rule.kind === "own" && rule.recipe?.weightFrom === "last");
  const cell = planByRule(rule, block, first, r, linear ? k - kFrom : k, ctx, count, program.workFromPct);
  if (!wt) return cell;
  return { ...cell, sets: weekSets(wt, cell.sets), weight: weekWeight(wt, cell.weight), reps: weekReps(wt, cell.reps), ...(cell.words ? { words: `${cell.words} · ${weekTypeLabel(wt)}` } : {}) };
}

function planByRule(rule: ProgramRule, block: ProgramStrength, first: ProgramSet, r: [number, number] | null, k: number, ctx: PlanContext, count: number, workFromPct?: number): PlanCell {
  const est = ctx.e1rm?.(block.exerciseName) ?? null;
  // "Work from 90% of their max": % loads come from that share of the max.
  const from = workFromPct ? workFromPct / 100 : 1;
  const typed = first.weight ?? (first.percent1RM != null && est ? loadFromPercent(est * from, first.percent1RM) ?? undefined : undefined);
  const text = repsText(first);
  switch (rule.kind) {
    case "linear": {
      const step = rule.stepKg ?? STEP;
      const start = typed ?? (est && r ? loadFor(est, r[1]) : undefined);
      if (start == null) return { source: "words", sets: count, words: `${text ?? "Reps"}, +${formatWeight(step, ctx.weightUnit ?? "kg")} ${r && r[0] !== r[1] ? `when they get ${r[1]}` : "each week"}` };
      if (r && r[0] !== r[1]) {
        const span = r[1] - r[0] + 1;
        return { source: "rule", weight: round(start + step * Math.floor(k / span)), reps: String(r[0] + (k % span)), sets: count };
      }
      return { source: "rule", weight: round(start + step * k), reps: text, sets: count };
    }
    case "adaptive": {
      if (!est || !r) return { source: "words", sets: count, words: `${text ?? "Reps"}, from their estimate` };
      const reps = r[1] - r[0] >= 1 ? r[1] - (k % 2) : r[1];
      return { source: "rule", weight: loadFor(est * (1 + 0.0125 * k), reps, rule.repsInReserve ?? 2), reps: String(reps), sets: count };
    }
    case "wave": {
      const wv = WAVE[k % 4]!;
      if (!est) return { source: "words", sets: count, words: `${wv.reps}s at up to ${wv.pct}% of their training max` };
      return { source: "rule", weight: round(est * (workFromPct ? workFromPct / 100 : 0.9) * (wv.pct / 100)), reps: wv.reps, sets: count };
    }
    case "own": {
      // A rule built from blocks plans like the built-in it's made from.
      const rc = rule.recipe;
      if (!rc) return { source: "words", sets: count, words: `Worked out on their phone (${rule.name})` };
      const rr = rc.repRange ?? r;
      const first2 = rr ? { ...first, reps: undefined, repsMin: rr[0], repsMax: rr[1] } : first;
      const asBuiltIn: ProgramRule = rc.weightFrom === "estimate" ? { kind: "adaptive", repsInReserve: rc.repsInReserve }
        : rc.weightFrom === "last" ? { kind: "linear", stepKg: rc.increment } : { kind: "wave" };
      return planByRule(asBuiltIn, block, first2, rr, k, ctx, rc.sets.mode === "fixed" ? rc.sets.count : count, workFromPct);
    }
    case "plugin":
      return { source: "words", sets: count, words: `Worked out on their phone (${rule.name})` };
    default:
      return typed != null || text ? { source: "rule", weight: typed, reps: text, sets: count } : { source: "words", sets: count, words: "Type the numbers" };
  }
}

/** "62.5 × 7", "BW × 8", "62.5 × 6 · 2 sets" (when the set count differs from usual). */
export function cellText(c: PlanCell, usualSets: number): string {
  if (c.source === "words") return c.words ?? "";
  const load = c.weight != null ? (c.weight > 0 ? String(c.weight) : "BW") : "";
  const main = load && c.reps ? `${load} × ${c.reps}` : load || (c.reps ? `${c.reps} reps` : "");
  return c.sets !== usualSets ? `${main} · ${c.sets} ${c.sets === 1 ? "set" : "sets"}` : main;
}

/** What the coach typed into a cell: "62.5 × 7", "62.5x7", "62.5 7", "7" (reps), "60kg".
 * A trailing "+" ("62.5 × 5+") makes the last set as many as they can (plus: true). */
export function parseCell(text: string): { weight?: number; reps?: number; repsMin?: number; repsMax?: number; plus?: boolean } | null {
  const t = text.trim().toLowerCase().replace(",", ".").replace(/kg/g, "");
  if (!t) return null;
  if (t.endsWith("+")) {
    const v = parseCell(t.slice(0, -1));
    return v && v.reps != null ? { ...v, plus: true } : null;
  }
  const m = t.match(/^(bw|\d+(?:\.\d+)?)\s*(?:[x×*]|\s)\s*(\d+)(?:\s*[-–]\s*(\d+))?$/);
  if (m) {
    const weight = m[1] === "bw" ? 0 : Number(m[1]);
    const a = Number(m[2]), b = m[3] ? Number(m[3]) : undefined;
    return b != null ? { weight, repsMin: a, repsMax: b } : { weight, reps: a };
  }
  const reps = t.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
  if (reps) return reps[2] ? { repsMin: Number(reps[1]), repsMax: Number(reps[2]) } : { reps: Number(reps[1]) };
  return null;
}

/** Type over a week's numbers for an exercise: every working set, pinned. */
export function pinWeek(program: CoachProgram, weekNumber: number, blockId: string, value: NonNullable<ReturnType<typeof parseCell>>): CoachProgram {
  return {
    ...program,
    weeks: program.weeks.map((w) => (w.weekNumber !== weekNumber ? w : {
      ...w,
      days: w.days.map((d) => ({
        ...d,
        blocks: d.blocks.map((b) => (b.id !== blockId || b.type !== "strength" ? b : {
          ...b,
          sets: b.sets.map((s) => {
            if (s.setType === "warmup") return s;
            const { reps: _r, repsMin: _a, repsMax: _b, percent1RM: _p, ...rest } = s;
            const { plus, ...numbers } = value;
            const last = s.id === working(b).at(-1)?.id;
            const setType = plus && last ? "amrap" : s.setType === "amrap" ? "normal" : s.setType;
            return { ...rest, ...numbers, setType, pinned: true };
          }),
        })),
      })),
    })),
  };
}

/** "Clear": the week's numbers go back to the rule (the built week's). */
export function unpinWeek(program: CoachProgram, weekNumber: number, blockId: string): CoachProgram {
  const t = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber)[0]!;
  const tb = findBlock(t, blockId);
  return {
    ...program,
    weeks: program.weeks.map((w) => (w.weekNumber !== weekNumber || w.id === t.id ? w : {
      ...w,
      days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === blockId && tb ? { ...tb, orderIndex: b.orderIndex } : b)) })),
    })),
  };
}


/** Their best estimate per exercise (lower-case name) over the last 12 weeks of sessions. A
 * plugin block's sets count as the lift they're for (the Weight finder), so a finding week
 * plans the weeks after it. */
export function estimatesFrom(sessions: WorkoutSession[], nowMs = Date.now()): Map<string, number> {
  const since = nowMs - 84 * 86_400_000;
  const m = new Map<string, number>();
  for (const s of sessions) {
    if (s.startedAtMs < since) continue;
    for (const ex of loggedExercises(s)) {
      for (const set of ex.sets) {
        if (set.setType === "warmup" || set.completed === false || !(set.weight > 0) || !(set.reps > 0)) continue;
        const e = set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30);
        const key = ex.exerciseName.trim().toLowerCase();
        if (e > (m.get(key) ?? 0)) m.set(key, e);
      }
    }
  }
  return m;
}

/** What the rule plans this week for each exercise of a day, for starting it (the phone). */
export function planForWeek(program: CoachProgram, weekNumber: number, ctx: PlanContext): (blockId: string) => PlanCell | null {
  const index = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber).findIndex((w) => w.weekNumber === weekNumber);
  const cache = new Map<string, PlanCell | null>();
  return (blockId) => {
    if (index < 0) return null;
    if (!cache.has(blockId)) cache.set(blockId, planExercise(program, blockId, { e1rm: ctx.e1rm })[index] ?? null);
    return cache.get(blockId)!;
  };
}

// ── Circuits and plugins (canvas Q4, PG8) ──

/** A circuit's rounds in a week (1-based): "add-round" adds one every two weeks. */
export function circuitRounds(block: { rounds: number; progression?: "same" | "add-round" | "each" }, weekNumber: number): number {
  const base = Math.max(1, block.rounds);
  return block.progression === "add-round" ? base + Math.floor(Math.max(0, weekNumber - 1) / 2) : base;
}

/** "Same as last time": the heaviest working set the last time they did it, as many sets as planned.
 * What a plugin rule falls back to when the plugin isn't there (canvas PG8). */
export function lastTimeCell(exerciseName: string, sessions: WorkoutSession[], sets: number): PlanCell | null {
  const name = exerciseName.trim().toLowerCase();
  const done = sessions
    .filter((s) => s.endedAtMs != null)
    .sort((a, b) => b.startedAtMs - a.startedAtMs);
  for (const s of done) {
    for (const e of getExercises(s)) {
      if (e.exerciseName.trim().toLowerCase() !== name) continue;
      const work = e.sets.filter((x) => x.completed && x.setType !== "warmup");
      if (!work.length) continue;
      const top = work.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a));
      return { source: "rule", weight: top.weight, reps: String(top.reps), sets };
    }
  }
  return null;
}

/** A progression plugin's suggestion as a plan cell (its first working set, and how many). */
export function cellFromSuggestion(out: ProgressionOutput | null): PlanCell | null {
  const work = (out?.sets ?? []).filter((s) => s.setType !== "warmup");
  const first = work[0];
  if (!first) return null;
  const reps = Array.isArray(first.reps) ? `${first.reps[0]}–${first.reps[1]}` : String(first.reps);
  return { source: "rule", weight: first.weight, reps, sets: work.length };
}

export type NeededPlugin = { pluginId: string; name: string; kind: "block" | "rule"; where: string[] };

/** The plugins a program uses (blocks and rules), each once, with where (canvas PG8). */
export function pluginsNeeded(program: CoachProgram): NeededPlugin[] {
  const out = new Map<string, NeededPlugin>();
  const add = (pluginId: string, name: string, kind: NeededPlugin["kind"], where: string) => {
    const n = out.get(pluginId) ?? { pluginId, name, kind, where: [] };
    if (!n.where.includes(where)) n.where.push(where);
    out.set(pluginId, n);
  };
  if (program.rule?.kind === "plugin") add(program.rule.pluginId, program.rule.name, "rule", "every exercise");
  // A phase's block and progression (6.10): "Weight finder" in "Find your weights, week 1".
  for (const ph of program.phases ?? []) {
    const where = `${ph.name}, ${ph.weeks.from === ph.weeks.to ? `week ${ph.weeks.from}` : `weeks ${ph.weeks.from}–${ph.weeks.to}`}`;
    const blk = phaseBlock(ph);
    if (blk) add(blk, ph.pack?.name ?? ph.name, "block", where);
    if (ph.rule?.kind === "plugin") add(ph.rule.pluginId, ph.rule.name, "rule", where);
  }
  const first = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber)[0];
  for (const d of first?.days ?? []) {
    for (const b of d.blocks) {
      const label = d.name || `Day ${d.orderIndex + 1}`;
      if (b.type === "plugin") add(b.pluginId, b.name, "block", `"${blockSummary(b)}" on ${label}`);
      if (b.type === "strength" && b.rule?.kind === "plugin") add(b.rule.pluginId, b.rule.name, "rule", `${b.exerciseName} on ${label}`);
    }
  }
  return [...out.values()];
}

function blockSummary(b: { name: string; values?: Record<string, unknown>; settingsText?: string }): string {
  if (b.settingsText) return `${b.name}: ${b.settingsText}`;
  const vals = Object.values(b.values ?? {}).filter((v) => v != null && v !== "").slice(0, 3);
  return vals.length ? `${b.name}: ${vals.join(", ")}` : b.name;
}
