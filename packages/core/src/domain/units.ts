// Weight is stored and computed in kilograms everywhere in the domain
// (progression, volume, analytics). These helpers convert only at the UI
// boundary — display and input — so a user who trains in pounds never sees kg.

export type WeightUnit = "kg" | "lbs";

// What the lifter reads: "lb", never "lbs" (Martin, 2026-11-30). The stored setting stays "lbs".
const LABEL: Record<WeightUnit, string> = { kg: "kg", lbs: "lb" };

const LBS_PER_KG = 2.20462262185;

/** kg → the number shown in the user's unit. Not rounded — callers format. */
export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  return unit === "lbs" ? kg * LBS_PER_KG : kg;
}

/** A value typed by the user in their unit → kg for storage. */
export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  return unit === "lbs" ? value / LBS_PER_KG : value;
}

/**
 * Round a display-unit weight to a sensible input granularity:
 * 0.5 lb in pounds, 0.25 kg in kilograms (finer because kg plates go to 1.25).
 */
export function roundDisplayWeight(value: number, unit: WeightUnit): number {
  const step = unit === "lbs" ? 0.5 : 0.25;
  return Math.round(value / step) * step;
}

/** Trim trailing ".0" / ".00" so "100.0" shows as "100" but "102.5" stays. */
export function trimWeight(value: number): string {
  return Number(value.toFixed(2)).toString();
}

/**
 * kg → a formatted string in the user's unit.
 * Default: "102.5 kg". `space: false` gives the dense "102.5kg" used in
 * target/summary lines. `withUnit: false` gives just the number.
 */
export function formatWeight(
  kg: number,
  unit: WeightUnit,
  opts: { withUnit?: boolean; space?: boolean } = {},
): string {
  const shown = roundDisplayWeight(toDisplayWeight(kg, unit), unit);
  const num = trimWeight(shown);
  if (opts.withUnit === false) return num;
  return opts.space === false ? `${num}${LABEL[unit]}` : `${num} ${LABEL[unit]}`;
}

/** The smallest jump a lifter can load on a bar: 2.5 kg (two 1.25s), 5 lb (two 2.5s). */
export const plateStep = (unit: WeightUnit): number => (unit === "lbs" ? 5 : 2.5);

/**
 * An estimate (a max worked out from reps, a starting point): rounded to the plate step, because "≈34.75 kg"
 * claims a precision it doesn't have (Martin, 2026-11-30). "about 85 kg"; `about: false` gives "85 kg" for
 * sentences that already say "estimate".
 */
/** An estimate as it's shown, back in kg: differences between two estimates are taken from these, so
 * "105 → 97.5" says −7.5, not the −8.5 of the unrounded ones (agent round 23, D5). */
export function shownEstimateKg(kg: number, unit: WeightUnit): number {
  const step = plateStep(unit);
  return fromDisplayWeight(Math.round(toDisplayWeight(kg, unit) / step) * step, unit);
}

export function formatEstimate(kg: number, unit: WeightUnit, opts: { about?: boolean; withUnit?: boolean } = {}): string {
  const step = plateStep(unit);
  const num = trimWeight(Math.round(toDisplayWeight(kg, unit) / step) * step);
  const text = opts.withUnit === false ? num : `${num} ${LABEL[unit]}`;
  return opts.about === false ? text : `about ${text}`;
}

/** A change in weight, always signed: "+2.5 kg", "−5 lb", "±0 kg". */
export function formatWeightChange(kgDelta: number, unit: WeightUnit, opts: { space?: boolean } = {}): string {
  const body = formatWeight(Math.abs(kgDelta), unit, opts);
  const zero = body.startsWith("0 ") || body === `0${LABEL[unit]}`;
  return `${zero ? "±" : kgDelta > 0 ? "+" : "−"}${body}`;
}

/** A body-weight pace: "0.25 kg", "0.5 lb" (to 0.05 kg / 0.1 lb; the caller says "a week"). */
export function formatRate(kgPerWeek: number, unit: WeightUnit, opts: { signed?: boolean } = {}): string {
  const step = unit === "lbs" ? 0.1 : 0.05;
  const shown = Math.round(Math.abs(toDisplayWeight(kgPerWeek, unit)) / step) * step;
  const sign = !opts.signed || shown === 0 ? "" : kgPerWeek > 0 ? "+" : "−";
  return `${sign}${trimWeight(shown)} ${LABEL[unit]}`;
}

/** Body weight: one decimal, as a scale shows it ("72.4 kg", "159.6 lb"). */
export function formatBodyweight(kg: number, unit: WeightUnit): string {
  return `${toDisplayWeight(kg, unit).toFixed(1)} ${LABEL[unit]}`;
}

/** One weigh-in as the scale read it: up to two decimals, at least one ("82.0", "82.35", "181.4 lb").
 * Not for the trend, which is an estimate and stays at formatBodyweight's one decimal. */
export function formatWeighIn(kg: number, unit: WeightUnit, opts: { withUnit?: boolean } = {}): string {
  const two = toDisplayWeight(kg, unit).toFixed(2);
  const num = two.endsWith("0") ? two.slice(0, -1) : two;
  return opts.withUnit === false ? num : `${num} ${LABEL[unit]}`;
}

/**
 * A load that may be relative to bodyweight. With `bodyweight`, 0 is "BW",
 * −25 is "BW−25" (assisted) and 10 is "BW+10" (added weight); the unit is
 * appended unless `withUnit: false`. Otherwise the same as formatWeight.
 */
export function formatLoad(
  kg: number,
  unit: WeightUnit,
  bodyweight: boolean,
  opts: { withUnit?: boolean; space?: boolean } = {},
): string {
  if (!bodyweight) return formatWeight(kg, unit, opts);
  const shown = roundDisplayWeight(toDisplayWeight(Math.abs(kg), unit), unit);
  if (shown === 0) return "BW";
  const num = `BW${kg < 0 ? "−" : "+"}${trimWeight(shown)}`;
  if (opts.withUnit === false) return num;
  return opts.space === false ? `${num}${LABEL[unit]}` : `${num} ${LABEL[unit]}`;
}

/** The unit as the lifter reads it, for column headers and field labels: "kg" or "lb". */
export const weightUnitLabel = (unit: WeightUnit): string => LABEL[unit];
