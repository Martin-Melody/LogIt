import type { SetEntry, SetType, PlannedSet } from "./workout";
import type { PlannedTargets } from "./WorkoutSplit";
import type { MuscleGroup, Machine, ExerciseType } from "./exercise";
import type { Reasoning, ReasoningConfidence } from "./reasoning";
import { rollingEstimate } from "./strengthEstimate";

export type AlgorithmPreferencesField = {
  key: string;
  label: string;
  description?: string;
  type: "number" | "boolean" | "select" | "range";
  default: unknown;
  // number / range
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  // select
  options?: { value: string | number; label: string }[];
};

export type ExerciseHistoryEntry = {
  sessionId: string;
  performedAtMs: number;
  planned?: PlannedTargets;
  sets: SetEntry[];
  // 0-based position of this exercise in its session; undefined if unknown
  sessionPosition?: number;
  /** The lifter's bodyweight (kg) around that session, when known — for the
   * volume of bodyweight and assisted exercises. */
  bodyweightKg?: number;
  /** A plugin block that logged these sets ("Weight finder"), shown as a tag in history. */
  from?: string;
  /** Done in a week planned easier (a deload). Only there when asked for every set (includeExcluded). */
  easierWeek?: true;
};

export type PrecedingExercise = {
  name: string;
  id?: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  completedSets: number;
  // 0-1: intensity-weighted effort load. 1.0 ≈ a full 3-set working block at max effort.
  // Warmups count ~0.25×, failure/AMRAP sets count ~1.5×. Falls back to set-count ratio if absent.
  effortFactor?: number;
};

export type ProgressionInput = {
  exercise: { id?: string; name: string; primaryMuscles?: MuscleGroup[]; secondaryMuscles?: MuscleGroup[]; exerciseType?: ExerciseType };
  history: ExerciseHistoryEntry[]; // most recent first
  state: unknown; // algorithm-owned, opaque to the app
  userPreferences: unknown; // user-configured per-algorithm prefs, schema defined by the algorithm
  plannedTargets?: PlannedTargets;
  incrementOverride?: number;
  /** The lifter's unit, for the words an algorithm writes ("+5 lbs"). Weights stay in kg. */
  weightUnit?: "kg" | "lbs";
  sessionContext?: {
    precedingExercises: PrecedingExercise[];
    timeBudgetMs?: number;
    avgExerciseDurationMs?: Record<string, number>;
  };
  // Bespoke to the rep-range-experimentation feature (adaptive-progression-engine.md
  // §10/§10.3.1) — a warm-start value for the next untried rung on this exercise's
  // ladder, informed by what's already worked for other exercises sharing this
  // one's primary muscle. Computed by getSuggestion.ts, which has the
  // cross-exercise repo access this otherwise-per-exercise input wouldn't.
  // Undefined until this feature generalizes beyond linear-progression.
  suggestedTrialRepRange?: [number, number];
  // Companion to the above (§10.3.1) — rep ranges a sibling exercise's own ladder
  // has already run to conclusion *without* switching (i.e. ruled out). The next
  // rung offered on THIS exercise's ladder should climb past one of these rather
  // than re-litigating a range cross-exercise data already says isn't worth it —
  // this exercise's own eventual result still wins if it's ever tested anyway
  // (per-exercise ground truth), this only affects which range gets tried next.
  siblingRuledOutRepRanges?: [number, number][];
  // Contract accommodation for autoregulation plugins (adaptive-progression-engine.md
  // §7) — an optional live, today-only signal alongside `history`, sourced from
  // wherever the caller gets it (no capture UI exists yet; this is the plugin-side
  // half of the accommodation). No built-in algorithm reads this. `rpe` mirrors the
  // existing 6-10 `SetEntry.rpe` scale; `readiness` is deliberately unscaled/opaque —
  // a plugin defines its own meaning (e.g. 1-10 self-rated, a wearable-derived score)
  // rather than the core contract picking one.
  liveInput?: { rpe?: number; readiness?: number };
  // When `state` was last saved (ExerciseProgressionState.updatedAtMs), if it came
  // from storage. Lets an algorithm tell whether the newest history entry is
  // already folded into a state saved before it started recording that itself.
  stateSavedAtMs?: number;
  /** The lifter's own rep range for this exercise (Exercise › How it progresses). Wins over
   * an algorithm's defaults; a split day's planned reps still win on that day. */
  repRange?: [number, number];
  /** A lift goal set on this exercise, how it's going, and what the lifter wants done
   * when it falls behind. */
  goal?: ProgressionGoalInput;
  /** The lifter's current strength for this exercise: the best estimated 1RM from the last
   * few sessions (see LogIt Adaptive), with the set it came from. */
  strengthEstimate?: { kg: number; fromWeightKg: number; fromReps: number; performedAtMs: number };
  /** A best lift typed in at setup that the strength estimate still holds, once the exercise has logged
   * sessions (it is not in `history`: it counts for the estimate only, see withBeforeLogIt). */
  beforeLogIt?: ExerciseHistoryEntry;
  /** Where this exercise's numbers come from and how sure they are (Phase 6.2): "logged" (their own
   * sets), "typed" (a best lift they entered), "related" (worked out from another lift: a guess),
   * or "none". Plugins read it to stay further from failure while it's a guess. */
  estimate?: { kg: number | null; source: "logged" | "typed" | "related" | "none"; confidence: "sure" | "rough" | "guess"; basis?: string };
  /** The program week this is for (Phase 6.4): its number, how many weeks there are when known
   * (`of`), its type ("deload", "test", "own"…), name and whether the progression moves on that
   * week. A progression that handles week types says readsWeekTypes; for others LogIt applies
   * the week's change. */
  week?: import("./weekTypes").SessionWeek;
  /** This week's hard sets for the exercise's main muscle against that muscle's target
   * (Progress › Sets this week). */
  muscleWeek?: { muscle: MuscleGroup; done: number; lo: number; hi: number };
  /** Eating over the last week, when food is logged: average calories on logged days and
   * the maintenance estimate they're compared with. */
  food?: { avgKcal: number; maintenanceKcal: number; daysLogged: number };
};

