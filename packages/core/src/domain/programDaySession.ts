// The workout a coach program day starts: one exercise per strength block, one
// (uncompleted) set per prescribed set with the target reps/weight already entered so the
// user just confirms or adjusts. Cardio blocks are added empty. Blocks the coach gave the
// same `supersetGroup` become one superset, whatever its size, unless the coach made it a circuit.
//
// Program data v2 adds circuits (their members, run with the circuit timer), mobility drills
// and plugin blocks. A block this app can't run (a newer type, or one needing a newer app, or a
// plugin that isn't there) is left out, and the day's list says "Update LogIt to see this
// part" (unrunnableBlocks); the rest of the day works.

import { warmupSets } from "./warmup";
import { canRunBlock, dayForWeek, inWeek, phaseAt, restText, type CoachProgram, type ProgramBlock, type ProgramDay, type ProgramPhase, phaseBlock } from "./CoachProgram";
import { createId } from "./ids";
import { circuitRounds, planForWeek, type PlanCell } from "./programPlan";
import { cardioWords } from "./planCardio";
import { addPluginBlock, repeatLastEntry, setBlockFieldValue, updatePluginBlock, type BlockDeclaration } from "./blockPlugin";
import {
  type WorkoutSession,
  createSession,
  addExercise,
  addSet,
  addCardioBlock,
  addMobilityBlock,
  addMobilitySet,
  updateMobilitySet,
  getExercises,
  groupIntoSuperset,
  blockSuperset,
  setGroupSettings,
  type MobilityBlockData,
} from "./workout";

function sortByOrderIndex<T extends { orderIndex: number }>(arr: T[]): T[] {
  return [...arr].sort((a, b) => a.orderIndex - b.orderIndex);
}

function targetReps(set: Extract<ProgramBlock, { type: "strength" }>["sets"][number]): number {
  return set.reps ?? set.repsMin ?? 0;
}

export type ProgramDayOptions = {
  /** This app's version ("1.1.0"); blocks needing a newer one are left out. */
  appVersion?: string | null;
  /** What the rule plans this week for an exercise (programPlan.planForWeek): its weight,
   * reps and number of sets replace the typed ones. */
  plan?: (blockId: string) => PlanCell | null;
  /** The plugin's block declaration, when it's installed and allowed (canvas PG8). */
  pluginBlock?: (pluginId: string) => BlockDeclaration | null;
  /** This week of the program (1-based), for circuits that add a round every two weeks. */
  weekNumber?: number;
  /** The phase this week is in (6.10): its block plugin runs each lift, like the Weight finder. */
  phase?: ProgramPhase | null;
};

/** The blocks of a day this app can't run, for "Update LogIt to see this part". */
export function unrunnableBlocks(day: ProgramDay, opts: ProgramDayOptions = {}): ProgramBlock[] {
  return day.blocks.filter((b) => !canRunBlock(b, opts.appVersion) || (b.type === "plugin" && !opts.pluginBlock?.(b.pluginId)));
}

/** A mobility drill with `count` sets (an L/R pair counts once), each with a hold goal. */
function addDrill(
  session: WorkoutSession,
  drill: { drillName: string; drillId?: string; metric?: MobilityBlockData["metric"]; perSide?: boolean },
  count: number,
  targetSec?: number,
): { session: WorkoutSession; blockId: string } {
  session = addMobilityBlock(session, drill);
  const blockId = session.blocks.at(-1)!.id;
  for (let i = 1; i < count; i++) session = addMobilitySet(session, blockId);
  if (targetSec) {
    const data = session.blocks.at(-1)!.data as MobilityBlockData;
    for (const s of data.sets) session = updateMobilitySet(session, blockId, s.id, { targetSec });
  }
  return { session, blockId };
}

