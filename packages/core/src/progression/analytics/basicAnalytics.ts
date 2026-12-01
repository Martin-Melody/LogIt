import type { AnalyticsPlugin, AnalyticsInput, AnalyticsOutput } from "../../domain/analytics";
import { repsLeft, setEstimateKg } from "../../domain/strengthEstimate";
import { getSetVolumeKg } from "../../domain/workout";
import { effectiveLoadKg, getLoadMode, type LoadMode } from "../../domain/bodyweight";
import type { ExerciseHistoryEntry } from "../../domain/progression";
import type { SetEntry } from "../../domain/workout";
import { formatEstimate, formatWeight, formatWeightChange, toDisplayWeight, type WeightUnit } from "../../domain/units";

/** Total volume: tonnes in kg, thousands of lb in lb. */
const volumeText = (kg: number, u: WeightUnit) => (u === "lbs" ? `${(toDisplayWeight(kg, u) / 1000).toFixed(1)}k lb` : `${(kg / 1000).toFixed(1)}t`);

type Point = { date: number; value: number; sessionPosition?: number };

/**
 * Session volume for bodyweight / assisted work: reps × (bodyweight ± the logged
 * number), only for sessions with a bodyweight known. Null when none has one, so
 * the exercise stays charted by reps alone.
 */
function bodyweightVolume(
  entries: { entry: ExerciseHistoryEntry; workingSets: SetEntry[] }[],
  mode: LoadMode,
): { points: Point[]; total: number } | null {
  const points: Point[] = [];
  let total = 0;
  for (const { entry, workingSets } of entries) {
    if (entry.bodyweightKg == null) continue;
    const value = workingSets.reduce((sum, s) => sum + s.reps * effectiveLoadKg(s.weight, mode, entry.bodyweightKg), 0);
    total += value;
    points.push({ date: entry.performedAtMs, value, sessionPosition: entry.sessionPosition });
  }
  return points.length ? { points, total } : null;
}

/**
 * Best estimated 1RM per session of (bodyweight ± the logged number), only for sessions with
 * a bodyweight known. Null when none has one.
 */
function bodyweightE1rm(entries: { entry: ExerciseHistoryEntry; workingSets: SetEntry[] }[]): { points: Point[]; best: number } | null {
  const points: Point[] = [];
  let best = 0;
  for (const { entry, workingSets } of entries) {
    if (entry.bodyweightKg == null) continue;
    const kg = Math.max(...workingSets.map((s) => setEstimateKg(effectiveLoadKg(s.weight, "bodyweight", entry.bodyweightKg), s.reps, repsLeft(s.rpe))));
    const value = Math.round(kg * 10) / 10;
    if (value > best) best = value;
    points.push({ date: entry.performedAtMs, value, sessionPosition: entry.sessionPosition });
  }
  return points.length ? { points, best } : null;
}

function withVolume(out: AnalyticsOutput, volume: { points: Point[]; total: number } | null, u: WeightUnit = "kg"): AnalyticsOutput {
  if (!volume) return out;
  return {
    ...out,
    metrics: [...out.metrics, { id: "total_volume", value: volume.total, formatted: volumeText(volume.total, u) }],
    series: [...out.series, { metricId: "total_volume", label: "Volume", points: volume.points }],
  };
}

function computeNormal(input: AnalyticsInput): AnalyticsOutput {
  const maxWeightPoints = [];
  const volumePoints = [];
  const estimated1RMPoints = [];

  let allTimeMax = 0;
  let allTimeBest1RM = 0;
  let allTimeVolume = 0;

  for (const entry of input.history) {
    const workingSets = entry.sets.filter(
      (s) => (s.setType === "normal" || !s.setType) && s.completed !== false,
    );
    if (workingSets.length === 0) continue;

    const maxWeight = Math.max(...workingSets.map((s) => s.weight));
    const totalVolume = workingSets.reduce((sum, s) => sum + getSetVolumeKg(s), 0);
    // The same per-set estimate Adaptive plans from (reps left count, long sets cap at 15).
    const best1RM = Math.max(...workingSets.map((s) => setEstimateKg(s.weight, s.reps, repsLeft(s.rpe))));

    if (maxWeight > allTimeMax) allTimeMax = maxWeight;
    if (best1RM > allTimeBest1RM) allTimeBest1RM = best1RM;
    allTimeVolume += totalVolume;

    maxWeightPoints.push({ date: entry.performedAtMs, value: maxWeight, sessionPosition: entry.sessionPosition });
    volumePoints.push({ date: entry.performedAtMs, value: totalVolume, sessionPosition: entry.sessionPosition });
    estimated1RMPoints.push({ date: entry.performedAtMs, value: Math.round(best1RM * 10) / 10, sessionPosition: entry.sessionPosition });
  }

  const sessionCount = maxWeightPoints.length;
  const recentMax = maxWeightPoints.at(-1)?.value ?? 0;
  const prevMax = maxWeightPoints.at(-2)?.value ?? recentMax;
  const trend = recentMax - prevMax;
  const u = input.weightUnit ?? "kg";
  const trendLabel = trend !== 0 ? formatWeightChange(trend, u) : "steady";

  return {
    metrics: [
      { id: "max_weight", value: allTimeMax, formatted: formatWeight(allTimeMax, u) },
      { id: "estimated_1rm", value: Math.round(allTimeBest1RM * 10) / 10, formatted: formatEstimate(allTimeBest1RM, u) },
      { id: "total_sessions", value: sessionCount, formatted: String(sessionCount) },
      { id: "total_volume", value: allTimeVolume, formatted: volumeText(allTimeVolume, u) },
    ],
    series: [
      { metricId: "max_weight", label: "Max weight", points: maxWeightPoints },
      { metricId: "total_volume", label: "Volume", points: volumePoints },
      { metricId: "estimated_1rm", label: "Est. 1RM", points: estimated1RMPoints },
    ],
    label: sessionCount > 0 ? `${formatWeight(allTimeMax, u)} best · ${trendLabel} last session` : undefined,
    insights:
      trend > 0
        ? [`Up ${formatWeight(trend, u)} from last session`]
        : trend < 0
          ? [`Down ${formatWeight(-trend, u)} from last session`]
          : undefined,
  };
}