export type ProgressionGoalInput = {
  weightKg: number;
  reps: number;
  deadlineIso?: string | null;
  /** "behind": the trend won't reach it by the deadline. "unknown": no deadline or not
   * enough sessions to tell. */
  pace: "achieved" | "on_pace" | "behind" | "unknown";
  /** Estimated weight for the goal's reps today, and the change a week it needs/shows. */
  currentKg: number | null;
  neededPerWeekKg: number | null;
  ratePerWeekKg: number | null;
  /** The lifter's choice for when it falls behind. */
  behindPace: "show" | "push";
};

export type SuggestedSet = {
  reps: number | [min: number, max: number];
  weight: number;
  setType?: SetType;
  note?: string;
  /** How much of the first set's strength this set is planned to keep (Adaptive, once learned). The
   * workout re-plans the next sets from the one just done with it. */
  share?: number;
};

/**
 * A dismissible, trackable ask — distinct from `notes` (a static free-text line
 * with no identity). `id` must be stable per algorithm+kind (e.g.
 * "linear-progression:order-variety") so the generic dismissal layer
 * (getSuggestion.ts) can recognise a previously-dismissed nudge and suppress it,
 * without the algorithm needing to manage that state itself.
 */
export type ProgressionNudge = {
  id: string;
  message: string;
  /** If present, this nudge proposes a concrete action beyond passive awareness —
   * the UI shows an accept button with this label, alongside the existing dismiss.
   * What "accept" does is bespoke to whichever usecase recognises `id`. */
  actionLabel?: string;
  /** Data the accept-action needs to actually apply this nudge (e.g. the specific
   * rep range being proposed) — opaque here, interpreted by whatever accepts it. */
  actionData?: unknown;
  /** True if accepting this nudge starts something that should only run for one
   * exercise at a time across the whole account (see ExerciseProgressionState.
   * activeExperiment) — checked generically in getSuggestion.ts without it needing
   * to know what the experiment actually is. */
  exclusive?: boolean;
};

