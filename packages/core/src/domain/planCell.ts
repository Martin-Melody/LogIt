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
//
// Round 2 (canvas row ST). On the last set, like +:  4x12 RP · 8+4+2 (rest-pause) · 3x10 +2 drops @-20% · 15 myo 4x5
// On every set: 3x8-12F (to failure) · 3x10/side · @2rir · @-10% (lighter than the first set) · @BW+10
// Clusters: 5x(2+2+2). Rest-pause, drop and myo sets become the workout's own continuation sets.

import type { ProgramSet } from "./CoachProgram";
import type { SetType } from "./workout";
import { formatWeight, fromDisplayWeight, roundDisplayWeight, toDisplayWeight, type WeightUnit } from "./units";

export type CellSet = Pick<ProgramSet, "setType" | "reps" | "repsMin" | "repsMax" | "weight" | "percent1RM" | "rpe" | "durationSec" | "distanceM"
  | "perSide" | "dropPct" | "offTopPct" | "rir" | "cluster" | "plusBodyweight">;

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
  if (!sets.length) return { ok: false, error: "Nothing to read. Try 3x8 or 5x5 @75%." };
  // Back-off sets ("@-10%") are lighter than the cell's first set; worked out when its load is known.
  const top = sets[0]!;
  if (top.offTopPct != null) return { ok: false, error: "@-10% is lighter than the first set: put a top set first, like 1x3 @RPE8, 4x5 @-10%." };
  for (const x of sets) if (x.offTopPct != null) {
    const k = 1 - x.offTopPct / 100;
    if (top.percent1RM != null) x.percent1RM = Math.round(top.percent1RM * k * 10) / 10;
    else if (top.weight) x.weight = Math.round(top.weight * k * 2) / 2;
  }
  return { ok: true, sets };
}

