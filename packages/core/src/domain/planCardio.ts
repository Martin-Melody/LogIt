// Cardio and mobility in plan cells (round 2, canvas row TF; docs/plan-editor.md decisions 7–8). The same idea as a
// strength cell: commas separate what the client logs.
//
// Cardio, the pieces:   5km · 30:00 · 8x500m /3:30 (rest after each) · 6x1:00 /2:00 · 3000m, 2500m, 2000m /5:00
// How hard, after @:    @2:05/500m · @5:00/km · @zone2 · @hr140-150 · @rpe6 · easy / steady / hard (with or without the @)
// Mobility (drills):    2x10/side · 0:30-2:00/side · 1x15 · 5min (the whole drill)

import { readCell } from "./planCell";

export type CardioPiece = { distanceM?: number; durationSec?: number; restSec?: number };
export type CardioTarget = { pace?: { sec: number; perM: number }; zone?: number; hr?: [number, number]; rpe?: number;
  /** In a word, for cardio nobody measures ("20 min easy" on the bike; round 30, Pat). */
  feel?: "easy" | "steady" | "hard" };
export type CardioCell = { pieces: CardioPiece[]; target?: CardioTarget };
export type DrillCell = { sets: number; perSide?: boolean; reps?: number; repsMax?: number; holdSec?: number; holdMaxSec?: number; minutes?: number };
type Read<T> = { ok: true; cell: T } | { ok: false; error: string };

const time = (t: string): number | null => {
  let m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(t);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  if ((m = /^(\d{1,3}):(\d{2})$/.exec(t))) return Number(m[1]) * 60 + Number(m[2]);
  if ((m = /^(\d{1,4})\s*s(?:ec)?$/.exec(t))) return Number(m[1]);
  if ((m = /^(\d{1,3})\s*min$/.exec(t))) return Number(m[1]) * 60;
  return null;
};
const distance = (t: string): number | null => {
  const m = /^(\d{1,5}(?:[.,]\d+)?)\s*(m|km|k|mi)$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", "."));
  return Math.round(m[2] === "m" ? n : m[2] === "mi" ? n * 1609.344 : n * 1000);
};
const clock = (sec: number) => (sec >= 3600 ? `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);

/** A cardio cell: its pieces and how hard. Empty or "—" is not this week (no pieces). */
export function readCardioCell(text: string): Read<CardioCell> {
  const t = text.trim().toLowerCase().replace(/[×*]/g, "x").replace(/\s+/g, " ");
  if (t === "" || /^[-–—]$/.test(t)) return { ok: true, cell: { pieces: [] } };
  // "20 min easy" is "20 min @easy": the word needs no @.
  const word = /(?:\s|@)\s*(easy|steady|hard)$/.exec(t);
  const worded = word ? t.slice(0, word.index).trim() : t;
  const at = worded.indexOf("@");
  const body = at < 0 ? worded : worded.slice(0, at).trim();
  const how = at < 0 ? "" : worded.slice(at + 1).trim();
  const pieces: CardioPiece[] = [];
  for (const raw of body.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(?:(\d{1,2})\s*x\s*)?([^/]+?)(?:\s*\/\s*(.+))?$/.exec(part);
    if (!m) return { ok: false, error: `Can't read "${part}". Try 5km, 30:00 or 8x500m /3:30.` };
    const count = m[1] ? Number(m[1]) : 1;
    const amount = m[2]!.trim();
    const d = distance(amount), s = d == null ? time(amount) : null;
    if (d == null && s == null) return { ok: false, error: `Can't read "${amount}". A distance (500m, 5km) or a time (30:00, 90s).` };
    let rest: number | undefined;
    if (m[3]) {
      const r = time(m[3].trim().replace(/\s*rest$/, ""));
      if (r == null) return { ok: false, error: `Can't read the rest "${m[3]}". Try /3:30 or /90s.` };
      rest = r;
    }
    if (count < 1 || pieces.length + count > 40) return { ok: false, error: "Between 1 and 40 pieces." };
    for (let i = 0; i < count; i++) pieces.push({ ...(d != null ? { distanceM: d } : { durationSec: s! }), ...(rest != null ? { restSec: rest } : {}) });
  }
  // "3000m, 2500m, 2000m /5:00": a rest only on the last piece is the rest after each.
  const lastRest = pieces.at(-1)?.restSec;
  if (lastRest != null && pieces.slice(0, -1).every((p) => p.restSec == null)) for (const p of pieces) p.restSec = lastRest;
  // Rest after the last piece is the end of the session, not a rest.
  if (pieces.length) delete pieces[pieces.length - 1]!.restSec;
  let target: CardioTarget | undefined;
  if (word) target = { feel: word[1] as CardioTarget["feel"] };
  if (how) {
    target ??= {};
    for (const b of how.split(/\s+(?=zone|hr|rpe|easy|steady|hard|\d)/)) {
      let m: RegExpExecArray | null;
      if ((m = /^(\d{1,2}):(\d{2})\s*\/\s*(500\s*m?|km|1000\s*m|mi)$/.exec(b))) target.pace = { sec: Number(m[1]) * 60 + Number(m[2]), perM: m[3]!.startsWith("500") ? 500 : m[3] === "mi" ? 1609 : 1000 };
      else if ((m = /^zone\s*([1-5])$/.exec(b))) target.zone = Number(m[1]);
      else if ((m = /^hr\s*(\d{2,3})(?:\s*-\s*(\d{2,3}))?$/.exec(b))) target.hr = [Number(m[1]), Number(m[2] ?? m[1])];
      else if ((m = /^rpe\s*(\d{1,2})$/.exec(b)) && Number(m[1]) >= 1 && Number(m[1]) <= 10) target.rpe = Number(m[1]);
      else if (b === "easy" || b === "steady" || b === "hard") target.feel = b;
      else return { ok: false, error: `Can't read "@${b}". Try @2:05/500m, @5:00/km, @zone2, @hr140-150, @rpe7 or easy.` };
    }
  }
  return { ok: true, cell: { pieces, ...(target ? { target } : {}) } };
}