export type ProgressionOutput = {
  sets: SuggestedSet[];
  nextState: unknown;
  label?: string;
  notes?: string;
  // "summary": render sets collapsed as e.g. "3×5-8 @ 20kg". "block": show each set as its own row.
  // Algorithms that return uniform sets should omit this or use "summary"; varied prescriptions use "block".
  displayMode?: "summary" | "block";
  // Optional structured "show your work" — see domain/reasoning.ts. Not required so
  // existing/third-party algorithms keep working unchanged; the built-in ones populate it.
  reasoning?: Reasoning;
  // Optional dismissible ask for help generating learning signal (e.g. "vary where
  // this lands in your session"). The algorithm decides *whether* to ask; whether
  // it's actually shown (i.e. hasn't already been dismissed) is handled generically,
  // not by the algorithm — see getSuggestion.ts and dismissProgressionNudge.ts.
  nudge?: ProgressionNudge;
  // Optional: what it takes to move up. "Get `reps` on every working set and the
  // next session prescribes `weight`." The session screen draws this as a meter.
  // No `weight` when each set moves up on its own (sets done at different weights).
  // `plan`: beating the reps raises the whole plan (an estimate goes up; reps or weight follow), not one set's
  // weight (LogIt Adaptive). Said as "Get 6 and your plan goes up" (Martin, 2026-12-01, call 2).
  progressGoal?: { reps: number; weight?: number; plan?: boolean };
  // True when weights are relative to bodyweight: 0 = bodyweight, −25 = 25 kg of
  // assistance, +10 = 10 kg added. Shown as BW, BW−25, BW+10.
  bodyweightLoad?: boolean;
  /** The bodyweight (kg) a plan on top of bodyweight counted in, so the workout can re-plan its sets from the whole load. */
  bodyKg?: number;
  // Optional: how today's prescription differs from last time, in one short tag
  // (`text`, e.g. "+1 rep") plus a sentence on why (`detail`).
  change?: ProgressionChange;
};

/** The sets a suggestion prescribes, in the shape a session block stores them. */
export function suggestionToPlan(output: ProgressionOutput, machineId?: string | null): PlannedSet[] {
  return output.sets.map((s) => ({
    reps: Array.isArray(s.reps) ? s.reps[0] : s.reps,
    ...(Array.isArray(s.reps) && s.reps[1] !== s.reps[0] ? { repsMax: s.reps[1] } : {}),
    weight: s.weight,
    setType: s.setType,
    note: s.note,
    machineId,
    ...(s.share != null ? { share: s.share } : {}),
  }));
}

export type ProgressionChange = {
  kind: "first" | "increase" | "reps" | "repeat" | "deload";
  text: string;
  detail?: string;
};

export type ProgressionAlgorithmMeta = {
  id: string;
  name: string;
  description: string;
  author?: string;
};

export type ProgressionAlgorithm = ProgressionAlgorithmMeta & {
  defaultState: unknown;
  defaultPreferences?: unknown; // used as initial values when no stored prefs exist
  preferencesSchema?: AlgorithmPreferencesField[]; // if present, app renders a settings screen for this algorithm
  /** It handles input.week itself (a deload, a test week). Without it LogIt applies the week's change. */
  readsWeekTypes?: boolean;
  /** It plans how many sets each workout (its output's sets): a coach's builder hides Sets. */
  decidesSets?: boolean;
  // Built-in algorithms are synchronous; community algorithms run in the
  // interpreter sandbox and resolve asynchronously. Callers must await.
  suggest(input: ProgressionInput): ProgressionOutput | Promise<ProgressionOutput>;
};

export type ExerciseProgressionState = {
  key: string; // exerciseId if available, else exerciseName lowercased
  exerciseId?: string;
  exerciseName: string;
  algorithmId: string;
  state: unknown;
  updatedAtMs: number;
  // Nudge ids (ProgressionNudge.id) the user has dismissed for this exercise —
  // app-owned, not part of the algorithm's own opaque `state`, so a plugin
  // algorithm gets dismissal handling for free instead of implementing its own.
  dismissedNudges?: string[];
  // Set by an algorithm running a deliberate experiment on this exercise (e.g. a
  // rep-range trial, adaptive-progression-engine.md §10) so the generic layer can
  // enforce "only one experiment across all exercises at a time" (via an `exclusive`
  // nudge) without needing to understand what kind of experiment it is.
  activeExperiment?: { id: string; startedAtMs: number };
};

