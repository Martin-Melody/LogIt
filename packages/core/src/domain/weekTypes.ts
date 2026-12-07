// Week types (Phase 6.4, canvas PB5): a coach names each week and says what's different about it,
// on top of what the progression works out. Replaces "lighter weeks". A week's change applies to
// every exercise that week; "pauses" means the progression doesn't move on that week (a deload),
// so the next normal week carries on from the one before.

export type WeekKind = "normal" | "intro" | "deload" | "heavy" | "test" | "find" | "own";

export type WeekType = {
  kind: WeekKind;
  /** The coach's name for their own type ("Peak"); built-in kinds use their own label. */
  name?: string;
  /** Sets: × this (deload ½), then + setsDelta; at least 1. */
  setsTimes?: number;
  setsDelta?: number;
  /** Load: + this % (intro −10, heavy +5). */
  loadPct?: number;
  /** Reps: + this (heavy −2). */
  repsDelta?: number;
  /** The last set is as many as you can ("5+"). */
  lastSetAmrap?: boolean;
  /** Exactly these reps on every working set (B23 "Heavy singles": 1). */
  reps?: number;
  /** Load by effort or by max instead of loadPct (B23): RPE range, or % of the estimated max. */
  rpe?: [number, number];
  pctOfMax?: number;
  /** Only these lifts (B23 "On these lifts"); the rest of the day stays as planned. Unset = every lift. */
  lifts?: { id?: string; name: string }[];
  /** Back-off sets after the top set(s), at a % of it (B23). */
  backoff?: { sets: number; reps: number; pct: number };
  progression: "moves" | "pauses";
};

/** LogIt's own types (the coach's own are whatever they save). */
export const WEEK_TYPES: Record<Exclude<WeekKind, "own">, WeekType & { label: string; text: string }> = {
  normal: { kind: "normal", progression: "moves", label: "Normal", text: "The progression decides" },
  intro: { kind: "intro", loadPct: -10, progression: "moves", label: "Intro", text: "Easier start: load −10%" },
  deload: { kind: "deload", setsTimes: 0.5, progression: "pauses", label: "Deload", text: "Half the sets, same weights; the progression pauses" },
  heavy: { kind: "heavy", loadPct: 5, repsDelta: -2, progression: "moves", label: "Heavy", text: "Load +5%, 2 fewer reps" },
  test: { kind: "test", lastSetAmrap: true, progression: "moves", label: "Test", text: "Last set as many as you can; it sets the next estimate" },
  find: { kind: "find", progression: "pauses", label: "Find your weights", text: "Work up to the weights that fit; planned from there after" },
};

/** A week's type: its own, or the old "lighter" flag read as a deload; null for a normal week. */
/** The week a workout was in, kept on the workout (SessionSource.week) so history and analytics
 * know a deload from a step back. `of` = weeks in the program or block, when known. */
export type SessionWeek = { number: number; of?: number; kind: WeekKind; name: string; progression: "moves" | "pauses"; /** The lifter's own block it was in (a Mesocycle id). */ blockId?: string; /** The week's full type, for a block's own kinds. */ type?: WeekType };

export function sessionWeek(t: WeekType | null, number: number, of?: number, blockId?: string): SessionWeek {
  return { number, ...(of ? { of } : {}), kind: t?.kind ?? "normal", name: weekTypeLabel(t), progression: t?.progression ?? "moves", ...(blockId ? { blockId, ...(t ? { type: t } : {}) } : {}) };
}

/** A week planned easier on purpose (a deload, or the coach's own week that pauses): its sets
 * aren't "last time" and don't count as a drop. "Find your weights" pauses too, but what it
 * finds is what comes next, so it stays. */
export function isEasierWeek(w: Pick<SessionWeek, "kind" | "progression"> | null | undefined): boolean {
  return !!w && w.progression === "pauses" && w.kind !== "find";
}

export function weekTypeOf(week: { type?: WeekType; lighter?: boolean }): WeekType | null {
  if (week.type && week.type.kind !== "normal") return week.type;
  return week.lighter ? WEEK_TYPES.deload : null;
}

/** "Deload", or the coach's own name. */
export function weekTypeLabel(t: WeekType | null): string {
  if (!t) return "Normal";
  // A name the coach gave a stretch of these weeks ("Peak week") wins over the built-in label.
  return t.name?.trim() || (t.kind === "own" ? "Own week" : WEEK_TYPES[t.kind].label);
}