type Run = { piece: CardioPiece; n: number };
/** Equal pieces in a row with the same rest (the last piece has none: the session ends). */
function runs(pieces: CardioPiece[]): Run[] {
  const out: Run[] = [];
  pieces.forEach((p, i) => {
    const r = out.at(-1);
    const last = i === pieces.length - 1;
    if (r && r.piece.distanceM === p.distanceM && r.piece.durationSec === p.durationSec && (p.restSec === r.piece.restSec || (last && p.restSec == null))) r.n++;
    else out.push({ piece: p, n: 1 });
  });
  return out;
}
const amountText = (p: CardioPiece) => (p.distanceM != null ? (p.distanceM >= 1000 && p.distanceM % 1000 === 0 ? `${p.distanceM / 1000}km` : `${p.distanceM}m`) : clock(p.durationSec ?? 0));
const amountWords = (p: CardioPiece) => (p.distanceM != null ? (p.distanceM >= 5000 && p.distanceM % 500 === 0 ? `${p.distanceM / 1000} km` : `${p.distanceM} m`) : p.durationSec! % 60 === 0 && p.durationSec! >= 600 ? `${p.durationSec! / 60} min` : clock(p.durationSec!));
const paceText = (p: { sec: number; perM: number }) => `${clock(p.sec)}/${p.perM === 500 ? "500m" : p.perM === 1609 ? "mi" : "km"}`;

/** The short form back ("8x500m /3:30 @2:00/500m"), for editing. */
export function cardioText(c: CardioCell): string {
  if (!c.pieces.length) return "—";
  const text = runs(c.pieces).map((r) => `${r.n > 1 ? `${r.n}x` : ""}${amountText(r.piece)}${r.piece.restSec != null ? ` /${clock(r.piece.restSec)}` : ""}`).join(", ");
  const t = c.target;
  const how = t ? [t.pace ? paceText(t.pace) : null, t.zone ? `zone${t.zone}` : null, t.hr ? `hr${t.hr[0]}${t.hr[1] !== t.hr[0] ? `-${t.hr[1]}` : ""}` : null, t.rpe ? `rpe${t.rpe}` : null, t.feel ?? null].filter(Boolean).join(" ") : "";
  return how ? `${text} @${how}` : text;
}

