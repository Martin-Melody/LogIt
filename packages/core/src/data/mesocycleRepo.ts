import type { Mesocycle } from "../domain/mesocycle";

/** The lifter's own blocks (training blocks plan). Deleted blocks stay as tombstones (deletedAtMs) until synced. */
export interface MesocycleRepo {
  listAll(): Promise<Mesocycle[]>;
  /** Insert or replace. */
  save(block: Mesocycle): Promise<void>;
  /** Gone for good (after sync, or never synced). */
  remove(id: string): Promise<void>;
}
