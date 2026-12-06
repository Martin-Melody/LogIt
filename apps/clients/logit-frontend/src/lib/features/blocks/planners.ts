// Planners on the phone (B28, B29): LogIt's own and installed planner plugins, which run in the sandbox like
// every code plugin. Block planners plan a block's weeks when picked (and when its length changes); week
// planners a week's sets at the week's start (B30); season planners a season's blocks back from its date (B34).
import { listInstalledPluginManifests } from "$lib/plugins/catalog";
import { listSandboxedPlugins, sandboxedCall } from "$lib/plugins/sandboxedPlugin";
import { BLOCK_PLANNERS, templateWeeks, type BlockDeload } from "@logit/core/domain/mesocycle";
import type { WeekType } from "@logit/core/domain/weekTypes";
import type { InstalledPlugin } from "$lib/plugins/types";

export type PrefField = { key: string; label: string; type: string; default?: unknown; min?: number; max?: number; step?: number; unit?: string };
export type PlannerOption = { id: string; label: string; text: string; plugin?: InstalledPlugin; schema?: PrefField[]; defaults?: Record<string, unknown> };
export type PlannerFamily = "block-planner" | "week-planner" | "season-planner";

const LOGIT: Record<Exclude<PlannerFamily, "block-planner">, PlannerOption[]> = {
  "week-planner": [{ id: "logit", label: "Keep each muscle inside its aim", text: "A set or two for a muscle under its aim, one back from one well over" }],
  "season-planner": [{ id: "logit", label: "Build, Strength, Peak", text: "Back from the date: Peak last, Strength before it, Build with what's left" }],
};

export async function listPlanners(family: PlannerFamily = "block-planner"): Promise<{ logit: PlannerOption[]; plugins: PlannerOption[] }> {
  const installed = await listInstalledPluginManifests().catch(() => [] as InstalledPlugin[]);
  const plugins = await listSandboxedPlugins(installed, family, () => true, (p, meta): PlannerOption => ({
    id: `plugin:${p.manifest.id}`, label: (meta.name as string) ?? p.manifest.name, text: (meta.description as string) ?? p.manifest.description ?? "", plugin: p,
    schema: Array.isArray(meta.preferencesSchema) ? (meta.preferencesSchema as PrefField[]) : [], defaults: (meta.defaultPreferences as Record<string, unknown>) ?? {},
  })).catch(() => [] as PlannerOption[]);
  return { logit: family === "block-planner" ? BLOCK_PLANNERS.map((p) => ({ ...p })) : LOGIT[family], plugins };
}

/** An installed planner plugin by id ("plugin:<id>"), or null (removed, turned off, or LogIt's). */
export async function findPlanner(family: PlannerFamily, id: string | undefined): Promise<PlannerOption | null> {
  if (!id?.startsWith("plugin:")) return null;
  return (await listPlanners(family)).plugins.find((p) => p.id === id) ?? null;
}

/** Call a week or season planner plugin with its preferences; null when it fails (LogIt plans instead). */
export async function runPlanner(p: PlannerOption, method: "planWeek" | "planSeason", input: Record<string, unknown>, prefs: Record<string, unknown> = {}): Promise<unknown> {
  if (!p.plugin) return null;
  return sandboxedCall<unknown>(p.plugin, method)({ ...input, preferences: { ...p.defaults, ...prefs } }).catch(() => null);
}

/** The weeks a planner plans for this length. */
export async function planWeeksWith(p: PlannerOption, length: number, deload: BlockDeload, prefs: Record<string, unknown> = {}): Promise<{ weeks: (WeekType | null)[]; reasoning?: string }> {
  if (!p.plugin) return { weeks: templateWeeks(p.id, length, deload) };
  const out = await sandboxedCall<{ weeks?: (WeekType | null)[]; reasoning?: string }>(p.plugin, "planWeeks")({ length, deload, preferences: { ...p.defaults, ...prefs } });
  const weeks = (out?.weeks ?? []).slice(0, 16).map((w) => (w && typeof w === "object" && typeof w.kind === "string" ? w : null));
  return { weeks: weeks.length ? weeks : templateWeeks("build-deload", length, deload), reasoning: out?.reasoning };
}