export type UserProgressionConfig = {
  algorithmId: string;
};

/** Pseudo algorithm id: no suggestions for this exercise. */
export const PROGRESSION_OFF = "off";

/**
 * How one exercise progresses, set by the lifter (Exercise › How it progresses). Every
 * field is optional: missing means "same as every other exercise". Synced, newest wins.
 */
export type ExerciseProgressionSettings = {
  key: string; // exerciseKey()
  exerciseId?: string;
  exerciseName: string;
  /** Algorithm for this exercise, PROGRESSION_OFF for none; missing = the general one. */
  algorithmId?: string;
  repRange?: [number, number];
  /** When a lift goal on this exercise falls behind: just say so, or push a little. */
  behindPace?: "show" | "push";
  /** Rows keyed "muscle:<group>" hold that muscle's weekly hard-set target instead. */
  setTarget?: { lo: number; hi: number };
  /** A best lift typed in at onboarding: plans the exercise until it's first logged
   * (domain/startingLift.ts). Synced with the rest of the row. */
  startingLift?: { weightKg: number; reps: number; enteredAtMs: number };
  /** Ask how hard a set was on this exercise regardless of Settings › Workout (domain/effortQuestion.ts). */
  askEffort?: import("./effortQuestion").ExerciseAskEffort;
  createdAtMs: number;
  updatedAtMs: number;
  deletedAtMs?: number;
};

/** True when the settings change nothing (so the row can be dropped). */
export function isDefaultExerciseSettings(s: Pick<ExerciseProgressionSettings, "algorithmId" | "repRange" | "behindPace" | "setTarget" | "startingLift" | "askEffort">): boolean {
  return !s.algorithmId && !s.repRange && (!s.behindPace || s.behindPace === "show") && !s.setTarget && !s.startingLift && !s.askEffort;
}

/** Key prefix for the rows holding a muscle's weekly set target. */
export const MUSCLE_SETTINGS_PREFIX = "muscle:";

export function exerciseKey(exercise: { id?: string; name: string }): string {
  return exercise.id ?? exercise.name.toLowerCase().trim();
}

// historyNewestFirst must be sorted newest-first (matches getSuggestion.ts's ordering,
// which differs from getExerciseHistory.ts's oldest-first — don't mix the two).

/**
 * The machine most relevant to this exercise right now: the one used in the most
 * recent logged set, else the exercise's default machine.
 */
export function resolveExerciseMachine(
  exercise: { machines?: Machine[]; defaultMachineId?: string },
  historyNewestFirst: ExerciseHistoryEntry[],
): Machine | undefined {
  const machines = exercise.machines ?? [];
  if (machines.length === 0) return undefined;

  for (const entry of historyNewestFirst) {
    for (const set of entry.sets) {
      if (!set.machineId) continue;
      const m = machines.find((mm) => mm.id === set.machineId);
      if (m) return m;
    }
  }

  return machines.find((m) => m.id === exercise.defaultMachineId);
}

export function resolveExerciseIncrement(
  exercise: { machines?: Machine[]; defaultMachineId?: string },
  historyNewestFirst: ExerciseHistoryEntry[],
): number | undefined {
  return resolveExerciseMachine(exercise, historyNewestFirst)?.incrementKg;
}

// ── Trend classification ─────────────────────────────────────────────────────

export type ProgressStatus =
  | "new"
  | "progressing"
  | "plateaued"
  | "regressing"
  | "detraining";

/** Attention-first ordering: regressing needs eyes on it soonest, "new" (no data yet)
 * least. Shared by anything that ranks/sorts several statuses together (the /progress
 * list, muscle-group insights) so "which one is worse" means the same thing everywhere
 * rather than each screen inventing its own ranking. */
export const PROGRESS_STATUS_ATTENTION_ORDER: ProgressStatus[] = [
  "regressing",
  "plateaued",
  "detraining",
  "progressing",
  "new",
];

const DETRAINING_MS = 21 * 24 * 60 * 60 * 1000;
const TREND_WINDOW = 8;

