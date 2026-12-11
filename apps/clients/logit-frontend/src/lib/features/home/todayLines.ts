import { applyDayChanges } from "@logit/core/domain/dayChanges";
import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
import type { StrengthBlockData } from "@logit/core/domain/workout";
import type { WeightUnit } from "@logit/core/domain/units";
import { changesFor } from "$lib/stores/dayChanges.store";
import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
import { formatPrescription } from "$lib/features/session/planFormat";
import { keepShown } from "$lib/data/lastShown";

/** One exercise on Home's Today card. `extra`: sets after the first, shown as "+3" (the preview has them all). */
export type TodayLine = { name: string; target: string | null; extra?: number; pct?: number };

export function blockName(b: { type: string; exerciseName?: string; activityName?: string; drillName?: string; data?: unknown }): string {
  const d = (b.data ?? b) as { exerciseName?: string; activityName?: string; drillName?: string };
  return d.exerciseName ?? d.activityName ?? d.drillName ?? "Exercise";
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * The day as the workout will run it (with the preview's changes), and the key its lines are kept
 * under: the date, unit, how many lines show, and the exercises, so a changed day never shows the
 * old weights. The date leads so past days can be dropped (see lastShown).
 */
export function todayLinesFor(day: SplitDay, dateIso: string, unit: WeightUnit, shown: number) {
  const changed = applyDayChanges(day, changesFor(day.id));
  const blocks = [...changed.blocks].sort((a, b) => a.orderIndex - b.orderIndex);
  return { blocks, key: `logit:shown:today-lines:${dateIso}:${unit}:${shown}:${hash(JSON.stringify(changed.blocks))}` };
}

/** Works out the card's lines with their next weights (the slow part: it plans the workout) and keeps them. */
export async function planTodayLines(
  day: SplitDay,
  opts: { splitId?: string; dateIso: string; next: boolean; unit: WeightUnit; shown: number },
): Promise<TodayLine[]> {
  const { key } = todayLinesFor(day, opts.dateIso, opts.unit, opts.shown);
  const plan = await planSplitDay(day, { splitId: opts.splitId, ...(opts.next ? { atMs: new Date(`${opts.dateIso}T12:00:00`).getTime() } : {}) });
  return keepShown(key, [...plan.session.blocks]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .slice(0, opts.shown)
    .map((b): TodayLine => {
      if (b.type !== "strength") return { name: blockName(b), target: null };
      const planned = plan.suggestions[b.id];
      // Today's effort from the preview: the lighter weights the workout will start with.
      const lighter = (b.data as StrengthBlockData).sets.filter((x) => x.setType !== "warmup" && x.lighter && x.target);
      const s = planned && lighter.length ? { ...planned, sets: lighter.map((x) => ({ ...x.target!, setType: x.setType })) } : planned;
      // The first set, worded as Today's plan and the workout word it (concept audit #5), and how many
      // more: every set ran off the card (weighted dips, 3 Dec); the preview shows them all.
      // One weight ("40 kg × 6 / 6 / 6") or none yet ("3 sets × 8–12 reps") is already short, so it stays whole.
      const short = !!s && new Set(s.sets.map((x) => x.weight)).size > 1;
      const target = !s?.sets.length ? null : formatPrescription(short ? s.sets.slice(0, 1) : s.sets, opts.unit, !!s.bodyweightLoad);
      const pct = lighter.find((x) => x.lighter?.tagId)?.lighter?.pct;
      return { name: (b.data as StrengthBlockData).exerciseName, target, extra: short ? s!.sets.length - 1 : 0, ...(pct ? { pct } : {}) };
    }));
}