// For assisted exercises, lower assistance weight = more strength.
// Track minimum assistance (best session), total reps, and the reduction trend.
function computeAssisted(input: AnalyticsInput): AnalyticsOutput {
  const assistPoints = [];
  const repsPoints = [];

  let lowestAssist = Infinity;
  let allTimeReps = 0;
  const done: { entry: ExerciseHistoryEntry; workingSets: SetEntry[] }[] = [];

  for (const entry of input.history) {
    const workingSets = entry.sets.filter(
      (s) => (s.setType === "normal" || !s.setType) && s.completed !== false,
    );
    if (workingSets.length === 0) continue;
    done.push({ entry, workingSets });

    const minAssist = Math.min(...workingSets.map((s) => s.weight));
    const totalReps = workingSets.reduce((sum, s) => sum + s.reps, 0);

    if (minAssist < lowestAssist) lowestAssist = minAssist;
    allTimeReps += totalReps;

    assistPoints.push({ date: entry.performedAtMs, value: minAssist, sessionPosition: entry.sessionPosition });
    repsPoints.push({ date: entry.performedAtMs, value: totalReps, sessionPosition: entry.sessionPosition });
  }

  const sessionCount = assistPoints.length;
  if (sessionCount === 0) {
    return { metrics: [], series: [], label: undefined };
  }

  const recentAssist = assistPoints.at(-1)!.value;
  const prevAssist = assistPoints.at(-2)?.value ?? recentAssist;
  const trend = recentAssist - prevAssist; // negative = progress (less assistance)
  const u = input.weightUnit ?? "kg";
  const trendLabel = trend !== 0 ? `${formatWeightChange(trend, u)} assist` : "steady";
  const best = lowestAssist === Infinity ? 0 : lowestAssist;

  return withVolume({
    metrics: [
      { id: "min_assist", value: best, formatted: formatWeight(best, u) },
      { id: "total_sessions", value: sessionCount, formatted: String(sessionCount) },
      { id: "total_reps", value: allTimeReps, formatted: String(allTimeReps) },
    ],
    series: [
      { metricId: "min_assist", label: "Assistance", points: assistPoints },
      { metricId: "total_reps", label: "Reps", points: repsPoints },
    ],
    label: sessionCount > 0 ? `${formatWeight(best, u)} assist best · ${trendLabel} last session` : undefined,
    insights:
      trend < 0
        ? [`Reduced assistance by ${formatWeight(-trend, u)} last session`]
        : trend > 0
          ? [`Assistance increased by ${formatWeight(trend, u)} last session`]
          : undefined,
  }, bodyweightVolume(done, "assisted"), u);
}

