import { formatWeight, formatEstimate, formatLoad } from "../../domain/units";
import type {
  AlgorithmPreferencesField,
  ExerciseHistoryEntry,
  ProgressionAlgorithm,
  ProgressionChange,
  ProgressionInput,
  ProgressionOutput,
  SuggestedSet,
} from "../../domain/progression";
import type { MuscleGroup } from "../../domain/exercise";
import { getLoadMode } from "../../domain/bodyweight";
import type { Reasoning, ReasoningConfidence } from "../../domain/reasoning";
import { BREAK_MS, ESTIMATE_SESSIONS, ESTIMATE_WINDOW_MS, MAX_REPS_FOR_ESTIMATE, repsLeft, setEstimateKg } from "../../domain/strengthEstimate";
import { nowMs } from "../../domain/time";
import { shortOfStrength } from "../../domain/workout";
import { MAX_FATIGUE_DISCOUNT, calibrateSensitivity, computeFatigueScore } from "../fatigue";
import { linearProgression } from "./linearProgression";
import { STARTING_LIFT_SESSION_ID, withBeforeLogIt } from "../../domain/startingLift";

// LogIt Adaptive: every working set is planned from a current strength estimate, not from
// last session's sets. The estimate is the best estimated 1RM (Epley) from the last few
// sessions, so one off day doesn't drag it down and light back-off sets don't count
// against it. Today's weight is the heaviest that fits the exercise's rep range at the
// chosen effort, and the reps per set allow for how much this lifter's reps usually drop
// from one set to the next. Beating the planned reps raises the estimate, so the weight
// follows on its own; there's no separate "add 2.5 kg" rule.
//
// Bodyweight-relative and assisted exercises can't be planned from a 1RM without knowing
// bodyweight, so they're handed to Linear Progression.

type AdaptivePreferences = {
  compoundRepMin: number;
  compoundRepMax: number;
  isolationRepMin: number;
  isolationRepMax: number;
  /** Reps left in the tank on each set. 0 = close to failure. */
  repsInReserve: number;
  workingSets: number;
  increment: number;
};

const DEFAULT_PREFERENCES: AdaptivePreferences = {
  compoundRepMin: 5,
  compoundRepMax: 8,
  isolationRepMin: 8,
  isolationRepMax: 12,
  repsInReserve: 0,
  workingSets: 3,
  increment: 2.5,
};

const PREFERENCES_SCHEMA: AlgorithmPreferencesField[] = [
  { key: "compoundRepMin", label: "Big lifts: fewest reps", description: "Bench, squat, rows and other lifts that work several muscles.", type: "number", default: 5, min: 1, max: 30, step: 1, unit: "reps" },
  { key: "compoundRepMax", label: "Big lifts: most reps", type: "number", default: 8, min: 1, max: 40, step: 1, unit: "reps" },
  { key: "isolationRepMin", label: "Single-muscle lifts: fewest reps", description: "Curls, raises, extensions and other lifts that work one muscle.", type: "number", default: 8, min: 1, max: 30, step: 1, unit: "reps" },
  { key: "isolationRepMax", label: "Single-muscle lifts: most reps", type: "number", default: 12, min: 1, max: 40, step: 1, unit: "reps" },
  {
    key: "repsInReserve",
    label: "How hard",
    description: "How many reps to leave in the tank on each set.",
    type: "select",
    default: 0,
    options: [
      { value: 0, label: "Close to failure" },
      { value: 1, label: "1 rep left" },
      { value: 2, label: "2 reps left" },
      { value: 3, label: "3 reps left" },
    ],
  },
  { key: "workingSets", label: "Working sets", description: "When your split day doesn't say.", type: "number", default: 3, min: 1, max: 10, step: 1, unit: "sets" },
  { key: "increment", label: "Smallest weight step", description: "Weights are rounded to this. An exercise's machine overrides it.", type: "number", default: 2.5, min: 0.25, max: 20, step: 0.25, unit: "kg" },
];

type AdaptiveState = {
  /** The estimate behind the last plan, for the record. */
  estimateKg?: number;
  /** State for Linear Progression, which plans bodyweight and assisted exercises. */
  linear?: unknown;
};

const DAY_MS = 86_400_000;

/** After this long without training it, the estimate is taken 5% lower. */
const LAYOFF_MS = BREAK_MS;
const LAYOFF_FACTOR = 0.95;
/** Day one from a typed-in best lift: about 10% under it, not every set to failure (decision D4). */
const FIRST_SESSION_FACTOR = 0.9;
/** The most a session's top weight goes up on the last while the estimate still rests on a typed-in lift. The algorithm has no other limit on a step (its steps follow the estimate), so this is 10% a session. */
const MAX_STEP_UP = 1.1;
/** Short of the plan this many sessions running: say so (decision D4). */
const STALL_SESSIONS = 3;
/** Push-ups, dips with no weight added…: reps go up to this before weight is added (decision D4). */
const BODYWEIGHT_REP_RANGE: [number, number] = [8, 20];
const DEFAULT_SET_DROP = 1;
const MIN_DROP_SAMPLES = 4;

