// A planned exercise in words, one way everywhere (concept audit #5): Home's Today card, Today's plan, Up next
// in the workout, the summary's "next time" and the progression widget all say "20 kg × 10 / 9 / 8".
// Different weights are runs joined by " · " ("60 kg × 5 / 5 · 62.5 kg × 5"); no weight yet is "3 sets × 8–12
// reps". Logged sets keep their own wording ("Last time 72.5 kg × 5, 5, 5").
import { formatLoad, type WeightUnit } from "./units";

/** Reps as planned: a count, or a range [low, high]. */
export type PlanSet = { weight: number; reps: number | string | [number, number] };

const repsText = (r: PlanSet["reps"]) => (Array.isArray(r) ? (r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`) : String(r));

export function planText(sets: PlanSet[], unit: WeightUnit, bodyweight = false): string {
  if (!sets.length) return "";
  if (sets.every((s) => !(s.weight > 0)) && !bodyweight) {
    const reps = sets.map((s) => repsText(s.reps));
    return reps.every((r) => r === reps[0]) ? `${sets.length} ${sets.length === 1 ? "set" : "sets"} × ${reps[0]} reps` : `${reps.join(" / ")} reps`;
  }
  const runs: { weight: number; reps: string[] }[] = [];
  for (const s of sets) {
    const last = runs.at(-1);
    if (last && Math.abs(last.weight - s.weight) < 0.001) last.reps.push(repsText(s.reps));
    else runs.push({ weight: s.weight, reps: [repsText(s.reps)] });
  }
  return runs.map((r) => `${formatLoad(r.weight, unit, bodyweight)} × ${r.reps.join(" / ")}`).join(" · ");
}
