// One cell of the plan table: a week's sets for one exercise, written the way coaches write them
// (program replication test, Dec 2026). The same text is typed on the web, on the phone and pasted
// from a spreadsheet, and the cell shows exactly what you'd type.
//
//   5x5 · 5×5          5 sets of 5
//   3x8-12             a rep range
//   3x5+ · 5+          the last set is as many as they can (an AMRAP set that keeps its reps)
//   @75%               % of their max
//   @80 · @80kg        a weight (a bare number is always kg: 8 kg dumbbells are real)
//   @RPE8 · rpe 8      effort
//   BW                 bodyweight
//   3x0:45 · 3x45s     holds
//   3x40m              carries
//   5@65%, 5+@85%      different sets, separated by commas
//   — or empty         not this week

import type { ProgramSet } from "./CoachProgram";
import type { SetType } from "./workout";

export type CellSet = Pick<ProgramSet, "setType" | "reps" | "repsMin" | "repsMax" | "weight" | "percent1RM" | "rpe" | "durationSec" | "distanceM">;

export type CellRead = { ok: true; sets: CellSet[] } | { ok: false; error: string };

const MAX_SETS = 20;
const num = (s: string) => Number(s.replace(",", "."));

/** What a coach typed into a cell, as sets. Empty or a dash is "not this week" (no sets). */
export function readCell(text: string): CellRead {
  const t = text.trim().toLowerCase().replace(/[×*]/g, "x").replace(/\s+/g, " ")
    // A decimal comma only in a load ("@62,5", "62,5kg", "72,5%"); every other comma separates sets ("12,10,8").
    .replace(/(@\s*\d+),(\d)/g, "$1.$2").replace(/(\d),(\d+\s*(?:%|kg))/g, "$1.$2")
    .replace(/rpe\s+(\d)/g, "rpe$1");
  if (t === "" || /^[-–—]$/.test(t)) return { ok: true, sets: [] };
  const sets: CellSet[] = [];
  for (const raw of t.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    const g = readGroup(part);
    if (!g.ok) return g;
    sets.push(...g.sets);
    if (sets.length > MAX_SETS) return { ok: false, error: `That's more than ${MAX_SETS} sets.` };
  }
  return sets.length ? { ok: true, sets } : { ok: false, error: "Nothing to read. Try 3x8 or 5x5 @75%." };
}