/** What a cardio cell shows: "8 × 500 m, 3:30 rest after each" and how hard. */
export function cardioWords(c: CardioCell): string[] {
  if (!c.pieces.length) return ["—"];
  const rs = runs(c.pieces);
  const rests = [...new Set(c.pieces.slice(0, -1).map((p) => p.restSec ?? 0))];
  let line: string;
  if (rs.length === 1) {
    const r = rs[0]!;
    line = `${r.n > 1 ? `${r.n} × ` : ""}${amountWords(r.piece)}${r.n > 1 && rests.length === 1 && rests[0] ? `, ${clock(rests[0])} rest after each` : ""}`;
  } else {
    line = c.pieces.map(amountWords).join(", ");
    if (rests.length === 1 && rests[0]) line += `, ${clock(rests[0])} rest after each`;
    else if (rests.some(Boolean)) line += `, rest ${c.pieces.slice(0, -1).map((p) => clock(p.restSec ?? 0)).join(", ")}`;
  }
  const t = c.target;
  const how = t ? [t.pace ? `@ ${clock(t.pace.sec)} /${t.pace.perM === 500 ? "500 m" : t.pace.perM === 1609 ? "mile" : "km"}` : null, t.zone ? `zone ${t.zone}` : null, t.hr ? `heart rate ${t.hr[0]}${t.hr[1] !== t.hr[0] ? `-${t.hr[1]}` : ""}` : null, t.rpe ? `RPE ${t.rpe}` : null, t.feel ?? null].filter(Boolean).join(", ") : "";
  return how ? [line, how] : [line];
}

/** A drill's cell: the strength forms, plus a range of time held ("0:30-2:00/side") and minutes for the whole drill. */
export function readDrillCell(text: string): Read<DrillCell> {
  const t = text.trim().toLowerCase().replace(/[×*]/g, "x").replace(/\s+/g, " ");
  if (t === "" || /^[-–—]$/.test(t)) return { ok: true, cell: { sets: 0 } };
  let m = /^(\d{1,3})\s*min$/.exec(t);
  if (m) return { ok: true, cell: { sets: 1, minutes: Number(m[1]) } };
  const perSide = /\s*(?:\/\s*side|each side)\b/.test(t);
  const plain = t.replace(/\s*(?:\/\s*side|each side)\b/, "");
  m = /^(?:(\d{1,2})\s*x\s*)?(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(plain);
  if (m) return { ok: true, cell: { sets: m[1] ? Number(m[1]) : 1, holdSec: time(m[2]!)!, holdMaxSec: time(m[3]!)!, ...(perSide ? { perSide } : {}) } };
  const r = readCell(plain);
  if (!r.ok) return r;
  const s = r.sets;
  const first = s[0]!;
  if (s.some((x) => x.reps !== first.reps || x.repsMin !== first.repsMin || x.durationSec !== first.durationSec || x.weight != null || x.percent1RM != null))
    return { ok: false, error: "A drill takes one amount for every set: 2x10/side, 0:30/side or 0:30-2:00/side." };
  return { ok: true, cell: {
    sets: s.length,
    ...(perSide ? { perSide } : {}),
    ...(first.durationSec != null ? { holdSec: first.durationSec } : {}),
    ...(first.reps != null ? { reps: first.reps } : {}),
    ...(first.repsMin != null ? { reps: first.repsMin, repsMax: first.repsMax } : {}),
  } };
}

export function drillText(c: DrillCell): string {
  if (!c.sets) return "—";
  if (c.minutes) return `${c.minutes}min`;
  const amount = c.holdSec != null ? `${clock(c.holdSec)}${c.holdMaxSec ? `-${clock(c.holdMaxSec)}` : ""}` : `${c.reps ?? "?"}${c.repsMax ? `-${c.repsMax}` : ""}`;
  return `${c.sets > 1 ? `${c.sets}x` : ""}${amount}${c.perSide ? "/side" : ""}`;
}

export function drillWords(c: DrillCell): string {
  if (!c.sets) return "—";
  if (c.minutes) return `${c.minutes} min`;
  const amount = c.holdSec != null ? `${clock(c.holdSec)}${c.holdMaxSec ? `-${clock(c.holdMaxSec)}` : ""}` : `${c.reps ?? "?"}${c.repsMax ? `-${c.repsMax}` : ""}`;
  return `${c.sets > 1 ? `${c.sets} × ` : ""}${amount}${c.perSide ? " each side" : ""}`;
}