function readGroup(part0: string): CellRead {
  let part = part0;
  const cut = (m: RegExpExecArray) => (part = (part.slice(0, m.index) + part.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim());
  // Marks on the last set or every set (round 2), taken out before the sets are read.
  let m: RegExpExecArray | null;
  let drops: { n: number; pct: number } | null = null;
  if ((m = /\s*\+\s*(\d{1,2})\s*drops?(?:\s*@\s*-\s*(\d{1,2})\s*%)?/.exec(part))) {
    drops = { n: Number(m[1]), pct: m[2] ? Number(m[2]) : 20 };
    if (drops.n < 1 || drops.n > 5) return { ok: false, error: "Between 1 and 5 drops." };
    cut(m);
  }
  let myo: { n: number; reps: number } | null = null;
  if ((m = /^(?:1\s*x\s*)?(\d{1,3})\s*myo\s*(\d{1,2})\s*x\s*(\d{1,2})/.exec(part))) {
    myo = { n: Number(m[2]), reps: Number(m[3]) };
    part = `${m[1]}${part.slice(m[0].length)}`;
  }
  // "F" or "to failure" as its own word, anywhere after the sets ("3x8 @80 F").
  let failWord = false;
  if ((m = /\s+(?:f|to failure)(?=\s|$)/.exec(part))) { failWord = true; cut(m); }
  let rp: number[] | true | null = null;
  if ((m = /\s+rp\b/.exec(part))) { rp = true; cut(m); }
  let perSide = false;
  if ((m = /\s*(?:\/\s*side|each side)\b/.exec(part))) { perSide = true; cut(m); }
  part = part.replace(/bw\s*\+\s*/g, "bw+");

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

  const mm = /^(?:(\d{1,2})\s*x\s*)?(.*)$/.exec(presc)!;
  const count = mm[1] ? Number(mm[1]) : 1;
  let what = mm[2]!.trim();
  if (count < 1) return { ok: false, error: "At least one set." };
  if (!what) return { ok: false, error: `Reps missing. Try ${count}x8 or ${count}x8-12.` };
  let failure = failWord;
  const f = /^(.+?)\s*(?:f|to failure)$/.exec(what);
  if (f && /\d/.test(f[1]!)) { failure = true; what = f[1]!; }

  const base: CellSet = { setType: "normal" };
  let plus = false;
  let target: RegExpExecArray | null;
  if ((target = /^(\d{1,3})((?:\s*\+\s*\d{1,3})+)$/.exec(what))) {
    // "8+4+2": a rest-pause set and its mini-sets.
    base.reps = Number(target[1]);
    rp = target[2]!.split("+").map((x) => x.trim()).filter(Boolean).map(Number);
  } else if ((target = /^\((\d{1,2}(?:\s*\+\s*\d{1,2})+)\)$/.exec(what))) {
    base.cluster = target[1]!.split("+").map((x) => Number(x.trim()));
    base.reps = base.cluster.reduce((a, b) => a + b, 0);
  } else if ((target = /^(\d{1,3})\s*[-–]\s*(\d{1,3})(\+)?$/.exec(what))) {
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
    return { ok: false, error: `Can't read "${what}". Try 8, 8-12, 5+, 0:45 or 40m. RP, F and drops go after the sets: 3x8 RP.` };
  }

  if (bodyweight) base.weight = 0;
  for (const bit of load.split(/\s(?=rpe|bw|\d|-)/)) {
    const b = bit.trim();
    if (!b) continue;
    let l: RegExpExecArray | null;
    if (b === "bw") base.weight = 0;
    else if ((l = /^bw\+(\d{1,3}(?:[.,]\d+)?)\s*(?:kg)?$/.exec(b))) { base.weight = num(l[1]!); base.plusBodyweight = true; }
    else if ((l = /^rpe\s*(\d{1,2}(?:[.,]5)?)$/.exec(b))) {
      const rpe = num(l[1]!);
      if (rpe < 1 || rpe > 10) return { ok: false, error: "RPE goes from 1 to 10." };
      base.rpe = rpe;
    } else if ((l = /^(\d(?:[.,]5)?)\s*rir$/.exec(b))) {
      const rir = num(l[1]!);
      if (rir > 6) return { ok: false, error: "Reps in reserve go from 0 to 6." };
      base.rpe = 10 - rir;
      base.rir = true;
    } else if ((l = /^-\s*(\d{1,2})\s*%$/.exec(b))) base.offTopPct = Number(l[1]);
    else if ((l = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(b))) {
      const p = num(l[1]!);
      if (p <= 0 || p > 150) return { ok: false, error: "A % of their max goes up to 150." };
      base.percent1RM = p;
    } else if ((l = /^(\d{1,4}(?:[.,]\d+)?)\s*(?:kg)?$/.exec(b))) base.weight = num(l[1]!);
    else return { ok: false, error: `Can't read "@${b}". Try @75%, @80, @RPE8 or @2RIR.` };
  }
  if (perSide) base.perSide = true;
  if (failure) base.setType = "failure";

  const sets: CellSet[] = Array.from({ length: count }, () => ({ ...base }));
  if (plus) sets[count - 1] = { ...sets[count - 1]!, setType: "amrap" as SetType };
  const lead = sets[count - 1]!;
  const { cluster: _c, ...plain } = lead;
  if (rp === true) sets.push(...Array.from({ length: 2 }, () => ({ ...plain, setType: "rest-pause" as SetType, reps: undefined, repsMin: undefined, repsMax: undefined })).map(clean));
  else if (rp) sets.push(...rp.map((reps) => clean({ ...plain, setType: "rest-pause" as SetType, reps })));
  if (myo) sets.push(...Array.from({ length: myo.n }, () => clean({ ...plain, setType: "myo-reps" as SetType, reps: myo!.reps, repsMin: undefined, repsMax: undefined })));
  if (drops) {
    let prev = lead;
    for (let i = 0; i < drops.n; i++) {
      const k = 1 - drops.pct / 100;
      const d = clean({ ...plain, setType: "dropset" as SetType, reps: undefined, repsMin: undefined, repsMax: undefined, rpe: undefined, dropPct: drops.pct,
        ...(prev.percent1RM != null ? { percent1RM: Math.round(prev.percent1RM * k * 10) / 10 } : {}),
        ...(prev.weight ? { weight: Math.round(prev.weight * k * 2) / 2 } : {}) });
      sets.push(d);
      prev = d;
    }
  }
  return { ok: true, sets };
}

/** Drops keys whose value is undefined, so a set equals what was typed. */
function clean(x: CellSet): CellSet {
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as CellSet;
}

/** A set's target part: "5", "8-12", "5+", "0:45", "40m", "+", "(2+2+2)". */
function targetText(s: CellSet): string {
  const plus = s.setType === "amrap" ? "+" : "";
  if (s.cluster?.length) return `(${s.cluster.join("+")})`;
  if (s.durationSec != null) return `${Math.floor(s.durationSec / 60)}:${String(s.durationSec % 60).padStart(2, "0")}`;
  if (s.distanceM != null) return `${s.distanceM}m`;
  if (s.repsMin != null && s.repsMax != null) return `${s.repsMin}-${s.repsMax}${plus}`;
  if (s.reps != null) return `${s.reps}${plus}`;
  return plus || "?";
}

function loadText(s: CellSet): string {
  const bits: string[] = [];
  if (s.offTopPct != null) bits.push(`-${s.offTopPct}%`);
  else if (s.percent1RM != null) bits.push(`${s.percent1RM}%`);
  else if (s.weight === 0) bits.push("BW");
  else if (s.weight != null) bits.push(s.plusBodyweight ? `BW+${s.weight}` : String(s.weight));
  if (s.rpe != null) bits.push(s.rir ? `${10 - s.rpe}RIR` : `RPE${s.rpe}`);
  return bits.length ? ` @ ${bits.join(" ")}` : "";
}

const CONTINUES = new Set<string>(["dropset", "rest-pause", "myo-reps"]);
const sameButType = (a: CellSet, b: CellSet) => targetText({ ...a, setType: "normal" }) === targetText({ ...b, setType: "normal" }) && loadText(a) === loadText(b) && !!a.perSide === !!b.perSide;

type Group = { sets: CellSet[]; after: CellSet[] };

/** Runs of equal sets, each with the drop, rest-pause or myo-rep sets that follow its last set. */
function groupsOf(sets: CellSet[]): Group[] {
  const groups: Group[] = [];
  for (const s of sets.filter((x) => x.setType !== "warmup")) {
    const g = groups.at(-1);
    if (CONTINUES.has(s.setType) && g) { g.after.push(s); continue; }
    // A run of equal sets is one group; an AMRAP may only end one ("3×5+").
    if (g && !g.after.length && g.sets.at(-1)!.setType !== "amrap" && sameButType(g.sets[0]!, s) && (s.setType === g.sets[0]!.setType || s.setType === "amrap")) g.sets.push(s);
    else groups.push({ sets: [s], after: [] });
  }
  // Myo-reps and exact rest-pause mini-sets belong to one lead set: "3x15, 15 myo 4x5".
  return groups.flatMap((g) => {
    const exactRp = g.after.length && g.after[0]!.setType === "rest-pause" && g.after.some((x) => x.reps != null);
    if (g.sets.length > 1 && g.after.length && (g.after[0]!.setType === "myo-reps" || exactRp))
      return [{ sets: g.sets.slice(0, -1), after: [] }, { sets: [g.sets.at(-1)!], after: g.after }];
    return [g];
  });
}

const kindOf = (g: Group) => g.after[0]?.setType;

/** Sets back to the text a coach would type: "3×5+ @ 75%", "5 @ 65%, 5 @ 75%, 5+ @ 85%", "4×12 @ RPE8 RP", "—".
 * Warm-ups are left out (they have their own switch). */
export function cellText(sets: CellSet[]): string {
  const groups = groupsOf(sets);
  if (!groups.length) return "—";
  return groups.map((g) => {
    const first = g.sets[0]!, last = g.sets.at(-1)!;
    const n = g.sets.length > 1 ? `${g.sets.length}×` : "";
    const side = first.perSide ? "/side" : "";
    const fail = first.setType === "failure" ? "F" : "";
    const kind = kindOf(g);
    if (kind === "myo-reps") return `${targetText(last)}${loadText(first)} myo ${g.after.length}×${g.after[0]!.reps ?? "?"}`;
    if (kind === "rest-pause" && g.after.some((x) => x.reps != null)) return `${[last, ...g.after].map((x) => x.reps ?? "?").join("+")}${loadText(first)}`;
    let text = `${n}${targetText(last)}${fail}${side}${loadText(first)}`;
    if (kind === "rest-pause") text += " RP";
    if (kind === "dropset") {
      const pct = g.after[0]!.dropPct ?? 20;
      text += ` +${g.after.length} ${g.after.length === 1 ? "drop" : "drops"}${pct !== 20 ? ` @ -${pct}%` : ""}`;
    }
    return text;
  }).join(", ");
}

/** A hold's time as the plan table writes it: "30 s", "1:30". One way for the table, the day page and the summaries. */
export function holdText(sec: number): string {
  return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** What a cell shows, a line per group of sets, in words (round 2: type short, read words).
 * `kg` writes a weight in the reader's unit (kg by default). */
export function cellWords(sets: CellSet[], kg: (w: number) => string = (w) => formatWeight(w, "kg")): string[] {
  const groups = groupsOf(sets);
  if (!groups.length) return ["—"];
  const effort = (s: CellSet) => (s.rpe == null ? null : s.rir ? `${10 - s.rpe} in reserve` : `RPE ${s.rpe}`);
  const loadWords = (s: CellSet) => {
    const bits: string[] = [];
    if (s.percent1RM != null) bits.push(`${s.percent1RM}%`);
    else if (s.weight === 0) bits.push("BW");
    else if (s.weight != null) bits.push(s.plusBodyweight ? `BW + ${kg(s.weight)}` : kg(s.weight));
    const e = effort(s);
    if (e) bits.push(e);
    return bits.length ? ` @ ${bits.join(" ")}` : "";
  };
  const targetWords = (s: CellSet) => {
    if (s.durationSec != null) return holdText(s.durationSec);
    if (s.distanceM != null) return `${s.distanceM} m`;
    return targetText(s);
  };
  return groups.map((g) => {
    const first = g.sets[0]!, last = g.sets.at(-1)!;
    const count = g.sets.length;
    const kind = kindOf(g);
    if (kind === "myo-reps") return `${targetWords(last)}${loadWords(first)}, then ${g.after.length} × ${g.after[0]!.reps ?? "?"} myo-reps`;
    if (kind === "rest-pause" && g.after.some((x) => x.reps != null)) return `${[last, ...g.after].map((x) => x.reps ?? "?").join(" + ")} rest-pause${loadWords(first)}`;
    const load = first.offTopPct != null ? ` at ${first.offTopPct}% less` : loadWords(first);
    let line = first.cluster?.length
      ? `${count} ${count === 1 ? "cluster" : "clusters"} of ${first.cluster.join("+")}${load}`
      : `${count > 1 ? `${count} × ` : ""}${targetWords(last)}${first.perSide ? " each side" : ""}${load}`;
    if (first.offTopPct != null) line = `then ${line}`;
    if (first.setType === "failure") line += ", to failure";
    if (kind === "rest-pause") line += ", last set rest-pause";
    if (kind === "dropset") line += `, last set ${g.after.length} ${g.after.length === 1 ? "drop" : "drops"} of ${g.after[0]!.dropPct ?? 20}%`;
    return line;
  });
}

// ── Units: a cell is typed and read in the person's unit, and stored in kg ──

/** Sets typed in `unit` → kg for storage. */
export function setsToKg<T extends CellSet>(sets: T[], unit: WeightUnit): T[] {
  return unit === "kg" ? sets : sets.map((s) => (s.weight ? { ...s, weight: fromDisplayWeight(s.weight, unit) } : s));
}

/** The short form in `unit`, for editing a stored cell ("3×5 @ 135" for a lb coach). */
export function cellTextIn(sets: CellSet[], unit: WeightUnit): string {
  return cellText(unit === "kg" ? sets : sets.map((s) => (s.weight ? { ...s, weight: roundDisplayWeight(toDisplayWeight(s.weight, unit), unit) } : s)));
}

/** What a stored cell shows, in `unit`. */
export function cellWordsIn(sets: CellSet[], unit: WeightUnit): string[] {
  return cellWords(sets, (w) => formatWeight(w, unit));
}