const PROGRESSING_SLOPE_THRESHOLD = 0.4;
const REGRESSING_SLOPE_THRESHOLD = -1;
const MIN_SESSIONS = 3;
// Minimum sessions in each group (position 0 / position > 0) before the fatigue
// adjustment below kicks in — mirrors MIN_CALIBRATION_SAMPLES in linearProgression.ts,
// a deliberate parallel rather than shared code (that one calibrates from rep
// performance for a weight suggestion; this one calibrates directly from the metric
// series being trended, which is what a trend classifier actually has on hand).
const MIN_FATIGUE_CALIBRATION_SAMPLES = 3;

// Confidence for the slope-based verdicts (progressing/plateaued/regressing) scales
// with how many points the least-squares fit actually had to work with — a 3-point
// slope and an 8-point slope shouldn't be presented with equal certainty. "new" and
// "detraining" are simple facts (session count, days since last trained), not
// statistical inference from noisy data, so they're always "high".
function trendConfidence(pointsConsidered: number): ReasoningConfidence {
  if (pointsConsidered >= 6) return "high";
  if (pointsConsidered >= 4) return "medium";
  return "low";
}

type FatigueDiscount = {
  discountPct: number; // 0-1, how much lower a position>0 reading runs vs. position 0
  calibrated: boolean;
  freshSamples: number;
  fatiguedSamples: number;
};

// Compares readings taken when this exercise was done first that session (position 0)
// against readings taken later (position > 0), directly on the metric series being
// trended — no rep/weight breakdown needed, since e1RM/max-weight already bakes any
// fatigue-driven performance drop in. Returns discountPct: 0 (uncalibrated) until
// both groups have enough samples, so a thin history doesn't get a confident-looking
// adjustment applied to it.
function calibrateFatigueDiscount(
  window: number[],
  windowPositions: (number | undefined)[],
): FatigueDiscount {
  const fresh: number[] = [];
  const fatigued: number[] = [];
  window.forEach((v, i) => {
    const pos = windowPositions[i];
    if (pos === undefined) return; // unknown position — excluded from calibration either way
    if (pos === 0) fresh.push(v);
    else fatigued.push(v);
  });

  if (fresh.length < MIN_FATIGUE_CALIBRATION_SAMPLES || fatigued.length < MIN_FATIGUE_CALIBRATION_SAMPLES) {
    return { discountPct: 0, calibrated: false, freshSamples: fresh.length, fatiguedSamples: fatigued.length };
  }

  const freshMean = fresh.reduce((a, b) => a + b, 0) / fresh.length;
  const fatiguedMean = fatigued.reduce((a, b) => a + b, 0) / fatigued.length;
  if (freshMean <= 0) {
    return { discountPct: 0, calibrated: true, freshSamples: fresh.length, fatiguedSamples: fatigued.length };
  }

  const discountPct = Math.max(0, (freshMean - fatiguedMean) / freshMean);
  return { discountPct, calibrated: true, freshSamples: fresh.length, fatiguedSamples: fatigued.length };
}

/**
 * Classify how an exercise is trending from its primary metric series
 * (e1RM or max weight), oldest→newest. Deliberately simple and explainable —
 * least-squares slope over a recent window, plus a "sessions since PR" count.
 *
 * When `sessionPositions` is supplied (index-aligned with `values`) and there's
 * enough history in both groups, readings taken later in a session are credited
 * back toward what they'd likely have been done fresh before the slope is fit —
 * so a lift that's reliably done last doesn't read as regressing just because
 * that's when it's always logged. See docs/architecture/adaptive-progression-engine.md §4.
 *
 * When `comparableToCurrent` is supplied (index-aligned with `values`), a point
 * marked `false` is dropped entirely before anything else runs — it was measured
 * under a different regime (e.g. a different rep range mid an experiment) that
 * the metric itself isn't reliably comparable across, unlike the fatigue
 * adjustment above, which can credit a value back with a learned discount. There's
 * no safe way to "convert" an e1RM reading between regimes, so excluding is the
 * honest move rather than guessing. See §10 and the "tag a training block" idea
 * in the design doc — this is the first concrete case of a more general need.
 */