/** The workout a coach program day starts, not yet saved. */
export function programDaySession(day0: ProgramDay, opts: ProgramDayOptions = {}): WorkoutSession {
  const day = withGroupRounds(day0, opts.weekNumber ?? 1);
  let session = createSession();
  const groups = new Map<string, string[]>();
  const skip = new Set(unrunnableBlocks(day, opts).map((b) => b.id));

  // A plugin block that can't run here (not added or not allowed) is a note, so it's still
  // done, just logged by hand (canvas Q4/PG8). Newer block types say "Update LogIt" on the day.
  const notes: string[] = [];
  let findNote = false;
  for (const block of sortByOrderIndex(day.blocks)) {
    // An exercise for part of the program only runs in its weeks (6.7).
    if (opts.weekNumber != null && !inWeek(block, opts.weekNumber)) continue;
    if (skip.has(block.id)) {
      if (block.type === "plugin" && canRunBlock(block, opts.appVersion)) notes.push(pluginNote(block));
      continue;
    }
    if (block.type === "strength" && (block.measure === "time" || block.measure === "distance")) {
      // A hold runs as a timed drill and a carry as distance, the way the workout logs them (6.6).
      const work = sortByOrderIndex(block.sets).filter((s) => s.setType !== "warmup");
      const count = Math.max(1, opts.plan?.(block.id)?.sets ?? work.length);
      const first = work[0];
      if (block.measure === "time") {
        session = addDrill(session, { drillName: block.exerciseName, metric: "hold", perSide: block.perSide }, count, first?.durationSec).session;
      } else {
        session = withPlanned(addCardioBlock(session, block.exerciseName), `${count} × ${first?.distanceM ?? "?"} m${block.perSide ? " each side" : ""}`);
      }
    } else if (block.type === "strength" && opts.phase && phaseBlock(opts.phase) && (block.measure ?? "weight") !== "reps" && liftIn(opts.phase, block.exerciseName) && opts.pluginBlock?.(phaseBlock(opts.phase)!)) {
      // A phase's block runs the lift (canvas SP6): its exercise field is the lift, one entry a
      // set to start; its entries count as sets of the lift (6.1).
      const decl = opts.pluginBlock(phaseBlock(opts.phase)!)!;
      session = addPluginBlock(session, decl);
      const blockId = session.blocks.at(-1)!.id;
      const liftKey = [...decl.blockFields, ...decl.fields].find((f) => f.type === "exercise")?.key;
      if (liftKey) session = updatePluginBlock(session, blockId, decl, setBlockFieldValue(liftKey, block.exerciseName));
      // A max test starts with three singles to work up through; more are a tap away.
      const count = Math.max(opts.phase.findsMax ? 3 : 1, sortByOrderIndex(block.sets).filter((s) => s.setType !== "warmup").length);
      for (let i = 1; i < count; i++) session = updatePluginBlock(session, blockId, decl, repeatLastEntry);
    } else if (block.type === "strength") {
      if (opts.phase?.findsWeights) findNote = true;
      session = addExercise(session, {
        exerciseName: block.exerciseName,
        exerciseId: block.exerciseId,
      });
      const entryId = getExercises(session).at(-1)?.id;
      // The rule's numbers for this week, when it planned some (lighter weeks have fewer sets).
      const cell = opts.plan?.(block.id) ?? null;
      const planned = cell && (cell.source === "rule" || cell.source === "pinned") ? cell : null;
      // A week's set count holds even when the rule had no weight to plan from (a deload in week 1).
      const plannedSets = planned?.sets || (cell?.source === "words" ? cell.sets : 0) || 0;
      // Warm-ups the coach planned in or left out (builder round 2); otherwise as typed.
      let ordered = sortByOrderIndex(block.sets);
      if (block.warmups === "off") ordered = ordered.filter((s) => s.setType !== "warmup");
      const working = ordered.filter((s) => s.setType !== "warmup");
      if (block.warmups === "on" && !ordered.some((s) => s.setType === "warmup")) {
        const top = (planned && planned.weight) || working[0]?.weight || 0;
        if (top > 0) ordered = [...warmupSets(top).map((w, i) => ({ id: `${block.id}_w${i}`, orderIndex: -10 + i, setType: "warmup" as const, reps: w.reps, weight: w.weight })), ...ordered];
      }
      const keep = plannedSets ? new Set(working.slice(0, plannedSets).map((s) => s.id)) : null;
      const plannedReps = planned?.reps ? Number.parseInt(planned.reps, 10) : NaN;
      // A test week's "5+": the last working set is as many as they can.
      const amrapLast = !!planned?.reps?.endsWith("+");
      // A week that adds sets (a week type with + sets) repeats the last working set.
      const extra = plannedSets && working.length ? Math.max(0, plannedSets - working.length) : 0;
      const sets = [...ordered, ...Array.from({ length: extra }, () => working.at(-1)!)];
      const lastWork = (plannedSets || working.length) - 1;
      if (entryId) {
        let w = -1;
        for (const set of sets) {
          if (keep && set.setType !== "warmup" && !keep.has(set.id)) continue;
          if (set.setType !== "warmup") w++;
          const usePlan = planned && set.setType !== "warmup";
          session = addSet(session, entryId, {
            reps: usePlan && Number.isFinite(plannedReps) ? plannedReps : targetReps(set),
            // A bodyweight exercise ("Reps") carries no weight; "+ added weight" is the belt's.
            weight: block.measure === "reps" ? 0 : usePlan && planned!.weight != null ? planned!.weight : (set.weight ?? 0),
            setType: amrapLast && set.setType !== "warmup" && w === lastWork ? "amrap" : set.setType,
            ...(set.restSec ? { restDurationMs: set.restSec * 1000 } : {}),
            ...(set.rpe && set.setType !== "warmup" ? { targetRpe: set.rpe } : {}),
          });
        }
        session = withCoachWords(session, { note: [block.note, setWords(working)].filter(Boolean).join(" ") || undefined, tempo: working.find((s) => s.tempo?.trim())?.tempo });
      }
    } else if (block.type === "cardio") {
      session = withCoachWords(withPieces(withPlanned(addCardioBlock(session, block.activityName), cardioPlanned(block)), block), { note: block.note });
    } else if (block.type === "mobility") {
      // "Shoulder CARs · 5 min" (R24): one timed set of the whole time, with the hold timer.
      const forTime = !!block.minutes && !block.targetSec;
      const added = forTime
        ? addDrill(session, { ...block, metric: "hold", perSide: false }, 1, block.minutes! * 60)
        : addDrill(session, block, Math.max(1, block.sets ?? 1), block.targetSec);
      // Reps and ranges the set rows can't hold ("15 each side", "hold 0:30-2:00") go in the coach's words.
      const amount = block.reps != null ? `${block.reps}${block.repsMax ? `-${block.repsMax}` : ""} reps${block.perSide ? " each side" : ""} a set.` : block.holdMaxSec ? `Hold ${restText(block.targetSec ?? 0)}-${restText(block.holdMaxSec)}${block.perSide ? " each side" : ""}.` : "";
      session = withCoachWords(added.session, { note: [block.note, amount].filter(Boolean).join(" ") || undefined, minutes: block.minutes });
      if (block.progressionId) session = { ...session, blocks: session.blocks.map((b) => (b.id === added.blockId ? { ...b, data: { ...(b.data as MobilityBlockData), algorithmId: block.progressionId } } : b)) };
    } else if (block.type === "plugin") {
      const decl = opts.pluginBlock!(block.pluginId)!;
      session = addPluginBlock(session, decl);
      const blockId = session.blocks.at(-1)!.id;
      for (const [key, value] of Object.entries(block.values ?? {})) {
        session = updatePluginBlock(session, blockId, decl, setBlockFieldValue(key, value));
      }
      for (let i = 1; i < Math.min(50, block.entries ?? 1); i++) session = updatePluginBlock(session, blockId, decl, repeatLastEntry);
    } else if (block.type === "circuit") {
      // Each member gets one set per round; then they run as one circuit.
      const rounds = circuitRounds(block, opts.weekNumber ?? 1);
      const ids: string[] = [];
      for (const m of block.members) {
        if (m.durationSec) {
          const added = addDrill(session, { drillName: m.exerciseName, metric: "hold" }, rounds, m.durationSec);
          session = added.session;
          ids.push(added.blockId);
        } else {
          session = addExercise(session, { exerciseName: m.exerciseName, exerciseId: m.exerciseId });
          const entryId = getExercises(session).at(-1)!.id;
          for (let r = 0; r < rounds; r++) session = addSet(session, entryId, { reps: m.reps ?? 0, weight: 0, setType: "normal" });
          ids.push(session.blocks.at(-1)!.id);
        }
      }
      if (ids.length) {
        session = groupIntoSuperset(session, ids, undefined, "circuit");
        const first = session.blocks.find((b) => b.id === ids[0]);
        const supersetId = first ? blockSuperset(first)?.id : undefined;
        if (supersetId) {
          session = setGroupSettings(session, supersetId, {
            ...(block.memberRestSec != null ? { memberRestMs: block.memberRestSec * 1000 } : {}),
            ...(block.roundRestSec != null ? { roundRestMs: block.roundRestSec * 1000 } : {}),
          });
        }
      }
      continue;
    }
    const group = block.supersetGroup?.trim();
    if (group) groups.set(group, [...(groups.get(group) ?? []), session.blocks.at(-1)!.id]);
  }

  // A group stays a superset whatever its size unless the coach made it a circuit (6.6).
  for (const [gid, ids] of groups) {
    if (ids.length < 2) continue;
    const g = day.groups?.find((x) => x.id === gid);
    session = groupIntoSuperset(session, ids, g?.name, g?.kind ?? "superset");
    const first = session.blocks.find((b) => b.id === ids[0]);
    const sid = first ? blockSuperset(first)?.id : undefined;
    if (sid && g && (g.memberRestSec != null || g.roundRestSec != null || g.clock)) {
      session = setGroupSettings(session, sid, {
        ...(g.memberRestSec != null ? { memberRestMs: g.memberRestSec * 1000 } : {}),
        ...(g.roundRestSec != null ? { roundRestMs: g.roundRestSec * 1000 } : {}),
        ...(g.clock ? { clock: g.clock } : {}),
      });
    }
  }
  // Without the phase's block on this phone, a find week still says what to do.
  if (findNote) notes.unshift("Find your weights: go up each set until you could only have done 1 or 2 more reps. That set is the one that counts.");
  return notes.length ? { ...session, note: notes.join("\n") } : session;
}

