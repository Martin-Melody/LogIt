import { apiClient, type ApiFetcher } from "./client";
import type { ProgramWeekMove } from "../domain/programWeekMoves";

/** Wire shape of a coach program row — `dataJson` is a serialised `CoachProgram`
 * (domain/CoachProgram.ts), null on a tombstone. */
export interface RemoteCoachProgram {
  programId: string;
  updatedAtMs: number;
  dataJson: string | null;
  deletedAtMs?: number | null;
  /** When the client tapped Start. See CoachProgram.clientStartedAtMs. */
  startedAtMs?: number | null;
  /** The client's moves and skips of the program's days (JSON list), see programWeekMoves.ts. */
  weekMovesJson?: string | null;
  /** Whose program it is (assigned pull only). See CoachProgram.coachId. */
  coachId?: string | null;
}

/** Coach-side row: same, plus which client it's assigned to (null = template). */
export interface RemoteMyCoachProgram extends RemoteCoachProgram {
  recipientUserId: string | null;
}

export interface UpsertCoachProgramInput {
  programId: string;
  dataJson: string;
  updatedAtMs: number;
  /** Username of the client to assign to. Omit to leave an existing assignment untouched
   * (or to save an unassigned template). Requires an Active coaching relationship. */
  recipientUsername?: string;
  deletedAtMs?: number;
}

/** The same calls as `coachProgramApi`, made with another identity (a sandbox sample client's token). */
export function coachProgramApiFor(api: ApiFetcher) {
  return {
    /** Coach: create/update a program. Studio-tier only (server-enforced). */
    async upsert(input: UpsertCoachProgramInput): Promise<{ id: string; programId: string; updatedAtMs: number }> {
      return api.fetch("/coach/programs", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    /** Coach: list own authored programs. Pass `recipientId` to filter to one client, or
     * `templates: true` for the unassigned template library. */
    async listMine(opts?: { recipientId?: string; templates?: boolean }): Promise<RemoteMyCoachProgram[]> {
      const params = new URLSearchParams();
      if (opts?.recipientId) params.set("recipientId", opts.recipientId);
      if (opts?.templates) params.set("templates", "true");
      const qs = params.toString();
      const { programs } = await api.fetch<{ programs: RemoteMyCoachProgram[] }>(
        `/coach/programs${qs ? `?${qs}` : ""}`,
      );
      return programs;
    },

    /** Client: start an assigned program. The first start wins; the reply carries the
     * start the server kept, which may be an earlier one from another device. */
    async startAssigned(programId: string, startedAtMs: number): Promise<{ startedAtMs: number }> {
      return api.fetch(`/coach/programs/assigned/${encodeURIComponent(programId)}/start`, {
        method: "POST",
        body: JSON.stringify({ startedAtMs }),
      });
    },

    /** Client: save their moves and skips of an assigned program's days (the whole list). */
    async setMoves(programId: string, moves: ProgramWeekMove[]): Promise<{ weekMovesJson: string | null }> {
      return api.fetch(`/coach/programs/assigned/${encodeURIComponent(programId)}/moves`, {
        method: "PUT",
        body: JSON.stringify({ moves }),
      });
    },

    /** Client: incremental pull of programs assigned to the caller (read-only). */
    async pullAssigned(since: number): Promise<RemoteCoachProgram[]> {
      const { programs } = await api.fetch<{ programs: RemoteCoachProgram[] }>(
        `/coach/programs/assigned?since=${since}`,
      );
      return programs;
    },
  };
}

export const coachProgramApi = coachProgramApiFor(apiClient);