export function classifyTrend(params: {
  values: number[];
  sessionPositions?: (number | undefined)[];
  comparableToCurrent?: (boolean | undefined)[];
  /** Index-aligned session dates: when given, the trend reads the rolling strength estimate. */
  dates?: number[];
  /** Index-aligned: the session set a record by the finish screen's rule (heaviest set yet, or
   * more reps at it), which counts as a new best even when the estimate didn't move. */
  records?: (boolean | undefined)[];
  lastTrainedMs: number;
  nowMs: number;
}): {
  status: ProgressStatus;
  slopePctPerSession: number;
  sessionsSincePr: number;
  reasoning: Reasoning;
} {
  const keep = params.values.map((_, i) => params.comparableToCurrent?.[i] !== false);
  const values = params.values.filter((_, i) => keep[i]);
  const sessionPositions = params.sessionPositions?.filter((_, i) => keep[i]);
  const dates = params.dates?.filter((_, i) => keep[i]);
  const records = params.records?.filter((_, i) => keep[i]);
  const excludedCount = params.values.length - values.length;
  const { lastTrainedMs, nowMs } = params;

  // Sessions since the last all-time best in the series.
  let runningMax = -Infinity;
  let lastPrIdx = -1;
  values.forEach((v, i) => {
    if (v > runningMax) {
      runningMax = v;
      lastPrIdx = i;
    }
  });
  const lastRecordIdx = records ? records.lastIndexOf(true) : -1;
  if (lastRecordIdx > lastPrIdx) lastPrIdx = lastRecordIdx;
  const sessionsSincePr = lastPrIdx === -1 ? values.length : values.length - 1 - lastPrIdx;

  if (values.length < MIN_SESSIONS) {
    return {
      status: "new",
      slopePctPerSession: 0,
      sessionsSincePr,
      reasoning: {
        inputs: {
          sessionsAvailable: values.length,
          minSessionsRequired: MIN_SESSIONS,
          sessionsLeftOutAfterRepRangeChange: excludedCount,
        },
        computed: {},
        confidence: "high",
        verdict: "new",
        summary: [
          `You've logged this ${values.length} ${values.length === 1 ? "time" : "times"}. A trend needs ${MIN_SESSIONS} sessions.`,
          ...excludedNote(excludedCount),
        ],
      },
    };
  }

  const daysSinceLastTrained = Math.round((nowMs - lastTrainedMs) / 86_400_000);
  if (nowMs - lastTrainedMs > DETRAINING_MS) {
    return {
      status: "detraining",
      slopePctPerSession: 0,
      sessionsSincePr,
      reasoning: {
        inputs: {
          daysSinceLastTrained,
          detrainingThresholdDays: Math.round(DETRAINING_MS / 86_400_000),
          sessionsLeftOutAfterRepRangeChange: excludedCount,
        },
        computed: {},
        confidence: "high",
        verdict: "detraining",
        summary: [
          `You last trained this ${daysSinceLastTrained} days ago. After ${Math.round(DETRAINING_MS / 86_400_000)} days off, older numbers stop counting as a trend; it picks up again once you train it.`,
        ],
      },
    };
  }

  const window = values.slice(-TREND_WINDOW);
  const n = window.length;
  const windowPositions = (sessionPositions ?? []).slice(-TREND_WINDOW);

  // Calibrate from ALL available history, not just the trend window — the window is
  // sized for a responsive slope fit, but the fresh-vs-later split needs a bigger
  // sample than 8 points to tell a real position effect from noise (same reasoning
  // as calibrateSensitivity in linearProgression.ts using its full history window).
  const fatigue = calibrateFatigueDiscount(values, sessionPositions ?? []);
  // Credit position>0 readings back toward their fresh-equivalent before fitting the
  // slope. Position 0 and unknown-position readings pass through unchanged.
  const credit = (v: number, pos: number | undefined) =>
    !fatigue.calibrated || fatigue.discountPct === 0 || pos === undefined || pos === 0 ? v : v / (1 - fatigue.discountPct);
  // With dates, each credited reading becomes the rolling estimate Adaptive plans from (best of
  // the last few sessions), over the whole series so the window's first points have context.
  const adjustedWindow = dates
    ? rollingEstimate(values.map((v, i) => ({ date: dates[i]!, value: credit(v, sessionPositions?.[i]) }))).slice(-TREND_WINDOW)
    : window.map((v, i) => credit(v, windowPositions[i]));

  function fitSlopePct(series: number[]): { slopePctPerSession: number; meanY: number } {
    const m = series.length;
    const meanX = (m - 1) / 2;
    const meanY = series.reduce((a, b) => a + b, 0) / m;
    let num = 0;
    let den = 0;
    series.forEach((y, x) => {
      num += (x - meanX) * (y - meanY);
      den += (x - meanX) ** 2;
    });
    const slope = den === 0 ? 0 : num / den;
    return { slopePctPerSession: meanY === 0 ? 0 : (slope / meanY) * 100, meanY };
  }

  const raw = fitSlopePct(window);
  const adjusted = fitSlopePct(adjustedWindow);
  const slopePctPerSession = adjusted.slopePctPerSession;

  const prRecently = sessionsSincePr <= 1;
  const status: ProgressStatus =
    prRecently || slopePctPerSession > PROGRESSING_SLOPE_THRESHOLD
      ? "progressing"
      : slopePctPerSession < REGRESSING_SLOPE_THRESHOLD
        ? "regressing"
        : "plateaued";

  return {
    status,
    slopePctPerSession,
    sessionsSincePr,
    reasoning: {
      inputs: {
        pointsConsidered: n,
        sessionsAvailable: values.length,
        sessionsSincePr,
        prInLastSession: prRecently,
        progressingAboveSlopePct: PROGRESSING_SLOPE_THRESHOLD,
        regressingBelowSlopePct: REGRESSING_SLOPE_THRESHOLD,
        fatigueCalibrated: fatigue.calibrated,
        fatigueCalibrationSamples: `${fatigue.freshSamples} fresh / ${fatigue.fatiguedSamples} later-in-session`,
        sessionsLeftOutAfterRepRangeChange: excludedCount,
      },
      computed: {
        slopePctPerSession: Math.round(adjusted.slopePctPerSession * 100) / 100,
        rawSlopePctPerSession: Math.round(raw.slopePctPerSession * 100) / 100,
        fatigueDiscountPct: Math.round(fatigue.discountPct * 100),
        windowMeanValue: Math.round(adjusted.meanY * 100) / 100,
      },
      confidence: trendConfidence(n),
      verdict: status,
      summary: trendSummary(status, {
        n,
        slopePctPerSession,
        sessionsSincePr,
        prRecently,
        fatigueDiscountPct: fatigue.calibrated ? Math.round(fatigue.discountPct * 100) : 0,
        excludedCount,
      }),
    },
  };
}