/** A phase's block runs on its lifts only (a max test on the big three); others run as usual. */
const liftIn = (phase: { lifts?: string[] }, name: string) => !phase.lifts || phase.lifts.some((l) => l.trim().toLowerCase() === name.trim().toLowerCase());

/** A group that adds a round every two weeks (6.6 r2): its members get the extra sets. */
/** What a set row can't show (round 2 cell marks), said in the coach's words: each side, clusters, back-offs. */
export function setWords(sets: Extract<ProgramBlock, { type: "strength" }>["sets"]): string {
  const out: string[] = [];
  if (sets.some((s) => s.perSide)) out.push("Each side.");
  const cl = sets.find((s) => s.cluster?.length);
  if (cl) out.push(`Each set is a cluster of ${cl.cluster!.join("+")} with a short rest (about 20 s) between.`);
  const off = sets.find((s) => s.offTopPct != null && s.weight == null && s.percent1RM == null);
  if (off) out.push(`Back-off sets: ${off.offTopPct}% lighter than your first set.`);
  return out.join(" ");
}

function withGroupRounds(day: ProgramDay, week: number): ProgramDay {
  const extra = Math.floor((week - 1) / 2);
  const adding = new Set((day.groups ?? []).filter((g) => g.progression === "add-round").map((g) => g.id));
  if (!extra || !adding.size) return day;
  return {
    ...day,
    blocks: day.blocks.map((b) => {
      if (!b.supersetGroup || !adding.has(b.supersetGroup)) return b;
      if (b.type === "mobility") return { ...b, sets: (b.sets ?? 1) + extra };
      if (b.type !== "strength") return b;
      const last = [...b.sets].sort((x, y) => x.orderIndex - y.orderIndex).at(-1);
      return last ? { ...b, sets: [...b.sets, ...Array.from({ length: extra }, (_, i) => ({ ...last, id: `${last.id}_r${i + 1}`, orderIndex: last.orderIndex + i + 1 }))] } : b;
    }),
  };
}

