// Lighter blocks as people see them (mock-up "How hard was that?", boards 5–7): the tags saved together for
// several lifts, shown and changed as one. Shared by the phone and the coach's web app.
import { createId } from "./ids";
import { blockPctAt, type TrainingBlockTag, type TrainingBlockTagReason } from "./trainingBlockTag";

export type LighterGroup = {
  id: string;
  tags: TrainingBlockTag[];
  reason: TrainingBlockTagReason;
  note?: string;
  allLifts: boolean;
  lifts: { id?: string; name: string }[];
  loadPct: number;
  /** Its % at the time asked, or null when it isn't on. */
  pctNow: number | null;
  startMs: number;
  endMs?: number;
  rampToFull: boolean;
  /** Set by the lifter's coach: only that coach changes it. */
  setBy?: { coachId: string; name: string };
};

/** Lighter blocks (tags with a %), newest first. */
export function lighterGroups(tags: TrainingBlockTag[], atMs: number): LighterGroup[] {
  const by = new Map<string, TrainingBlockTag[]>();
  for (const t of tags) if (t.loadPct) by.set(t.groupId ?? t.id, [...(by.get(t.groupId ?? t.id) ?? []), t]);
  return [...by.entries()].map(([id, ts]) => {
    const t = ts[0]!;
    return {
      id, tags: ts, reason: t.reason, note: t.note, allLifts: !!t.allLifts,
      lifts: ts.filter((x) => !x.allLifts).map((x) => ({ id: x.exerciseId, name: x.exerciseName })),
      loadPct: t.loadPct!, pctNow: blockPctAt(t, atMs), startMs: t.startMs, endMs: t.endMs, rampToFull: !!t.rampToFull,
      ...(t.setBy ? { setBy: t.setBy } : {}),
    };
  }).sort((a, b) => b.startMs - a.startMs);
}

/** "Left shoulder", or the reason. */
export function groupLabel(g: Pick<LighterGroup, "note" | "reason">): string {
  return g.note?.trim() || { injury: "Injury", "tempo-technique-change": "Changing technique", "deliberate-variation": "Deliberate variation", other: "Lighter for a while" }[g.reason];
}

export type LighterInput = {
  reason: TrainingBlockTagReason;
  note?: string;
  allLifts: boolean;
  lifts: { id?: string; name: string }[];
  loadPct: number;
  startMs: number;
  endMs?: number;
  rampToFull: boolean;
};

/** The tags for a lighter block: one per lift, or one for every lift. */
export function lighterTags(input: LighterInput, opts: { groupId?: string; setBy?: { coachId: string; name: string }; now: number }): TrainingBlockTag[] {
  const groupId = opts.groupId ?? createId("tbg");
  const targets = input.allLifts ? [{ id: undefined, name: "All lifts" }] : input.lifts;
  return targets.map((ex) => ({
    id: createId("tbt"), exerciseName: ex.name, ...(ex.id ? { exerciseId: ex.id } : {}),
    startMs: input.startMs, ...(input.endMs !== undefined ? { endMs: input.endMs } : {}),
    reason: input.reason, ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    createdAtMs: opts.now, updatedAtMs: opts.now, loadPct: input.loadPct,
    ...(input.rampToFull && input.endMs !== undefined ? { rampToFull: true } : {}),
    ...(input.allLifts ? { allLifts: true } : {}), groupId, ...(opts.setBy ? { setBy: opts.setBy } : {}),
  }));
}
