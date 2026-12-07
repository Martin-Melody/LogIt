// A coach and a client's own plans (docs/plan-editor.md): suggestions the client uses or turns down, and a coach's
// change to a client's plan when the client lets them change it.
import { apiClient } from "./client";
import type { OwnPlan } from "../data/planRepo";

export type PlanSuggestion = {
  id: string;
  coachId: string;
  coachName: string;
  planId: string;
  blockId: string;
  week: number;
  /** The cell as the coach typed it: "2x2 @92.5%". */
  text: string;
  note: string | null;
  createdAt: string;
};

export function createPlanApi(api: typeof apiClient = apiClient) {
  return {
    /** Coach: suggest a change to one cell of a client's plan. */
    suggest(clientId: string, s: { planId: string; blockId: string; week: number; text: string; note?: string }): Promise<{ id: string }> {
      return api.fetch(`/coach/clients/${clientId}/plan-suggestions`, { method: "POST", body: JSON.stringify(s) });
    },
    /** Coach: save a client's plan (only when they let you change it). */
    saveClientPlan(clientId: string, p: OwnPlan): Promise<void> {
      const row = { id: p.id, createdAtMs: p.createdAtMs, updatedAtMs: Math.max(Date.now(), p.updatedAtMs + 1), dataJson: JSON.stringify(p), deletedAtMs: null };
      return api.fetch(`/sync/plans?clientId=${clientId}`, { method: "POST", body: JSON.stringify({ plans: [row] }) });
    },
    /** Client: suggestions waiting, newest first. */
    async waiting(): Promise<PlanSuggestion[]> {
      return (await api.fetch<{ suggestions: PlanSuggestion[] }>("/plans/suggestions")).suggestions;
    },
    /** Client: used (the app changes the plan) or turned down. */
    answer(id: string, accept: boolean): Promise<{ status: string }> {
      return api.fetch(`/plans/suggestions/${id}/answer`, { method: "POST", body: JSON.stringify({ accept }) });
    },
  };
}

export const planApi = createPlanApi();