/** The last block added, with what the program planned for it in words. */
/** A cardio row's pieces as the workout's intervals, ready to log (round 2): the distance or time it asks for,
 * and the rest after it as the interval's note. */
function withPieces(session: WorkoutSession, b: Extract<ProgramBlock, { type: "cardio" }>): WorkoutSession {
  if (!b.pieces?.length) return session;
  const last = session.blocks.at(-1)!;
  const intervals = b.pieces.map((p, i) => ({ id: createId("int"), orderIndex: i, distanceM: p.distanceM ?? null, durationMs: p.durationSec != null ? p.durationSec * 1000 : null,
    note: p.restSec ? `then ${restText(p.restSec)} rest` : null }));
  return { ...session, blocks: [...session.blocks.slice(0, -1), { ...last, data: { ...(last.data as object), intervals } } as typeof last] };
}

function withPlanned(session: WorkoutSession, planned: string): WorkoutSession {
  if (!planned) return session;
  const last = session.blocks.at(-1)!;
  return { ...session, blocks: [...session.blocks.slice(0, -1), { ...last, data: { ...(last.data as object), planned } } as typeof last] };
}

/** "20 min · 5 km", "6 × 1:00 hard, 2:00 easy · zone 2". */
export function cardioPlanned(b: Extract<ProgramBlock, { type: "cardio" }>): string {
  if (b.pieces?.length) return cardioWords({ pieces: b.pieces, ...(b.target ? { target: b.target } : {}) }).join(" · ");
  const bits: string[] = [];
  if (b.intervals) bits.push(`${b.intervals.repeat} × ${restText(b.intervals.workSec)}${b.intervals.easySec ? `, ${restText(b.intervals.easySec)} easy` : ""}`);
  if (b.targetDurationSec) bits.push(`${Math.round(b.targetDurationSec / 60)} min`);
  if (b.targetDistanceM) bits.push(`${b.targetDistanceM / 1000} km`);
  if (b.effort?.trim()) bits.push(b.effort.trim());
  return bits.join(" · ");
}

