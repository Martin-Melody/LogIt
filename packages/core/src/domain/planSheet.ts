// Paste from a spreadsheet (canvas "One plan editor", board Web-Paste): rows copied out of Google Sheets, Excel or
// Numbers come as tab-separated text. One exercise per row, one week per column, each cell written the way you'd
// type it in the plan table. A row with nothing after its first cell names a day; a row whose cells say Wk1,
// Week 2… is the week header. A blank cell is "not this week".

import { createId } from "./ids";
import type { CoachProgram, ProgramDay, ProgramStrength } from "./CoachProgram";
import { readCell } from "./planCell";
import { setLength, templateOf, applyTemplate } from "./programBuilder";
import { typeCell } from "./planTable";
import type { WeightUnit } from "./units";

export type SheetRow = { wrote: string; cells: string[]; errors: (string | null)[] };
export type SheetDay = { name: string; rows: SheetRow[] };
export type Sheet = { days: SheetDay[]; weeks: number; errors: number };

const WEEK_HEAD = /^(w(ee)?k\.?\s*\d+|\d+)$/i;

/** The pasted text as days of rows. Tabs separate cells (what a spreadsheet copies); without tabs, two or more
 * spaces do. */
export function readSheet(text: string): Sheet {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const split = (l: string) => (l.includes("\t") ? l.split("\t") : l.split(/\s{2,}/)).map((c) => c.trim());
  const days: SheetDay[] = [];
  let weeks = 0;
  let headerWeeks = 0;
  const day = (name: string) => { const d = { name, rows: [] as SheetRow[] }; days.push(d); return d; };
  let current: SheetDay | null = null;
  for (const line of lines) {
    const cells = split(line);
    const [first = "", ...rest] = cells;
    const filled = rest.filter((c) => c !== "");
    // "Day 1 | Wk1 | Wk2": a week header, maybe naming a day too.
    if (filled.length && filled.every((c) => WEEK_HEAD.test(c))) {
      headerWeeks = Math.max(headerWeeks, rest.length);
      if (first) current = day(first);
      continue;
    }
    if (!filled.length) { if (first) current = day(first); continue; }
    current ??= day("Day 1");
    const row = rest.map((c) => c.replace(/\s+/g, " "));
    weeks = Math.max(weeks, row.length);
    current.rows.push({ wrote: first, cells: row, errors: row.map((c) => (c && !readCell(c).ok ? (readCell(c) as { error: string }).error : null)) });
  }
  const total = Math.max(1, headerWeeks || weeks);
  for (const d of days) for (const r of d.rows) {
    while (r.cells.length < total) { r.cells.push(""); r.errors.push(null); }
    // Week 1 needs its sets: a blank there can't be "not this week".
    if (!r.cells[0]) r.errors[0] = "Week 1 is empty: type its sets";
  }
  const kept = days.filter((d) => d.rows.length);
  return { days: kept, weeks: total, errors: kept.reduce((n, d) => n + d.rows.reduce((m, r) => m + r.errors.filter(Boolean).length, 0), 0) };
}

export type SheetMatch = { name: string; id?: string };

/**
 * The sheet added to a plan: its days after the plan's own (an empty plan's single empty day is replaced), the
 * plan as long as the sheet when it's shorter. Week 1 is each row's base; later weeks keep what differs.
 * `match` gives the library exercise for what was written (the dialog lets the coach change it first).
 */
export function addSheet(program: CoachProgram, sheet: Sheet, match: (wrote: string) => SheetMatch, unit: WeightUnit = "kg"): CoachProgram {
  const t0 = templateOf(program);
  const empty = t0.days.every((d) => d.blocks.length === 0);
  // An empty plan takes the sheet's length; one with days of its own is only made longer.
  let p = empty || program.weeks.length < sheet.weeks ? setLength(program, sheet.weeks) : program;
  const t = templateOf(p);
  const kept = empty ? [] : t.days;
  const added: ProgramDay[] = sheet.days.map((d, i) => ({
    id: createId("pday"),
    orderIndex: kept.length + i,
    name: d.name,
    blocks: d.rows.map((r, j): ProgramStrength => {
      const m = match(r.wrote);
      const first = readCell(r.cells[0] || "3x8");
      const sets = (first.ok && first.sets.length ? first.sets : [{ setType: "normal" as const, reps: 8 }]).map((s, k) => ({ ...s, id: createId("pset"), orderIndex: k }));
      return { type: "strength", id: createId("pblock"), orderIndex: j, exerciseName: m.name, ...(m.id ? { exerciseId: m.id } : {}), sets };
    }),
  }));
  p = applyTemplate(p, { ...t, days: [...kept, ...added] });
  // Later weeks: what the sheet says, as that week's own numbers where it differs from week 1.
  sheet.days.forEach((d, i) => d.rows.forEach((r, j) => {
    const blockId = added[i]!.blocks[j]!.id;
    for (let w = 2; w <= sheet.weeks; w++) {
      const text = r.cells[w - 1] ?? "";
      const res = typeCell(p, blockId, w, text || "—", unit);
      if (res.ok) p = res.program;
    }
  }));
  return p;
}
