import { getCoachProgramRepo } from "$lib/data/repoProvider";
import { pushProgramMoves } from "$lib/sync/syncService";
import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
import type { CoachProgram } from "@logit/core/domain/CoachProgram";
import { setDayMove } from "@logit/core/domain/programWeekMoves";

/**
 * The client moves or skips one day of their coach's program for one program week (`to` a weekday, null =
 * skip, undefined = put it back). Saved on the phone first so it works offline, then sent (queued if offline).
 * Returns the program as it was before, for Undo.
 */
export async function moveAssignedProgramDay(programId: string, week: number, dayId: string, to: number | null | undefined): Promise<CoachProgram | null> {
  const repo = getCoachProgramRepo();
  const program = await repo.getAssignedProgram(programId);
  if (!program) return null;
  const moves = setDayMove(program, week, dayId, to);
  await repo.upsertFromRemote({ ...program, clientWeekMoves: moves.length ? moves : undefined });
  pushProgramMoves(programId, moves);
  await assignedPrograms.refresh();
  return program;
}
