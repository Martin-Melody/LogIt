import { browser } from "$app/environment";
import type { MesocycleRepo } from "@logit/core/data/mesocycleRepo";
import type { Mesocycle } from "@logit/core/domain/mesocycle";

const KEY = "logit:blocks:v1"; // Record<id, Mesocycle>

function read(): Record<string, Mesocycle> {
  if (!browser) throw new Error("localStorage repo cannot be used during SSR.");
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Mesocycle>; } catch { return {}; }
}

export function createLocalMesocycleRepo(): MesocycleRepo {
  return {
    async listAll() { return Object.values(read()).sort((a, b) => a.createdAtMs - b.createdAtMs); },
    async save(block) { const m = read(); m[block.id] = block; localStorage.setItem(KEY, JSON.stringify(m)); },
    async remove(id) { const m = read(); delete m[id]; localStorage.setItem(KEY, JSON.stringify(m)); },
  };
}