// For bodyweight exercises, weight may be 0 (pure BW) or extra load on top.
// Track reps (always meaningful) and extra load where available.
function computeBodyweight(input: AnalyticsInput): AnalyticsOutput {
  const maxRepsPoints = [];
  const extraLoadPoints = [];
  const totalRepsPoints = [];

  let allTimeMaxReps = 0;
  let allTimeReps = 0;
  let hasExtraLoad = false;
  const done: { entry: ExerciseHistoryEntry; workingSets: SetEntry[] }[] = [];

  for (const entry of input.history) {
    const workingSets = entry.sets.filter(
      (s) => (s.setType === "normal" || !s.setType) && s.completed !== false,
    );
    if (workingSets.length === 0) continue;
    done.push({ entry, workingSets });

    const maxReps = Math.max(...workingSets.map((s) => s.reps));
    const totalReps = workingSets.reduce((sum, s) => sum + s.reps, 0);
    const maxExtraLoad = Math.max(...workingSets.map((s) => s.weight));

    if (maxReps > allTimeMaxReps) allTimeMaxReps = maxReps;
    allTimeReps += totalReps;
    if (maxExtraLoad > 0) hasExtraLoad = true;

    maxRepsPoints.push({ date: entry.performedAtMs, value: maxReps, sessionPosition: entry.sessionPosition });
    totalRepsPoints.push({ date: entry.performedAtMs, value: totalReps, sessionPosition: entry.sessionPosition });
    if (maxExtraLoad > 0) {
      extraLoadPoints.push({ date: entry.performedAtMs, value: maxExtraLoad, sessionPosition: entry.sessionPosition });
    }
  }

  const sessionCount = maxRepsPoints.length;
  if (sessionCount === 0) {
    return { metrics: [], series: [], label: undefined };
  }

  const recentReps = maxRepsPoints.at(-1)!.value;
  const prevReps = maxRepsPoints.at(-2)?.value ?? recentReps;
  const repTrend = recentReps - prevReps;
  const reps = (n: number) => `${n} ${Math.abs(n) === 1 ? "rep" : "reps"}`;
  const trendLabel = repTrend > 0 ? `+${reps(repTrend)}` : repTrend < 0 ? reps(repTrend) : "steady";

  const metrics = [
    { id: "max_reps", value: allTimeMaxReps, formatted: `${allTimeMaxReps} reps` },
    { id: "total_sessions", value: sessionCount, formatted: String(sessionCount) },
    { id: "total_reps", value: allTimeReps, formatted: String(allTimeReps) },
  ];

  if (hasExtraLoad) {
    const bestLoad = Math.max(...extraLoadPoints.map((p) => p.value));
    metrics.push({ id: "max_extra_load", value: bestLoad, formatted: `+${formatWeight(bestLoad, input.weightUnit ?? "kg")}` });
  }

  const series: { metricId: string; label: string; points: Point[] }[] = [
    { metricId: "max_reps", label: "Max reps", points: maxRepsPoints },
    { metricId: "total_reps", label: "Reps", points: totalRepsPoints },
  ];

  if (hasExtraLoad) {
    series.push({ metricId: "max_extra_load", label: "Extra load", points: extraLoadPoints });
  }

  // Weighted or assisted sets: more load at fewer reps is progress, which max reps reads as a
  // drop (dips +7.5 × 10 → +15 × 8 showed as regressing). With a bodyweight known, the trend
  // reads (bodyweight ± load) as an estimated 1RM instead; pure bodyweight work stays on reps.
  const loaded = done.some(({ workingSets }) => workingSets.some((s) => s.weight !== 0)) ? bodyweightE1rm(done) : null;
  if (loaded) {
    metrics.push({ id: "estimated_1rm", value: loaded.best, formatted: formatWeight(loaded.best, input.weightUnit ?? "kg") });
    series.push({ metricId: "estimated_1rm", label: "Est. 1RM", points: loaded.points });
  }

  return withVolume({
    metrics,
    series,
    label: sessionCount > 0 ? `${allTimeMaxReps} rep best · ${trendLabel} last session` : undefined,
    insights:
      repTrend > 0
        ? [`Up ${reps(repTrend)} from last session`]
        : repTrend < 0
          ? [`Down ${reps(Math.abs(repTrend))} from last session`]
          : undefined,
  }, bodyweightVolume(done, "bodyweight"), input.weightUnit);
}

function compute(input: AnalyticsInput): AnalyticsOutput {
  switch (input.exercise.exerciseType) {
    case "assisted":   return computeAssisted(input);
    case "bodyweight": return computeBodyweight(input);
    default:
      // Untyped exercise that is bodyweight work: logged as BW / BW−25 (dips
      // before a type was set), or a pull-up / dip / push-up by name. Charted by
      // reps, plus bodyweight-based volume where the bodyweight is known.
      return getLoadMode(
        input.exercise.exerciseType,
        input.history.flatMap((e) => e.sets.map((s) => s.weight)),
        input.exercise.name,
      ) === "bodyweight"
        ? computeBodyweight(input)
        : computeNormal(input);
  }
}

export const basicAnalytics: AnalyticsPlugin = {
  id: "basic-analytics",
  name: "Basic Analytics",
  description: "Max weight, session volume, and estimated 1RM trends over time.",
  author: "logit",
  metricDefinitions: [
    { id: "max_weight",     label: "Max weight",    unit: "kg",   higherIsBetter: true  },
    { id: "estimated_1rm",  label: "Est. 1RM",      unit: "kg",   higherIsBetter: true  },
    { id: "min_assist",     label: "Min assistance", unit: "kg",   higherIsBetter: false },
    { id: "max_reps",       label: "Max reps",                     higherIsBetter: true  },
    { id: "max_extra_load", label: "Extra load",    unit: "kg",   higherIsBetter: true  },
    { id: "total_sessions", label: "Sessions",                     higherIsBetter: true  },
    { id: "total_volume",   label: "Total volume",  unit: "t",    higherIsBetter: true  },
    { id: "total_reps",     label: "Total reps",                   higherIsBetter: true  },
  ],
  compute,
};
