// The plan table (docs/plan-editor.md, canvas "One plan editor"): every exercise a row, every week a column, a
// cell the week's sets written the way coaches write them (planCell.ts). Week 1 is the base: a later week
// follows it until something is typed into that week, which is kept as that week's own numbers (the
// program's byWeeks), any number of sets, or "—" for not this week.

import { inWeek, numbersAt, setNumbersInWeeks, withDrillCell, type CoachProgram, type ProgramBlock, type ProgramCardio, type ProgramMobility, type ProgramSet, type ProgramStrength } from "./CoachProgram";
import { cardioText, cardioWords, drillText, drillWords, readCardioCell, readDrillCell, type CardioCell, type DrillCell } from "./planCardio";
import { editTemplate, templateOf } from "./programBuilder";
import { cellText, readCell, setsToKg, type CellSet } from "./planCell";
import type { WeightUnit } from "./units";
import { createId } from "./ids";
import { planExercise } from "./programPlan";
import { weekSets, weekTypeOf } from "./weekTypes";

export type TableCell = {
  /** What the cell shows: the sets as you'd type them, or "—". */
  text: string;
  /** Typed into this week (black ✎); else it follows week 1 or the row's rule (blue). */
  typed: boolean;
  /** Not this week. */
  none: boolean;
  sets: ProgramSet[];
};

const working = (sets: ProgramSet[]) => [...sets].sort((a, b) => a.orderIndex - b.orderIndex).filter((s) => s.setType !== "warmup");

function templateBlock(program: CoachProgram, blockId: string): ProgramStrength | null {
  for (const d of templateOf(program).days) for (const b of d.blocks) if (b.id === blockId && b.type === "strength") return b;
  return null;
}

/** A strength row's cell in one week. Null for a block that isn't a strength exercise. */
export function tableCell(program: CoachProgram, blockId: string, week: number): TableCell | null {
  const b = templateBlock(program, blockId);
  if (!b) return null;
  if (!inWeek(b, week)) return { text: "—", typed: true, none: true, sets: [] };
  const own = week > 1 ? b.byWeeks?.find((e) => e.weeks.from <= week && week <= e.weeks.to) : undefined;
  // A number typed over the rule on the older weeks grid (pinned, on that week's copy) counts as typed too.
  const copy = program.weeks.find((w) => w.weekNumber === week)?.days.flatMap((d) => d.blocks).find((x) => x.id === blockId);
  const pinned = !own && week > 1 && copy?.type === "strength" && copy.sets.some((s) => s.pinned) ? copy.sets : null;
  const sets = working(pinned ?? numbersAt(b, week).sets);
  if (!sets.length) return { text: "—", typed: true, none: true, sets: [] };
  return { text: cellText(sets), typed: week === 1 || !!own || !!pinned, none: false, sets };
}

/**
 * A cell's sets as that week runs them, for the table's "What you typed": a week that changes the set count (a
 * deload's half) shows that count, not the typed "3 × …" (round 30, Pat), and a row whose progression moves a typed
 * weight (Linear +2.5 a week) shows the weight it reaches that week. Rules that need the lifter's numbers leave
 * the weights as typed.
 */
export function runSets(program: CoachProgram, blockId: string, week: number, cell: TableCell): ProgramSet[] {
  if (cell.none) return cell.sets;
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const at = weeks.findIndex((w) => w.weekNumber === week);
  if (at < 0) return cell.sets;
  const count = weekSets(weekTypeOf(weeks[at]!), cell.sets.length);
  let sets = count <= cell.sets.length ? cell.sets.slice(0, count) : [...cell.sets, ...Array.from({ length: count - cell.sets.length }, () => cell.sets.at(-1)!)];
  const plan = planExercise(program, blockId)[at];
  const first = cell.sets[0];
  if (plan?.source === "rule" && plan.weight != null && first?.weight != null && plan.weight !== first.weight) {
    const by = plan.weight - first.weight;
    sets = sets.map((s) => (s.weight != null && s.percent1RM == null ? { ...s, weight: Math.round((s.weight + by) * 1000) / 1000 } : s));
  }
  return sets;
}

/** Cell sets as the program's, keeping the ids (and rest, tempo, notes) of the sets they replace. */
function toProgramSets(cell: CellSet[], old: ProgramSet[]): ProgramSet[] {
  const prev = working(old);
  return cell.map((c, i) => {
    const o = prev[i] ?? prev[prev.length - 1];
    // Only what the cell can't say carries over (rest, tempo); everything the cell says comes from the cell.
    const { reps: _r, repsMin: _a, repsMax: _b, weight: _w, percent1RM: _p, rpe: _e, durationSec: _d, distanceM: _m, pinned: _x, setType: _t,
      perSide: _s, dropPct: _dp, offTopPct: _o, rir: _ri, cluster: _c, plusBodyweight: _bw, ...kept } = o ?? ({} as ProgramSet);
    return { ...kept, ...c, id: prev[i]?.id ?? createId("pset"), orderIndex: i } as ProgramSet;
  });
}

