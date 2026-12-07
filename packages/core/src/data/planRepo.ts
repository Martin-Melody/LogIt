import type { CoachProgram } from "../domain/CoachProgram";

/** A lifter's own plan with weeks or per-set cells (docs/plan-editor.md): a program with no coach. A deleted one
 * stays as a tombstone (deletedAtMs) until synced. */
export type OwnPlan = CoachProgram & { deletedAtMs?: number };

export interface PlanRepo {
  listAll(): Promise<OwnPlan[]>;
  /** Insert or replace. */
  save(plan: OwnPlan): Promise<void>;
  /** Gone for good (after sync, or never synced). */
  remove(id: string): Promise<void>;
}
