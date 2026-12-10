import type { WeightEntry } from "../domain/nutrition";
import { addDays, weekStartIso } from "../domain/dateIso";
import type { WeightTrend } from "./trend";

// The Weight screen's history and chart range. Pure, so the screen stays thin and this is tested.

export type WeighInWeek = {
  /** Monday of the week. */
  startIso: string;
  /** Sunday of the week. */
  endIso: string;
  /** "this" and "last" get words on screen; older weeks show their dates. */
  which: "this" | "last" | "older";
  /** Newest first. */
  entries: WeightEntry[];
  avgKg: number;
  /** This week's average minus the week before's, or null when the week before has no weigh-ins. */
  changeKg: number | null;
};

/** Live weigh-ins grouped into Mon–Sun weeks, newest week first. */
export function weighInWeeks(entries: WeightEntry[], todayIso: string): WeighInWeek[] {
  const byWeek = new Map<string, WeightEntry[]>();
  for (const e of entries) {
    if (e.deletedAtMs) continue;
    const start = weekStartIso(e.dateIso);
    byWeek.set(start, [...(byWeek.get(start) ?? []), e]);
  }
  const thisWeek = weekStartIso(todayIso);
  const lastWeek = addDays(thisWeek, -7);
  const avg = (list: WeightEntry[]) => list.reduce((s, e) => s + e.weightKg, 0) / list.length;

  return [...byWeek.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((startIso) => {
      const list = byWeek.get(startIso)!.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
      const before = byWeek.get(addDays(startIso, -7));
      const avgKg = avg(list);
      return {
        startIso,
        endIso: addDays(startIso, 6),
        which: startIso === thisWeek ? "this" : startIso === lastWeek ? "last" : "older",
        entries: list,
        avgKg,
        changeKg: before ? avgKg - avg(before) : null,
      } satisfies WeighInWeek;
    });
}

export type TrendRange = "1M" | "3M" | "1Y" | "All";

const RANGE_DAYS: Record<Exclude<TrendRange, "All">, number> = { "1M": 30, "3M": 91, "1Y": 365 };

/** The trend's points inside the range (ending today). The smoothing itself runs over the whole
 * history first, so a short range doesn't restart the line from its first reading. */
export function trendInRange(trend: WeightTrend, range: TrendRange, todayIso: string): WeightTrend {
  if (range === "All") return trend;
  const from = addDays(todayIso, -RANGE_DAYS[range]);
  return { ...trend, points: trend.points.filter((p) => p.dateIso >= from) };
}