function excludedNote(excludedCount: number): string[] {
  return excludedCount > 0
    ? [`${excludedCount} older ${excludedCount === 1 ? "session was" : "sessions were"} left out because the rep range changed since.`]
    : [];
}

/** The trend verdict in plain sentences (see Reasoning.summary). */
export function trendSummary(
  status: ProgressStatus,
  info: {
    n: number;
    slopePctPerSession: number;
    sessionsSincePr: number;
    prRecently: boolean;
    fatigueDiscountPct: number;
    excludedCount: number;
  },
): string[] {
  const pct = Math.abs(info.slopePctPerSession).toFixed(1);
  const over = `Over your last ${info.n} sessions`;
  const lines: string[] = [];
  if (status === "progressing") {
    lines.push(info.prRecently ? `You set a new best ${info.sessionsSincePr === 0 ? "last session" : "the session before last"}.` : `${over} it went up about ${pct}% a session.`);
  } else if (status === "regressing") {
    lines.push(`${over} it went down about ${pct}% a session.`);
    if (info.sessionsSincePr > 0) lines.push(`Your best was ${info.sessionsSincePr} ${info.sessionsSincePr === 1 ? "session" : "sessions"} ago.`);
  } else if (status === "plateaued") {
    lines.push(
      `No new best in ${info.sessionsSincePr} ${info.sessionsSincePr === 1 ? "session" : "sessions"}, and ${over.charAt(0).toLowerCase() + over.slice(1)} it's been about level.`,
    );
  }
  if (info.fatigueDiscountPct > 0) {
    lines.push(`Sets done later in a workout count about ${info.fatigueDiscountPct}% more, since you're more tired by then.`);
  }
  return [...lines, ...excludedNote(info.excludedCount)];
}