export type TableEdit = { ok: true; program: CoachProgram } | { ok: false; error: string };

/** What was typed into a cell, in `unit` (the person's; weights are stored in kg). Week 1 changes the base every
 * other week follows; a later week keeps its own, or with `to` every week up to it shares them ("Weeks 3–8",
 * round 30: the row's progression carries on from them). */
export function typeCell(program: CoachProgram, blockId: string, week: number, text: string, unit: WeightUnit = "kg", to = week): TableEdit {
  const read0 = readCell(text);
  if (!read0.ok) return read0;
  const read = { ...read0, sets: setsToKg(read0.sets, unit) };
  const b = templateBlock(program, blockId);
  if (!b) return { ok: false, error: "That row isn't an exercise with sets." };
  // "—" in week 1: not in week 1, and the weeks that follow it aren't either until one is typed (a row that
  // starts later in the program). Rest and tempo then come from the first week that has its own sets.
  const old = (week === 1 ? b : numbersAt(b, week)).sets;
  const sets = toProgramSets(read.sets, working(old).length ? old : (b.byWeeks?.[0]?.sets ?? old));
  return { ok: true, program: setCellSets(program, blockId, week, sets, to) };
}

/** A week's working sets exactly (Per set: types, RPE, rest, tempo). Week 1 changes the base; a later week
 * keeps its own, shared up to week `to`. Warm-ups stay as they are. */
export function setCellSets(program: CoachProgram, blockId: string, week: number, sets: ProgramSet[], to = week): CoachProgram {
  const ordered = sets.map((s, i) => ({ ...s, orderIndex: i }));
  const last = Math.max(week, to);
  // Numbers typed over the rule on the older grid (pinned) in those weeks give way to these.
  const unpinned = last > week ? { ...program, weeks: program.weeks.map((w) => (w.weekNumber <= week || w.weekNumber > last ? w : { ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === blockId && x.type === "strength" ? { ...x, sets: x.sets.map(({ pinned: _p, ...s }) => s) } : x)) })) })) } : program;
  return setRow(unpinned, blockId, (x) => week === 1
    ? { ...x, sets: [...x.sets.filter((s) => s.setType === "warmup"), ...ordered] }
    : setNumbersInWeeks(x, { from: week, to: last }, (y) => ({ ...y, sets: ordered })));
}

/** A later week's own numbers taken away: it follows week 1 (or the rule) again. */
export function clearCell(program: CoachProgram, blockId: string, week: number): CoachProgram {
  if (week === 1) return program;
  const unpinned = { ...program, weeks: program.weeks.map((w) => (w.weekNumber !== week ? w : { ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === blockId && x.type === "strength" ? { ...x, sets: x.sets.map(({ pinned: _p, ...s }) => s) } : x)) })) })) };
  return setRow(unpinned, blockId, (x) => setNumbersInWeeks(x, { from: week, to: week }, (y) => ({ ...y, sets: x.sets })));
}

function setRow(program: CoachProgram, blockId: string, fn: (b: ProgramStrength) => ProgramStrength): CoachProgram {
  return editTemplate(program, (w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === blockId && b.type === "strength" ? fn(b) : b)) })) }));
}

// ── Fill the weeks (board Web-Fill) ──

/** 5/3/1's four weeks as cells: three working sets each, the last as many as they can, then a deload. */
export const WAVE_531 = ["5@65%, 5@75%, 5+@85%", "3@70%, 3@80%, 3+@90%", "5@75%, 3@85%, 1+@95%", "5@40%, 5@50%, 5@60%"] as const;

export type FillKind = "same" | "linear" | "adaptive" | "wave531";

/**
 * A row's weeks filled from one choice. "same", "linear" and "adaptive" set the row's rule and give every later
 * week back to it (week 1 stays); "wave531" writes 5/3/1's sets into every week, repeating every four, and has
 * the plan work from 90% of their max unless it already says.
 */
export function fillWeeks(program: CoachProgram, blockId: string, kind: FillKind, opts: { stepKg?: number } = {}): CoachProgram {
  const weeks = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber).map((w) => w.weekNumber);
  if (kind === "wave531") {
    let p: CoachProgram = { ...program, workFromPct: program.workFromPct ?? 90 };
    p = setRow(p, blockId, ({ rule: _r, ...b }) => b);
    for (const w of weeks) {
      const r = typeCell(p, blockId, w, WAVE_531[(w - 1) % 4]!);
      if (r.ok) p = r.program;
    }
    return p;
  }
  let p = program;
  for (const w of weeks) if (w > 1) p = clearCell(p, blockId, w);
  const rule = kind === "linear" ? { kind: "linear" as const, stepKg: opts.stepKg ?? 2.5 } : kind === "adaptive" ? { kind: "adaptive" as const } : null;
  return setRow(p, blockId, ({ rule: _r, ...b }) => (rule ? { ...b, rule } : { ...b, rule: { kind: "fixed" as const } }));
}

