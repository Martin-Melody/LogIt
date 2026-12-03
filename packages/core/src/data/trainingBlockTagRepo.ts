import type { TrainingBlockTag } from "../domain/trainingBlockTag";

export interface TrainingBlockTagRepo {
  /** One exercise's tags, and those on every lift. */
  listForExercise(key: string): Promise<TrainingBlockTag[]>;
  /** Every tag (lighter blocks are looked up for each exercise in a plan). */
  listAll?(): Promise<TrainingBlockTag[]>;
  create(tag: TrainingBlockTag): Promise<void>;
  /** Closes an open-ended tag (or otherwise edits one) — same shape as create,
   * just an update rather than an insert. */
  update(tag: TrainingBlockTag): Promise<void>;
  delete(id: string): Promise<void>;
}
