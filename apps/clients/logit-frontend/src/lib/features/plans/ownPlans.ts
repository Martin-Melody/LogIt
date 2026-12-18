// The lifter's own plans on the phone (docs/plan-editor.md): saved locally, then synced with /sync/plans.
import { getPlanRepo } from "$lib/data/repoProvider";
import { pushPlans } from "$lib/sync/syncService";
import type { OwnPlan } from "@logit/core/data/planRepo";
import { addDay, createCoachProgram, updateDay } from "@logit/core/domain/CoachProgram";
import { setLength } from "@logit/core/domain/programBuilder";

export async function listOwnPlans(): Promise<OwnPlan[]> {
  return (await getPlanRepo().listAll()).filter((p) => !p.deletedAtMs && !p.archived);
}

export async function getOwnPlan(id: string): Promise<OwnPlan | null> {
  return (await getPlanRepo().listAll()).find((p) => p.id === id && !p.deletedAtMs) ?? null;
}

/** Saved now, sent when it can be. */
export async function saveOwnPlan(p: OwnPlan): Promise<OwnPlan> {
  const next = { ...p, updatedAtMs: Math.max(Date.now(), p.updatedAtMs + 1) };
  await getPlanRepo().save(next);
  void pushPlans();
  return next;
}

/** A new plan: one day, four weeks, days in order; or a day on each weekday given (0 Sun–6 Sat), by weekday. */
export async function newOwnPlan(name = "New plan", weekdays?: number[]): Promise<OwnPlan> {
  let p = createCoachProgram(name);
  const week = p.weeks[0]!.id;
  for (const [i, wd] of (weekdays?.length ? weekdays : [null]).entries()) {
    p = addDay(p, week, `Day ${i + 1}`);
    if (wd != null) p = updateDay(p, week, p.weeks[0]!.days.at(-1)!.id, { weekday: wd });
  }
  p = setLength(p, 4);
  return saveOwnPlan({ ...p, schedule: weekdays?.length ? "weekdays" : "in-order", startMode: "manual" });
}

export async function deleteOwnPlan(p: OwnPlan): Promise<void> {
  await saveOwnPlan({ ...p, deletedAtMs: Date.now() });
}
