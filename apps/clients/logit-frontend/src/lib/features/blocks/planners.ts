// Block planners on the phone (B28, B29): LogIt's own (core BLOCK_PLANNERS) and installed block-planner
// plugins, which run in the sandbox like every code plugin. A plugin's weeks are planned when it's picked
// (and when the block's length changes); they're then the block's weeks like any other.
import { listInstalledPluginManifests } from "$lib/plugins/catalog";
import { listSandboxedPlugins, sandboxedCall } from "$lib/plugins/sandboxedPlugin";
import { BLOCK_PLANNERS, templateWeeks, type BlockDeload } from "@logit/core/domain/mesocycle";
import type { WeekType } from "@logit/core/domain/weekTypes";
import type { InstalledPlugin } from "$lib/plugins/types";

export type PrefField = { key: string; label: string; type: string; default?: unknown; min?: number; max?: number; step?: number; unit?: string };
export type PlannerOption = { id: string; label: string; text: string; plugin?: InstalledPlugin; schema?: PrefField[]; defaults?: Record<string, unknown> };

export async function listPlanners(): Promise<{ logit: PlannerOption[]; plugins: PlannerOption[] }> {
  const installed = await listInstalledPluginManifests().catch(() => [] as InstalledPlugin[]);
  const plugins = await listSandboxedPlugins(installed, "block-planner", () => true, (p, meta): PlannerOption => ({
    id: `plugin:${p.manifest.id}`, label: (meta.name as string) ?? p.manifest.name, text: (meta.description as string) ?? p.manifest.description ?? "", plugin: p,
    schema: Array.isArray(meta.preferencesSchema) ? (meta.preferencesSchema as PrefField[]) : [], defaults: (meta.defaultPreferences as Record<string, unknown>) ?? {},
  })).catch(() => [] as PlannerOption[]);
  return { logit: BLOCK_PLANNERS.map((p) => ({ ...p })), plugins };
}

/** The weeks a planner plans for this length. */
export async function planWeeksWith(p: PlannerOption, length: number, deload: BlockDeload, prefs: Record<string, unknown> = {}): Promise<{ weeks: (WeekType | null)[]; reasoning?: string }> {
  if (!p.plugin) return { weeks: templateWeeks(p.id, length, deload) };
  const out = await sandboxedCall<{ weeks?: (WeekType | null)[]; reasoning?: string }>(p.plugin, "planWeeks")({ length, deload, preferences: { ...p.defaults, ...prefs } });
  const weeks = (out?.weeks ?? []).slice(0, 16).map((w) => (w && typeof w === "object" && typeof w.kind === "string" ? w : null));
  return { weeks: weeks.length ? weeks : templateWeeks("build-deload", length, deload), reasoning: out?.reasoning };
}