function workingSetsOf(entry: ExerciseHistoryEntry) {
  return entry.sets
    .filter((s) => (s.setType === "normal" || !s.setType) && s.reps > 0 && s.weight > 0)
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function readPreferences(raw: unknown): AdaptivePreferences {
  const p = (raw ?? {}) as Partial<Record<keyof AdaptivePreferences, unknown>>;
  const d = DEFAULT_PREFERENCES;
  return {
    compoundRepMin: num(p.compoundRepMin, d.compoundRepMin),
    compoundRepMax: num(p.compoundRepMax, d.compoundRepMax),
    isolationRepMin: num(p.isolationRepMin, d.isolationRepMin),
    isolationRepMax: num(p.isolationRepMax, d.isolationRepMax),
    repsInReserve: Math.max(0, Math.min(5, num(p.repsInReserve, d.repsInReserve))),
    workingSets: Math.max(1, num(p.workingSets, d.workingSets)),
    increment: num(p.increment, d.increment) > 0 ? num(p.increment, d.increment) : d.increment,
  };
}

/** A lift that works three or more muscles counts as a big (compound) lift. */
export function isCompound(exercise: ProgressionInput["exercise"]): boolean {
  const muscles = new Set<MuscleGroup>([...(exercise.primaryMuscles ?? []), ...(exercise.secondaryMuscles ?? [])]);
  return muscles.size >= 3;
}

function roundTo(weight: number, step: number): number {
  return Math.max(0, Math.round(weight / step + 1e-9) * step);
}

/** "a", "a and b", "a, b and c". */
function listText(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function whenLabel(ms: number, now: number): string {
  const days = Math.floor((now - ms) / DAY_MS);
  const d = new Date(ms);
  if (days <= 0) return "today";
  if (days < 7) return `on ${d.toLocaleDateString("en-GB", { weekday: "long" })}`;
  return `on ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

export type StrengthEstimate = {
  kg: number;
  /** The set it came from. */
  from: { weight: number; reps: number; performedAtMs: number; left?: number; asPlanned?: boolean };
  sessionsConsidered: number;
  layoff: boolean;
};

/**
 * The current strength estimate: the best Epley 1RM from the most recent few sessions
 * within six weeks of the newest one, lowered 5% after three weeks off. Null when there are
 * no loaded working sets to read. `history` is newest first.
 */
export function strengthEstimate(history: ExerciseHistoryEntry[], now: number): StrengthEstimate | null {
  const newest = history[0];
  if (!newest) return null;
  const recent = history
    .filter((h) => h.performedAtMs >= newest.performedAtMs - ESTIMATE_WINDOW_MS)
    .slice(0, ESTIMATE_SESSIONS);
  let best: StrengthEstimate | null = null;
  for (const h of recent) {
    for (const s of workingSetsOf(h)) {
      // "2 left" after a set means two more were there, so they count (at most 3). Without
      // this, doing exactly the planned reps kept the estimate, and the plan, where it was.
      // A set ticked just as planned last time, with no answer, counts as 1 left: otherwise
      // someone who never answers repeats the same weight for good. Last time only, so a
      // missed session isn't planned from older ones' extra rep.
      const asPlanned = h === newest && s.rpe == null && !!s.target && s.reps === s.target.reps && s.weight >= s.target.weight;
      const left = s.rpe != null ? repsLeft(s.rpe) : asPlanned ? 1 : 0;
      const kg = setEstimateKg(s.weight, s.reps, left);
      if (!best || kg > best.kg) {
        best = { kg, from: { weight: s.weight, reps: s.reps, performedAtMs: h.performedAtMs, ...(left ? { left } : {}), ...(asPlanned ? { asPlanned } : {}) }, sessionsConsidered: recent.length, layoff: false };
      }
    }
  }
  if (!best) return null;
  if (now - newest.performedAtMs > LAYOFF_MS) best = { ...best, kg: best.kg * LAYOFF_FACTOR, layoff: true };
  return best;
}

/**
 * How many reps this lifter usually loses from one set to the next at the same weight,
 * from their history; 1 until there are enough same-weight pairs to tell. Rounded to the
 * nearest half rep, 0–3.
 */
export function setToSetDrop(history: ExerciseHistoryEntry[]): { drop: number; samples: number; learned: boolean } {
  const drops: number[] = [];
  for (const h of history) {
    const sets = workingSetsOf(h);
    for (let i = 1; i < sets.length; i++) {
      if (Math.abs(sets[i]!.weight - sets[i - 1]!.weight) < 0.01) drops.push(sets[i - 1]!.reps - sets[i]!.reps);
    }
  }
  if (drops.length < MIN_DROP_SAMPLES) return { drop: DEFAULT_SET_DROP, samples: drops.length, learned: false };
  const mean = drops.reduce((a, b) => a + b, 0) / drops.length;
  return { drop: Math.max(0, Math.min(3, Math.round(mean * 2) / 2)), samples: drops.length, learned: true };
}

/** Sessions read for how much strength each later set keeps, and how many must have had a set number. */
const SHARE_SESSIONS = 8;
const MIN_SHARE_SAMPLES = 3;

/**
 * How much of the first working set's strength (Epley, reps left counted) each later set keeps, from this
 * lifter's recent sessions: the middle value per set number once 3+ sessions had it, never more than the set
 * before. Strength, not reps: two reps fewer at 20 kg is a smaller drop than two fewer at 15 kg, so "reps drop
 * 2 a set" planned 17.5 × 8 for an incline curl set 3 that had never done more than 6 there (Martin,
 * 2026-12-10). Index 0 is 1; null for a set number not seen often enough.
 */
export function setShares(history: ExerciseHistoryEntry[], count: number): (number | null)[] {
  const seen: number[][] = Array.from({ length: count }, () => []);
  for (const h of history.slice(0, SHARE_SESSIONS)) {
    const sets = workingSetsOf(h);
    if (sets.length < 2) continue;
    const kg = (s: (typeof sets)[number]) => setEstimateKg(s.weight, s.reps, repsLeft(s.rpe));
    const first = kg(sets[0]!);
    for (let i = 1; i < Math.min(sets.length, count); i++) seen[i]!.push(kg(sets[i]!) / first);
  }
  const shares: (number | null)[] = [1];
  let before = 1;
  for (let i = 1; i < count; i++) {
    const v = [...seen[i]!].sort((a, b) => a - b);
    if (v.length < MIN_SHARE_SAMPLES) { shares.push(null); continue; }
    const mid = v.length % 2 ? v[(v.length - 1) / 2]! : (v[v.length / 2 - 1]! + v[v.length / 2]!) / 2;
    before = Math.min(before, mid);
    shares.push(before);
  }
  return shares;
}

/**
 * How many of the latest sessions in a row fell a rep or more short on the first working set, reps said to be
 * left counting as done (7 of 8 with 1 left made it). Only the
 * first: later sets' plans depend on how tiring the sets before them were, and a plan that got that wrong
 * read as four sessions short and suggested a deload to someone still beating their sets (Martin,
 * 2026-12-10). Stops at a session that made it, or one with nothing planned.
 */
export function sessionsShortOfPlan(history: ExerciseHistoryEntry[]): number {
  let n = 0;
  for (const h of history) {
    const first = workingSetsOf(h)[0];
    if (!first?.target || !(first.target.reps > 0) || (shortOfStrength(first) ?? 0) < 1 - 1e-9) break;
    n++;
  }
  return n;
}

/**
 * A lift with weight added to (or taken off) bodyweight, planned like any other from the whole load: dips at
 * BW+25 are 115 kg for someone who weighs 90. The sets come back as weight on top of bodyweight. Planned the
 * simple way before, set by set from last time: BW+22.5 × 8 planned BW+25 × 5 for someone who then did 9, and
 * 5, 6, 7, 7 down the sets (Martin, 2026-12-18).
 * shortcut: all of bodyweight counts and one bodyweight for every session, so it's wrong for push-ups (about
 * two thirds) and across a big cut or bulk; upgrade with a share per exercise and each session's own weight.
 */
function suggestOnBody(input: ProgressionInput, bodyKg: number): ProgressionOutput | null {
  const up = <T extends { weight: number }>(x: T): T => ({ ...x, weight: x.weight + bodyKg });
  const entry = (h: ExerciseHistoryEntry): ExerciseHistoryEntry => ({ ...h, sets: h.sets.map((s) => ({ ...up(s), ...(s.target ? { target: up(s.target) } : {}) })) });
  const whole = { ...input, history: input.history.map(entry), ...(input.beforeLogIt ? { beforeLogIt: entry(input.beforeLogIt) } : {}) };
  if (!strengthEstimate(withBeforeLogIt(whole.history, whole.beforeLogIt), nowMs())) return null;
  const out = suggest(whole, bodyKg) as ProgressionOutput;
  return { ...out, sets: out.sets.map((s) => ({ ...s, weight: Math.round((s.weight - bodyKg) * 1000) / 1000 })), bodyweightLoad: true, bodyKg };
}

function suggest(input: ProgressionInput, bodyKg = 0): ProgressionOutput | Promise<ProgressionOutput> {
  const unit = input.weightUnit ?? "kg";
  const fmtKg = (kg: number) => formatWeight(kg, unit);
  // A weight as the lifter reads it: on top of bodyweight ("BW+25") when the plan counts the whole load.
  const fmtLoad = (kg: number, opts?: { withUnit?: boolean }) => formatLoad(kg - bodyKg, unit, bodyKg > 0, opts);
  const fmtEstimate = (kg: number) => `${formatEstimate(kg, unit, { about: false })}${bodyKg > 0 ? " with your bodyweight" : ""}`;
  const prefs = readPreferences(input.userPreferences);
  const state = (input.state ?? {}) as AdaptiveState;
  const now = nowMs();
  const step = input.incrementOverride ?? prefs.increment;

  const compound = isCompound(input.exercise);
  const plannedReps = input.plannedTargets?.reps && input.plannedTargets.reps > 0 ? input.plannedTargets.reps : undefined;
  // A split day's reps win on that day, then the lifter's own range for this exercise,
  // then the big-lift / single-muscle default.
  const [lo, hi]: [number, number] = plannedReps
    ? [plannedReps, plannedReps]
    : input.repRange
      ? [input.repRange[0], Math.max(input.repRange[0], input.repRange[1])]
      : compound
      ? [prefs.compoundRepMin, Math.max(prefs.compoundRepMin, prefs.compoundRepMax)]
      : [prefs.isolationRepMin, Math.max(prefs.isolationRepMin, prefs.isolationRepMax)];
  const plannedSets = input.plannedTargets?.sets && input.plannedTargets.sets > 0 ? input.plannedTargets.sets : undefined;

  // Weights relative to bodyweight, and assistance: Linear Progression plans those.
  const bwLoad = getLoadMode(input.exercise.exerciseType, input.history.flatMap((h) => h.sets.map((s) => s.weight)), input.exercise.name) === "bodyweight";
  if (!bodyKg && (input.exercise.exerciseType === "assisted" || bwLoad)) {
    // With weight added or taken off and a bodyweight known, it's planned from the whole load like any lift.
    const weighs = bwLoad && input.history.some((h) => h.sets.some((s) => s.weight !== 0)) ? input.history.find((h) => h.bodyweightKg)?.bodyweightKg : undefined;
    const onBody = weighs ? suggestOnBody(input, roundTo(weighs, step)) : null;
    if (onBody) return onBody;
    // Bodyweight with nothing added yet: more reps first, weight only past 20 (push-ups after
    // 10/8/8 got "5 × +2.5 kg", bug hunt 4.17). A set range, or added weight already, is kept.
    const addsLoad = input.history.some((h) => h.sets.some((s) => s.weight > 0));
    const repsFirst = bwLoad && !addsLoad && !plannedReps && !input.repRange;
    const [bwLo, bwHi] = repsFirst ? BODYWEIGHT_REP_RANGE : [lo, hi];
    return Promise.resolve(
      linearProgression.suggest({
        ...input,
        // As the exercise's own range: Linear keeps the range in its saved state otherwise.
        ...(repsFirst ? { repRange: BODYWEIGHT_REP_RANGE } : {}),
        state: state.linear ?? null,
        userPreferences: { repRangeMin: bwLo, repRangeMax: bwHi, workingSets: plannedSets ?? prefs.workingSets, increment: prefs.increment, suggestionDetail: "block" },
      }),
    ).then((out) => ({
      ...out,
      nextState: { ...state, linear: out.nextState } satisfies AdaptiveState,
      reasoning: out.reasoning
        ? { ...out.reasoning, summary: ["Planned the simple way: weights relative to bodyweight can't be worked out from a 1-rep max.", ...(out.reasoning.summary ?? [])] }
        : out.reasoning,
    }));
  }

  const last = input.history[0];
  const measured = strengthEstimate(withBeforeLogIt(input.history, input.beforeLogIt), now);
  // Nothing logged yet, only the best lift typed in: plan about 10% under it (bug hunt 14.3).
  const fromStartingLift = last?.sessionId === STARTING_LIFT_SESSION_ID;
  // Still resting on the typed lift after sessions are logged (nothing logged has reached it): the same caution, and
  // below, a step of at most MAX_STEP_UP on last session's weight (Tom: 127.5 × 5 jumped to 160 × 3).
  const onTyped = !!measured && !!input.beforeLogIt && !fromStartingLift && measured.from.performedAtMs === input.beforeLogIt.performedAtMs;
  const estimate = measured && (fromStartingLift || onTyped) ? { ...measured, kg: measured.kg * FIRST_SESSION_FACTOR } : measured;
  const lastWorking = last ? workingSetsOf(last) : [];
  const setCount = plannedSets ?? Math.max(prefs.workingSets, Math.min(lastWorking.length, 6));

  if (!estimate) {
    const weight = input.plannedTargets?.weight ?? 0;
    return {
      sets: Array.from({ length: setCount }, () => ({ reps: [lo, hi] as [number, number], weight, setType: "normal" as const })),
      nextState: state,
      displayMode: "summary",
      change: {
        kind: "first",
        text: "First time",
        // A weight already planned (a beginner's empty bar): start there, not "pick a weight".
        detail: weight > 0
          ? `Start at ${fmtKg(weight)}; next time is planned from how the reps go.`
          : lo === hi ? `Pick a weight you can do ${lo} reps with.` : `Pick a weight you can do ${lo}–${hi} reps with.`,
      },
      reasoning: {
        inputs: { historySessions: input.history.length },
        computed: {},
        confidence: "low",
        verdict: "nothing logged to plan from yet",
        summary: ["Nothing logged for this exercise yet. After this session every set is planned from what you lift."],
      },
    };
  }

  // While the numbers are a guess (typed in, or from another lift), aim further from failure (Phase 6.2).
  const rir = input.estimate && input.estimate.confidence !== "sure" ? Math.max(prefs.repsInReserve, 3) : prefs.repsInReserve;
  const drop = setToSetDrop(input.history);
  // The first set aims high enough that, losing `drop` reps a set, the last set still
  // lands in the range.
  const firstReps = Math.min(hi, lo + Math.max(lo === hi ? 0 : 1, Math.round(drop.drop * (setCount - 1))));
  // Reps the estimate supports at a weight, at the chosen effort.
  const repsAt = (w: number) => (w > 0 ? Math.floor(30 * (estimate.kg / w - 1) + 1e-9) - rir : 0);
  let topWeight = roundTo(estimate.kg / (1 + (firstReps + rir) / 30), step);
  // Rounded up past what the estimate lifts for the range's fewest reps: a step lighter.
  if (topWeight > step && repsAt(topWeight) < lo) topWeight -= step;
  // Never lighter than the weight last used when it still fits: it's a dumbbell they have,
  // even off the step grid (4 kg when steps are 2.5).
  const lastUsed = lastWorking.length > 0 ? Math.max(...lastWorking.map((s) => s.weight)) : 0;
  if (lastUsed > topWeight && repsAt(lastUsed) >= lo) topWeight = lastUsed;
  if (onTyped && lastUsed > 0 && topWeight > lastUsed * MAX_STEP_UP) topWeight = Math.max(lastUsed, roundTo(lastUsed * MAX_STEP_UP, step));
  // The reps the estimate supports at the weight there is, so the plan moves before the weight
  // can (dumbbells in 2.5s). While the next step up is out of reach (10 → 12.5 kg is a 25% jump)
  // the reps go past the range until the estimate carries the next weight for the range's fewest.
  // The next weight on the step grid (4 kg → 5, not 6.5).
  const nextUp = (Math.floor(topWeight / step + 1e-9) + 1) * step;
  const repsForNext = Math.ceil(30 * ((nextUp * (1 + (lo + rir) / 30)) / topWeight - 1) - 1e-9) - rir;
  // At most 3 over the range: 20-rep plans on light dumbbells read as a mistake (agent round 23; Martin
  // 2026-12-01). Once they get there, the next weight up at the range's fewest (below).
  const overCap = hi + 3;
  const cap = repsAt(nextUp) >= lo ? hi : Math.max(hi, Math.min(repsForNext, overCap));
  let aimReps = Math.max(lo, Math.min(cap, repsAt(topWeight)));
  // A lift that reached the cap (or MAX_REPS_FOR_ESTIMATE, where the estimate stops growing) at
  // this weight goes up a step at the range's fewest reps, or it would stay here for good.
  const from = estimate.from;
  if (repsAt(nextUp) < lo && from.weight === topWeight && (from.reps >= overCap || from.reps + (from.left ?? 0) >= MAX_REPS_FOR_ESTIMATE)) {
    topWeight = nextUp;
    aimReps = lo;
  }

  // At the weight they did last time, one rep past their best set there: "beat these reps" moves a rep a session.
  // The estimate can say more (5 reps "with 3+ left" reads as 8), but after 5, 5, 3 a plan of 7, 7, 7 at the same
  // empty bar asked for two more on every set (round 27, J1). A weight that moves up isn't held back by this.
  const bestThere = Math.max(0, ...lastWorking.filter((s) => Math.abs(s.weight - topWeight) < 0.01).map((s) => s.reps));
  if (bestThere > 0) aimReps = Math.max(lo, Math.min(aimReps, bestThere + 1));

  // Today's session: trim for muscles already worked, but only once there's enough history
  // to know how much this lifter's reps actually drop when tired.
  const preceding = input.sessionContext?.precedingExercises ?? [];
  const fatigueScore = computeFatigueScore((input.exercise.primaryMuscles ?? []) as MuscleGroup[], preceding);
  const calibration = calibrateSensitivity(input.history, hi);
  const discount = calibration.calibrated ? fatigueScore * MAX_FATIGUE_DISCOUNT * calibration.sensitivity : 0;
  const fatigued = discount > 0 ? roundTo(topWeight * (1 - discount), step) : topWeight;
  // Behind on a lift goal and asked to push: the first set goes one weight step heavier.
  const pushGoal = input.goal?.pace === "behind" && input.goal.behindPace === "push";

  const sets: SuggestedSet[] = [];
  let dropped = false;
  const startWeight = fatigued;
  // Until this lifter's own drop is known the sets don't plan one at all (below): planned with the usual drop, a
  // set under the range came out lighter first, so 185 × 5 planned 155 × 4, 155 × 3, 150 × 3 (round 27, J4).
  const perSet = drop.learned ? drop.drop : 0;
  const shares = setShares(input.history, setCount);
  // Today's first-set strength, less what earlier exercises took.
  const todayKg = estimate.kg * (1 - discount);
  let sharesUsed = false;
  for (let i = 0; i < setCount; i++) {
    const share = i > 0 ? shares[i] : null;
    if (share != null) {
      // This set keeps `share` of the first set's strength: the reps that leaves at the first set's weight
      // (no more than the first set's), else the heaviest lighter weight that still makes the range.
      sharesUsed = true;
      // At a weight this set number has done lately, at most one rep past its best there: the estimate is the
      // best set of recent sessions, so a share of it planned 15 × 12 for a set 3 that had made 9 there.
      const recentAt = (w: number) => Math.max(0, ...input.history.slice(0, SHARE_SESSIONS).map((h) => {
        const s = workingSetsOf(h)[i];
        return s && Math.abs(s.weight - w) < 0.01 ? s.reps : 0;
      }));
      const repsAtShare = (w: number) => {
        const can = Math.floor(30 * ((todayKg * share) / w - 1) + 1e-9) - rir;
        const best = recentAt(w);
        return best > 0 ? Math.min(can, best + 1) : can;
      };
      const firstReps = sets[0]!.reps as number;
      const here = Math.min(firstReps, repsAtShare(startWeight));
      if (here >= lo) {
        sets.push({ reps: here, weight: startWeight, setType: "normal", share });
        continue;
      }
      // The next weight below on the step grid: a start off the grid (a weight used last time) stepped by 7
      // planned 25 kg on a 7 kg stack (J5).
      let w = (Math.ceil(startWeight / step - 1e-9) - 1) * step;
      while (w - step > 0 && repsAtShare(w) < lo) w -= step;
      // Never lighter than this set last time when it made the range's fewest reps there (see below).
      const done = lastWorking[i];
      const shown = done && done.reps >= lo && !discount ? Math.min(done.weight, startWeight) : 0;
      const weight = Math.max(w, shown);
      dropped = true;
      sets.push({ reps: Math.max(lo, Math.min(hi, repsAtShare(weight))), weight, setType: "normal", share });
      continue;
    }
    // Rounded down: 10 reps less a 2.5 drop is 7.5, and planning 8 asked more than the usual drop allows.
    const reps = Math.floor(aimReps - perSet * i + 1e-9);
    if (reps >= lo) {
      sets.push({ reps, weight: i === 0 && pushGoal ? startWeight + step : startWeight, setType: "normal" });
    } else {
      // A set that would fall under the range keeps the bottom rep count and gets lighter: one
      // weight step for each rep short, but never lighter than the estimate says carries it (a
      // step is 17% on a 15 kg dumbbell, 2.5% on a 100 kg bar).
      const fits = Math.floor(estimate.kg / (1 + (lo + rir + (aimReps - reps)) / 30) / step + 1e-9) * step;
      // Down the step grid from the next weight below: 8 kg (typed, off a 2.5 grid) stepped by 2.5 planned a
      // 5.5 kg dumbbell (round 30, Dev).
      const below = Math.max(0, (Math.ceil(startWeight / step - 1e-9) - 1) * step);
      const lighter = Math.max(0, Math.min(below, Math.max(below - step * (lo - reps - 1), fits)));
      // Never lighter than this set last time when it made the range's fewest reps there: they've
      // shown it (3 × 8 × 20 isn't followed by 8 × 20, 8 × 17.5, 8 × 17.5).
      const done = lastWorking[i];
      const shown = done && done.reps >= lo && !discount ? Math.min(done.weight, startWeight) : 0;
      const weight = Math.max(lighter, shown);
      // More than a fifth lighter (a 5 kg dumbbell's step is half of it): keep the weight, fewer reps
      // (round 30: lateral raises 5 kg then 2.5 kg, call L).
      if (weight < startWeight * 0.8 - 1e-9) {
        sets.push({ reps: Math.max(1, reps), weight: startWeight, setType: "normal" });
        continue;
      }
      if (weight < startWeight) dropped = true;
      sets.push({ reps: lo, weight, setType: "normal" });
    }
  }

  // Until this lifter's own drop is known, every set at the same weight aims for the first
  // set's reps; a short set re-plans the rest live, which is how the drop gets learned. A planned 10/9/8 read as "it expects me to get
  // worse" (agent round 23; Martin 2026-12-01). The weight stays what the usual drop allows.
  // The first set keeps all of its own strength: the workout re-plans from it too.
  if (sharesUsed) sets[0] = { ...sets[0]!, share: 1 };
  if (!drop.learned && !sharesUsed && sets.length > 1 && sets.every((x) => Math.abs(x.weight - sets[0]!.weight) < 0.01)) {
    for (let i = 1; i < sets.length; i++) sets[i] = { ...sets[i]!, reps: sets[0]!.reps };
  }

  // A set that fell short of its plan last time is planned at most one rep past what it did there, so a plan
  // just missed isn't asked again: after 20 × 9, 17.5 × 9, 17.5 × 5, 15 × 5, sets 3 and 4 came back at
  // 17.5 × 8 because the estimate said they'd go (Martin, 2026-12-08). A set is never heavier than the one before.
  const cappedSets: number[] = [];
  for (let i = 0; i < sets.length; i++) {
    const done = lastWorking[i];
    const s = sets[i]!;
    if (i > 0 && s.weight > sets[i - 1]!.weight) sets[i] = { ...s, weight: sets[i - 1]!.weight };
    // Reps said to be left count as managed, so 7 of 8 "with 1 left" isn't capped.
    const managed = done ? done.reps + Math.max(0, repsLeft(done.rpe) - repsLeft(done.targetRpe)) : 0;
    if (!done?.target || managed >= done.target.reps) continue;
    const shown = done.weight * (1 + (managed + 1) / 30);
    const canDo = (w: number) => Math.floor(30 * (shown / w - 1) + 1e-9);
    const reps = sets[i]!.reps as number; // always a number here: ranges are only for a first time
    let w = sets[i]!.weight;
    if (canDo(w) >= reps) continue;
    // Down the step grid: from 8 kg (off a 2.5 grid) "minus a step" planned a 5.5 kg dumbbell (round 30, Dev).
    const below = (x: number) => (Math.ceil(x / step - 1e-9) - 1) * step;
    // Never more than a fifth lighter: a small dumbbell keeps its weight with fewer reps instead.
    const floor = sets[i]!.weight * 0.8 - 1e-9;
    while (canDo(w) < lo && below(w) > 0 && below(w) >= floor) w = below(w);
    sets[i] = { ...sets[i]!, weight: w, reps: Math.max(1, Math.min(reps, canDo(w))) };
    cappedSets.push(i + 1);
  }
  // At the same weight a later set never asks more reps than the one before it: a set capped after falling short
  // planned 45 × 7, 5, 7 (round 30, Dev's deadlift).
  for (let i = 1; i < sets.length; i++) {
    const prev = sets[i - 1]!, cur = sets[i]!;
    if (cappedSets.length && Math.abs(cur.weight - prev.weight) < 0.01 && typeof cur.reps === "number" && typeof prev.reps === "number" && cur.reps > prev.reps) sets[i] = { ...cur, reps: prev.reps };
  }

  // How today compares with last time's heaviest working set.
  const lastTop = lastWorking.length > 0 ? Math.max(...lastWorking.map((s) => s.weight)) : null;
  const diff = lastTop === null ? 0 : startWeight - lastTop;
  // A few workouts in, "strength estimate" means nothing yet: say where it came from (bug hunt 21.15).
  const early = input.history.length < 3;
  const change: ProgressionChange =
    lastTop === null || Math.abs(diff) < 0.01
      ? { kind: "reps", text: "Same weight", detail: early ? "Planned from your last workout." : `From your strength estimate of ${fmtEstimate(estimate.kg)}.` }
      : diff > 0
        ? { kind: "increase", text: `+${fmtKg(diff)}`, detail: early ? "Your last workout went well, so it goes up." : `Your strength estimate is up to ${fmtEstimate(estimate.kg)}.` }
        : {
            kind: "deload",
            text: `−${fmtKg(-diff)}`,
            detail: discount > 0
              ? "Lighter because the same muscles are already worked today."
              : `Your strength estimate is ${fmtEstimate(estimate.kg)}; recent sessions were lighter.`,
          };

  const rangeText = lo === hi ? `${lo} reps` : `${lo}–${hi} reps`;
  const effortText = rir === 0 ? "close to failure" : `with ${rir} ${rir === 1 ? "rep" : "reps"} left in the tank`;
  const shortSet = (s: (typeof lastWorking)[number]) => !!s.target && s.reps < s.target.reps;
  const lightSets = lastWorking.filter((s) => s.weight < topWeight * 0.9 && !shortSet(s) && !sets.some((x) => Math.abs(x.weight - s.weight) < 0.01));
  const summary = [
    `Your strength estimate is ${fmtEstimate(estimate.kg)}, from ${fmtLoad(estimate.from.weight, { withUnit: false })} × ${estimate.from.reps}${estimate.from.asPlanned ? " as planned (counted as 1 more in the tank)" : estimate.from.left ? ` with ${estimate.from.left} left` : ""} ${estimate.from.performedAtMs === input.beforeLogIt?.performedAtMs ? "(the best lift you entered; your own sets take over as you log them)" : whenLabel(estimate.from.performedAtMs, now)}.`,
    ...(estimate.layoff ? ["It's been over three weeks since you trained this, so the estimate is taken 5% lower."] : []),
    ...(onTyped ? ["Your estimate still rests on the best lift you entered, so it's planned about 10% lighter, and up at most 10% on last time. It goes up as your own sets reach it."] : []),
    ...(fromStartingLift ? ["It's your first session from the best lift you entered, so it's planned about 10% lighter. From the next one, your own sets plan it."] : []),
    `For ${rangeText} ${effortText}, that's about ${fmtLoad(topWeight)}.`,
    sharesUsed
      ? `Your later sets usually keep about ${listText(sets.slice(1).filter((s) => s.share != null).map((s) => `${Math.round(s.share! * 100)}%`))} of your first set's strength, so the sets aim for ${sets.map((s) => `${fmtLoad(s.weight, { withUnit: false })} × ${s.reps}`).join(", ")}.`
      : drop.learned
      ? `Your reps usually drop by about ${drop.drop} a set, so the sets aim for ${sets.map((s) => s.reps).join(", ")}.`
      : `Every set aims for ${sets.map((s) => s.reps).join(", ")} until LogIt has seen how much your reps drop from set to set; beat it and the next set goes up.`,
    ...(dropped ? [`A set that would fall under ${lo} reps comes down a little in weight instead.`] : []),
    ...(cappedSets.length
      ? [`${cappedSets.length === 1 ? "Set" : "Sets"} ${cappedSets.length === 1 ? cappedSets[0] : `${cappedSets.slice(0, -1).join(", ")} and ${cappedSets.at(-1)}`} fell short last time, so ${cappedSets.length === 1 ? "it's" : "they're"} planned at about one rep more than ${cappedSets.length === 1 ? "it" : "they"} managed.`]
      : []),
    ...(discount > 0
      ? [`${Math.round(discount * 100)}% lighter today because earlier exercises already worked the same muscles, going by how your reps drop when you do this later in a workout.`]
      : []),
    ...(lightSets.length > 0
      ? [`Last time's ${[...new Set(lightSets.map((s) => fmtLoad(s.weight)))].join(" and ")} ${lightSets.length === 1 ? "set was" : "sets were"} well under what you can do for ${rangeText}, so ${lightSets.length === 1 ? "it doesn't" : "they don't"} set today's weights.`]
      : []),
    ...(pushGoal ? [`You're behind on your goal and asked to push, so the first set is ${fmtKg(step)} heavier.`] : []),
    `Beat these reps and the estimate goes up; the weight follows next time.`,
  ];

  const confidence: ReasoningConfidence =
    estimate.sessionsConsidered >= 3 && drop.learned ? "high" : estimate.sessionsConsidered >= 2 ? "medium" : "low";

  const reasoning: Reasoning = {
    inputs: {
      historySessions: input.history.length,
      estimateFrom: `${fmtLoad(estimate.from.weight, { withUnit: false })} × ${estimate.from.reps}`,
      sessionsInEstimate: estimate.sessionsConsidered,
      repRange: `${lo}-${hi}`,
      bigLift: compound,
      repsInReserve: rir,
      setDropLearned: drop.learned,
      precedingExercisesThisSession: preceding.length,
      fatigueCalibrated: calibration.calibrated,
    },
    computed: {
      strengthEstimateKg: Math.round(estimate.kg * 10) / 10,
      firstSetReps: aimReps,
      setToSetDrop: drop.drop,
      weightBeforeFatigue: topWeight,
      fatigueDiscountPct: Math.round(discount * 100),
      suggestedWeight: startWeight,
    },
    confidence,
    verdict: "from your strength estimate",
    summary,
  };

  // Short of the plan three sessions running: the estimate has stopped moving. Said, not forced:
  // never "missed", never red (bug hunt 10.2).
  const short = sessionsShortOfPlan(input.history);
  const notes = short >= STALL_SESSIONS
    ? `Short of the plan ${short} sessions running. A lighter session, about 10% off, often gets it moving again.`
    : undefined;

  return {
    sets,
    nextState: { ...state, estimateKg: Math.round(estimate.kg * 10) / 10 } satisfies AdaptiveState,
    displayMode: "block",
    ...(notes ? { notes } : {}),
    change,
    reasoning,
    // Beating the aim raises the estimate: one more than planned is what moves it.
    progressGoal: { reps: aimReps + 1, plan: true },
  };
}

export const adaptiveProgression: ProgressionAlgorithm = {
  id: "logit-adaptive",
  name: "LogIt Adaptive",
  description:
    "Plans every set from your current strength, so the weight fits your rep range whatever you did last time. Big lifts aim for 5–8 reps and single-muscle lifts 8–12, close to failure. Allows for your reps dropping set to set and, once it knows you, for muscles already worked that session.",
  author: "LogIt",
  defaultState: {},
  defaultPreferences: DEFAULT_PREFERENCES,
  preferencesSchema: PREFERENCES_SCHEMA,
  suggest,
};