// ── Cardio and drill rows (round 2, canvas row TF) ──

export type OtherCell = { text: string; words: string[]; typed: boolean; none: boolean };

function templateAny(program: CoachProgram, blockId: string): ProgramBlock | undefined {
  for (const d of templateOf(program).days) for (const b of d.blocks) if (b.id === blockId) return b;
  return undefined;
}
/** A cardio row's week-1 cell: its pieces, or what the older fields said (intervals, a time, a distance). */
export function cardioOf(b: ProgramCardio): CardioCell {
  if (b.pieces) return { pieces: b.pieces, ...(b.target ? { target: b.target } : {}) };
  if (b.intervals) return { pieces: Array.from({ length: b.intervals.repeat }, (_, i) => ({ durationSec: b.intervals!.workSec, ...(b.intervals!.easySec && i < b.intervals!.repeat - 1 ? { restSec: b.intervals!.easySec } : {}) })) };
  if (b.targetDistanceM) return { pieces: [{ distanceM: b.targetDistanceM }] };
  if (b.targetDurationSec) return { pieces: [{ durationSec: b.targetDurationSec }] };
  return { pieces: [] };
}
export function drillOf(b: ProgramMobility): DrillCell {
  return { sets: b.sets ?? 1, ...(b.perSide ? { perSide: true } : {}), ...(b.minutes && !b.targetSec ? { minutes: b.minutes } : {}),
    ...(b.metric !== "reps" && b.targetSec != null ? { holdSec: b.targetSec, ...(b.holdMaxSec ? { holdMaxSec: b.holdMaxSec } : {}) } : {}),
    ...(b.reps != null ? { reps: b.reps, ...(b.repsMax ? { repsMax: b.repsMax } : {}) } : {}) };
}

/** A cardio or drill row's cell in one week. Null for other rows. */
export function otherCell(program: CoachProgram, blockId: string, week: number): OtherCell | null {
  const b = templateAny(program, blockId);
  if (!b) return null;
  if (!inWeek(b, week)) return { text: "—", words: ["—"], typed: true, none: true };
  if (b.type === "cardio") {
    const e = week > 1 ? b.weekly?.find((x) => x.week === week) : undefined;
    const c = e ? { pieces: e.pieces, ...(e.target ? { target: e.target } : {}) } : cardioOf(b);
    // A row with nothing planned is "as they like", not "not this week".
    if (!e && !c.pieces.length) return { text: "", words: ["Any"], typed: week === 1, none: false };
    return { text: cardioText(c), words: cardioWords(c), typed: week === 1 || !!e, none: !c.pieces.length };
  }
  if (b.type === "mobility") {
    const e = week > 1 ? b.weekly?.find((x) => x.week === week) : undefined;
    const c = e?.cell ?? drillOf(b);
    return { text: drillText(c), words: [drillWords(c)], typed: week === 1 || !!e, none: !c.sets };
  }
  return null;
}

/** Types a cardio or drill row's cell. Week 1 is the row; a later week keeps its own cell only when it differs. */
export function typeOtherCell(program: CoachProgram, blockId: string, week: number, text: string): TableEdit {
  const b = templateAny(program, blockId);
  if (!b || (b.type !== "cardio" && b.type !== "mobility")) return { ok: false, error: "That row doesn't take a cell." };
  const empty = /^\s*[-–—]?\s*$/.test(text);
  if (week === 1 && empty) return { ok: false, error: "Week 1 needs something. To leave it out of week 1, use Only in some weeks." };
  let next: ProgramBlock;
  if (b.type === "cardio") {
    const r = readCardioCell(text);
    if (!r.ok) return r;
    if (week === 1) {
      const { intervals: _i, targetDurationSec: _d, targetDistanceM: _m, ...rest } = b;
      next = { ...rest, pieces: r.cell.pieces, ...(r.cell.target ? { target: r.cell.target } : { target: undefined }) };
    } else {
      const same = cardioText(r.cell) === cardioText(cardioOf(b));
      const weekly = (b.weekly ?? []).filter((x) => x.week !== week);
      next = { ...b, weekly: same ? weekly : [...weekly, { week, pieces: r.cell.pieces, ...(r.cell.target ? { target: r.cell.target } : {}) }].sort((x, y) => x.week - y.week) };
    }
  } else {
    const r = readDrillCell(text);
    if (!r.ok) return r;
    if (week === 1) next = withDrillCell(b, r.cell);
    else {
      const same = drillText(r.cell) === drillText(drillOf(b));
      const weekly = (b.weekly ?? []).filter((x) => x.week !== week);
      next = { ...b, weekly: same ? weekly : [...weekly, { week, cell: r.cell }].sort((x, y) => x.week - y.week) };
    }
  }
  return { ok: true, program: editTemplate(program, (w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === blockId ? next : x)) })) })) };
}
