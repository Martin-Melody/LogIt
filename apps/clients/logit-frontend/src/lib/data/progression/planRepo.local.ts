import { browser } from "$app/environment";
import type { OwnPlan, PlanRepo } from "@logit/core/data/planRepo";

const KEY = "logit:plans:v1"; // Record<id, OwnPlan>

function read(): Record<string, OwnPlan> {
  if (!browser) throw new Error("localStorage repo cannot be used during SSR.");
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, OwnPlan>; } catch { return {}; }
}

export function createLocalPlanRepo(): PlanRepo {
  return {
    async listAll() { return Object.values(read()).sort((a, b) => a.createdAtMs - b.createdAtMs); },
    async save(plan) { const m = read(); m[plan.id] = plan; localStorage.setItem(KEY, JSON.stringify(m)); },
    async remove(id) { const m = read(); delete m[id]; localStorage.setItem(KEY, JSON.stringify(m)); },
  };
}