/** What it changes, in words: "Half the sets · load −10% · last set as many as you can". */
export function weekTypeText(t: WeekType): string {
  if (t.kind !== "own" && t.kind !== "normal") return WEEK_TYPES[t.kind].text;
  const bits: string[] = [];
  if (t.setsTimes && t.setsTimes !== 1) bits.push(t.setsTimes === 0.5 ? "half the sets" : `sets × ${t.setsTimes}`);
  if (t.setsDelta) bits.push(`${t.setsDelta > 0 ? "+" : ""}${t.setsDelta} ${Math.abs(t.setsDelta) === 1 ? "set" : "sets"}`);
  if (t.loadPct) bits.push(`load ${t.loadPct > 0 ? "+" : "−"}${Math.abs(t.loadPct)}%`);
  if (t.repsDelta) bits.push(`${t.repsDelta > 0 ? "+" : "−"}${Math.abs(t.repsDelta)} reps`);
  if (t.reps) bits.push(`${t.reps} ${t.reps === 1 ? "rep" : "reps"} exactly`);
  if (t.rpe) bits.push(`RPE ${t.rpe[0]}–${t.rpe[1]}`);
  if (t.pctOfMax) bits.push(`${t.pctOfMax}% of max`);
  if (t.backoff) bits.push(`then ${t.backoff.sets} × ${t.backoff.reps} at ${t.backoff.pct}%`);
  if (t.lifts?.length) bits.push(`on ${t.lifts.map((l) => l.name).join(", ")}`);
  if (t.lastSetAmrap) bits.push("last set as many as you can");
  if (t.progression === "pauses") bits.push("progression pauses");
  const s = bits.join(", ") || "Nothing changes";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The week's change to a planned set count. */
export function weekSets(t: WeekType | null, count: number): number {
  if (!t) return count;
  return Math.max(1, Math.round(count * (t.setsTimes ?? 1)) + (t.setsDelta ?? 0));
}

/** The week's change to a planned weight, rounded to `step`. */
export function weekWeight(t: WeekType | null, kg: number | undefined, step = 2.5): number | undefined {
  if (kg == null || !t?.loadPct) return kg;
  return Math.max(0, Math.round((kg * (1 + t.loadPct / 100)) / step) * step);
}

/** The week's change to planned reps text: "8" → "6", "6–8" → "4–6", and "+" on a test week. */
export function weekReps(t: WeekType | null, reps: string | undefined): string | undefined {
  if (!t || reps == null) return reps;
  let out = t.repsDelta ? reps.replace(/\d+/g, (n) => String(Math.max(1, Number(n) + t.repsDelta!))) : reps;
  if (t.lastSetAmrap && !out.endsWith("+")) out = `${out}+`;
  return out;
}

/** A week's change on the sets a progression planned (a split workout in a block): fewer or more working
 * sets, the load and reps moved, a last set as many as you can, a lifter's own week (B23) with exact reps,
 * load by RPE or % of max, back-off sets and only some lifts. For progressions that don't handle weeks
 * themselves (readsWeekTypes); warm-ups stay as they are. `e1rmKg` is the lift's estimate, when known. */
export function weekSuggestedSets<S extends { reps: number | [number, number]; weight: number; setType?: string }>(
  t: WeekType | null,
  sets: S[],
  ctx: { exercise?: { id?: string; name: string }; e1rmKg?: number | null } = {},
): S[] {
  if (!t) return sets;
  if (t.lifts?.length && ctx.exercise && !t.lifts.some((l) => (l.id && ctx.exercise!.id ? l.id === ctx.exercise!.id : l.name.trim().toLowerCase() === ctx.exercise!.name.trim().toLowerCase()))) return sets;
  const warm = sets.filter((s) => s.setType === "warmup");
  const work = sets.filter((s) => s.setType !== "warmup");
  if (!work.length) return sets;
  const n = weekSets(t, work.length);
  const step = (kg: number) => Math.max(0, Math.round(kg / 2.5) * 2.5);
  const est = ctx.e1rmKg ?? null;
  const moved = Array.from({ length: n }, (_, i) => {
    const s = work[Math.min(i, work.length - 1)]!;
    const reps = t.reps ?? (t.repsDelta ? (Array.isArray(s.reps) ? s.reps.map((r) => Math.max(1, r + t.repsDelta!)) as [number, number] : Math.max(1, s.reps + t.repsDelta)) : s.reps);
    const r = Array.isArray(reps) ? reps[1] : reps;
    // Epley turned round: the load for r reps with this many left in the tank.
    const weight = t.pctOfMax && est ? step((est * t.pctOfMax) / 100)
      : t.rpe && est ? step(est / (1 + (r + (10 - (t.rpe[0] + t.rpe[1]) / 2)) / 30))
      : weekWeight(t, s.weight) ?? s.weight;
    return { ...s, weight, reps, ...(t.lastSetAmrap && i === n - 1 ? { setType: "amrap" } : {}) } as S;
  });
  const top = moved.at(-1)!;
  const back = t.backoff ? Array.from({ length: t.backoff.sets }, () => ({ ...top, setType: "normal", reps: t.backoff!.reps, weight: step((top.weight * t.backoff!.pct) / 100) }) as S) : [];
  return [...warm, ...moved, ...back];
}

/** The week type a saved week stands for: its own, or LogIt's for a built-in kind; null for a normal week. */
export function sessionWeekType(w: SessionWeek | null | undefined): WeekType | null {
  if (!w || w.kind === "normal") return null;
  if (w.type) return w.type;
  if (w.kind === "own") return null;
  const { label: _l, text: _t, ...t } = WEEK_TYPES[w.kind];
  return t;
}
