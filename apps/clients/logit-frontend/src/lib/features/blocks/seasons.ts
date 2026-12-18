// Seasons on the phone (B34–B38): planned on the program running (F2), else the active split, else whatever's
// logged, back from a date; the block running now ends first and the season starts the Monday after. Ending a
// season ends its blocks still to come.
import { get } from "svelte/store";
import { activeSplit } from "$lib/stores/activeSplit.store";
import { blocks, currentBlockToday, loadBlocks, saveBlock, deleteBlock } from "./blocksStore";
import { currentBlock, endBlock, mondayOf, nextMonday } from "@logit/core/domain/mesocycle";
import { createId } from "@logit/core/domain/ids";
import { planSeason, seasonView, seasonWeeks, fitSeason, shiftSeason, withMeetTotal, type MeetTotal, type SeasonAim, type SeasonPart } from "@logit/core/domain/season";
import type { Mesocycle } from "@logit/core/domain/mesocycle";
import { coachedToday } from "$lib/features/coaching/coachedToday";
import type { WeekType } from "@logit/core/domain/weekTypes";

const WEEK = 7 * 86_400_000;

/** Where a new season would start: after the block running now, else next Monday. */
export async function seasonStart(now = Date.now()): Promise<{ fromMs: number; after?: string }> {
  // From the block's own week count: a rotation block's weeks follow workouts, not the calendar.
  const t = await currentBlockToday(now);
  if (t && !t.block.season && t.status === "running") return { fromMs: mondayOf(now) + (t.of - t.number + 1) * WEEK, after: t.block.name ?? "your block" };
  return { fromMs: mondayOf(now) === mondayOf(now - 86_400_000) ? nextMonday(now) : mondayOf(now) };
}

export function seasonParts(fromMs: number, dateMs: number) {
  return fitSeason(seasonWeeks(fromMs, dateMs));
}

/** A season planner plugin's plan (checked by core seasonFromPlugin), used instead of LogIt's. */
export type PluginSeasonPlan = { parts: Record<SeasonPart, number>; weeksFor: Partial<Record<SeasonPart, (WeekType | null)[]>>; plannedBy: string };

/** What a new season follows (F2, 30.124): the program running, else the active split, else nothing (whatever's
 * logged), with its name for the sheet. */
export async function seasonPlan(): Promise<{ plan: Mesocycle["plan"]; name?: string }> {
  const p = await coachedToday().catch(() => null);
  if (p) return { plan: { kind: "program", programId: p.program.id }, name: p.program.name };
  const split = await activeSplit.load();
  return split ? { plan: { kind: "split", splitId: split.id }, name: split.name } : { plan: { kind: "none" } };
}

/** Null when it's under 3 weeks away. */
export async function createSeason(aim: SeasonAim, dateMs: number, name: string, byPlugin?: PluginSeasonPlan | null, plan?: Mesocycle["plan"]): Promise<string | null> {
  const on = plan ?? (await seasonPlan()).plan;
  const now = Date.now();
  const { fromMs } = await seasonStart(now);
  const id = createId("season");
  const planned = planSeason({ plan: on, dateMs, fromMs, nowMs: now, aim, name, id, ...(byPlugin ?? {}) });
  if (!planned) return null;
  // The block running now ends first, and doesn't start another round on top of the season.
  const cur = currentBlock(get(blocks), now);
  if (cur && !cur.season && cur.endsWith === "repeat") await saveBlock({ ...cur, endsWith: "ask" });
  for (const b of planned) await saveBlock(b);
  return id;
}

/** End a season: blocks still to come go, the one running ends today. */
export async function endSeason(id: string): Promise<void> {
  const now = Date.now();
  const v = seasonView(await loadBlocks(), id, now);
  if (!v) return;
  for (const p of v.parts) {
    if (p.status === "next") await deleteBlock(p.block);
    else if (p.status === "now") await saveBlock(endBlock(p.block, now));
  }
  await loadBlocks(true);
}

export function seasonName(aim: SeasonAim, dateMs: number): string {
  if (aim.kind === "event") return `Season to the ${aim.title.trim().replace(/^the /i, "").replace(/^./, (c) => c.toLowerCase())}`;
  if (aim.kind === "goal") return `Season to ${aim.text}`;
  if (aim.kind === "meet") return `Meet on ${new Date(dateMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  return `Season to ${new Date(dateMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

/** Shift a season (F3): its blocks moved back `by` weeks, the meet kept or moved with them. */
export async function shiftSeasonBy(id: string, by: number, mode: "keep" | "move"): Promise<boolean> {
  const now = Date.now();
  const v = seasonView(await loadBlocks(), id, now);
  const next = v ? shiftSeason(v, by, mode, now) : null;
  if (!next) return false;
  for (const b of next) await saveBlock(b);
  return true;
}

/** Set (or clear) a meet season's total after the fact. */
export async function setSeasonTotal(id: string, total: MeetTotal | null): Promise<void> {
  for (const b of withMeetTotal(await loadBlocks(), id, total, Date.now())) await saveBlock(b);
}