function readGroup(part: string): CellRead {
  // Split the prescription from its load: "3x5+ @ 75%", "3x5 80kg", "3x8 rpe8", "bw x 10".
  const [head, ...rest] = part.split("@");
  let presc = head!.trim();
  let load = rest.join(" ").trim();
  // "BW x 10" is bodyweight for 10, not a load of 10.
  let bodyweight = false;
  const bwFirst = /^bw\s*x\s*(.+)$/.exec(presc);
  if (bwFirst) { bodyweight = true; presc = `1x${bwFirst[1]}`; }
  const trailing = /\s+((?:rpe\s*)?\d+(?:[.,]\d+)?\s*(?:kg|%)?|bw)$/.exec(presc);
  if (!load && !bodyweight && trailing && /x/.test(presc.slice(0, trailing.index))) {
    load = trailing[1]!;
    presc = presc.slice(0, trailing.index).trim();
  }
  if (presc === "bw") return { ok: false, error: "Reps missing. Try BW x 10 or 3x10 BW." };

  const m = /^(?:(\d{1,2})\s*x\s*)?(.*)$/.exec(presc)!;
  const count = m[1] ? Number(m[1]) : 1;
  const what = m[2]!.trim();
  if (count < 1) return { ok: false, error: "At least one set." };
  if (!what) return { ok: false, error: `Reps missing. Try ${count}x8 or ${count}x8-12.` };

  const base: CellSet = { setType: "normal" };
  let plus = false;
  let target: RegExpExecArray | null;
  if ((target = /^(\d{1,3})\s*[-–]\s*(\d{1,3})(\+)?$/.exec(what))) {
    const a = Number(target[1]), b = Number(target[2]);
    if (a === b) base.reps = a; else { base.repsMin = Math.min(a, b); base.repsMax = Math.max(a, b); }
    plus = !!target[3];
  } else if ((target = /^(\d{1,3})(\+)?$/.exec(what))) {
    base.reps = Number(target[1]);
    plus = !!target[2];
  } else if (what === "+" || what === "amrap" || what === "max") {
    plus = true;
  } else if ((target = /^(\d{1,2}):(\d{2})$/.exec(what))) {
    base.durationSec = Number(target[1]) * 60 + Number(target[2]);
  } else if ((target = /^(\d{1,4})\s*s(?:ec)?$/.exec(what))) {
    base.durationSec = Number(target[1]);
  } else if ((target = /^(\d{1,4}(?:[.,]\d+)?)\s*m$/.exec(what))) {
    base.distanceM = num(target[1]!);
  } else {
    return { ok: false, error: `Can't read "${what}". Try 8, 8-12, 5+, 0:45 or 40m.` };
  }

  if (bodyweight) base.weight = 0;
  for (const bit of load.split(/\s(?=rpe|bw|\d)/)) {
    const b = bit.trim();
    if (!b) continue;
    let l: RegExpExecArray | null;
    if (b === "bw") base.weight = 0;
    else if ((l = /^rpe\s*(\d{1,2}(?:[.,]5)?)$/.exec(b))) {
      const rpe = num(l[1]!);
      if (rpe < 1 || rpe > 10) return { ok: false, error: "RPE goes from 1 to 10." };
      base.rpe = rpe;
    } else if ((l = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(b))) {
      const p = num(l[1]!);
      if (p <= 0 || p > 150) return { ok: false, error: "A % of their max goes up to 150." };
      base.percent1RM = p;
    } else if ((l = /^(\d{1,4}(?:[.,]\d+)?)\s*(?:kg)?$/.exec(b))) base.weight = num(l[1]!);
    else return { ok: false, error: `Can't read "@${b}". Try @75%, @80 or @RPE8.` };
  }

  const sets: CellSet[] = Array.from({ length: count }, () => ({ ...base }));
  if (plus) sets[count - 1] = { ...sets[count - 1]!, setType: "amrap" as SetType };
  return { ok: true, sets };
}

/** A set's target part: "5", "8-12", "5+", "0:45", "40m", "+". */
function targetText(s: CellSet): string {
  const plus = s.setType === "amrap" ? "+" : "";
  if (s.durationSec != null) return `${Math.floor(s.durationSec / 60)}:${String(s.durationSec % 60).padStart(2, "0")}`;
  if (s.distanceM != null) return `${s.distanceM}m`;
  if (s.repsMin != null && s.repsMax != null) return `${s.repsMin}-${s.repsMax}${plus}`;
  if (s.reps != null) return `${s.reps}${plus}`;
  return plus || "?";
}

function loadText(s: CellSet): string {
  const bits: string[] = [];
  if (s.percent1RM != null) bits.push(`${s.percent1RM}%`);
  else if (s.weight === 0) bits.push("BW");
  else if (s.weight != null) bits.push(String(s.weight));
  if (s.rpe != null) bits.push(`RPE${s.rpe}`);
  return bits.length ? ` @ ${bits.join(" ")}` : "";
}

const sameButType = (a: CellSet, b: CellSet) => targetText({ ...a, setType: "normal" }) === targetText({ ...b, setType: "normal" }) && loadText(a) === loadText(b);

/** Sets back to the text a coach would type: "3×5+ @ 75%", "5 @ 65%, 5 @ 75%, 5+ @ 85%", "—".
 * Warm-ups are left out (they have their own switch); other set types show in Per set. */
export function cellText(sets: CellSet[]): string {
  const work = sets.filter((s) => s.setType !== "warmup");
  if (!work.length) return "—";
  const groups: CellSet[][] = [];
  for (const s of work) {
    const g = groups.at(-1);
    // A run of equal sets is one group; an AMRAP may only end one ("3×5+").
    if (g && g.at(-1)!.setType !== "amrap" && sameButType(g[0]!, s) && (s.setType === g[0]!.setType || s.setType === "amrap")) g.push(s);
    else groups.push([s]);
  }
  return groups.map((g) => `${g.length > 1 ? `${g.length}×` : ""}${targetText(g.at(-1)!)}${loadText(g[0]!)}`).join(", ");
}