/** "From your program: EMOM timer · Minutes 10, Exercise Push-up, Reps 8" */
function pluginNote(b: Extract<ProgramBlock, { type: "plugin" }>): string {
  if (b.settingsText) return `From your program: ${b.name} · ${b.settingsText}`;
  const vals = Object.entries(b.values ?? {}).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k} ${Array.isArray(v) ? v.join("/") : String(v)}`);
  return `From your program: ${b.name}${vals.length ? ` · ${vals.join(", ")}` : ""}`;
}

/** Whether a day needs its numbers planned (a rule, week types, phases, or loads as % of a max)
 * rather than started exactly as typed. */
export function needsPlan(program: CoachProgram, day: ProgramDay): boolean {
  return (program.rule?.kind ?? "fixed") !== "fixed" || program.weeks.some((w) => w.lighter || w.type) || !!program.phases?.length
    || day.blocks.some((b) => b.type === "strength" && ((b.rule && b.rule.kind !== "fixed") || b.sets.some((s) => s.percent1RM != null)));
}

/** The workout a running program's day starts in week n, the way the phone builds it: that
 * week's blocks and numbers, the rule's plan (plugin rules' cells over it), and the phase. */
export function programWeekSession(
  program: CoachProgram,
  day0: ProgramDay,
  weekNumber: number,
  opts: Omit<ProgramDayOptions, "plan" | "weekNumber" | "phase"> & { e1rm?: (name: string) => number | null; cells?: Map<string, PlanCell | null>; round?: number } = {},
): WorkoutSession {
  // A later round of a plan that repeats: numbers typed for that very week win (dayForWeek).
  const day = dayForWeek(day0, weekNumber, ((opts.round ?? 1) - 1) * program.weeks.length + weekNumber);
  const base = needsPlan(program, day) ? planForWeek(program, weekNumber, { e1rm: opts.e1rm }) : null;
  const plan = base ? (id: string) => (opts.cells?.has(id) ? opts.cells.get(id)! : base(id)) : undefined;
  return programDaySession(day, { ...opts, plan, weekNumber, phase: phaseAt(program, weekNumber) });
}

/** The coach's words on the block just added (R21, R23, R24); nothing when there are none. */
function withCoachWords(session: WorkoutSession, w: { note?: string; tempo?: string; minutes?: number }): WorkoutSession {
  const coach = {
    ...(w.note?.trim() ? { note: w.note.trim() } : {}),
    ...(w.tempo?.trim() ? { tempo: w.tempo.trim() } : {}),
    ...(w.minutes ? { minutes: w.minutes } : {}),
  };
  if (!Object.keys(coach).length) return session;
  const last = session.blocks.at(-1);
  return last ? { ...session, blocks: session.blocks.map((b) => (b === last ? { ...b, data: { ...(b.data as object), coach } } : b)) } : session;
}
