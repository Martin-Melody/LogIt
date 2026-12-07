<!-- Try a planner on your last block (B53): what you did, next to what the planner would have planned with the
     same split and sets. It can't show whether you'd have gained more; nothing changes until you install it and
     pick it for a block. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { getWebDeps } from "$lib/deps";
  import { loadExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import { loadSplits } from "$lib/features/plan/splits";
  import { fetchSource, plugins, runPlugin } from "$lib/features/plugins/pluginData.svelte";
  import { loadBlocks } from "$lib/features/blocks/blocks";
  import { pluginsApi } from "@logit/core/api/pluginsApi";
  import TryWeekPlanner from "$lib/features/blocks/TryWeekPlanner.svelte";
  import TrySeasonPlanner from "$lib/features/blocks/TrySeasonPlanner.svelte";
  import { familyLabel } from "@logit/core/plugins/pluginInfo";
  import { setsDone, setsUnder } from "@logit/core/domain/blockCompare";
  import { BLOCK_PLANNERS, blockTitle, templateLabel, templateWeeks, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel, type WeekType } from "@logit/core/domain/weekTypes";
  import type { MuscleGroup } from "@logit/core/domain/exercise";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  const id = $derived(decodeURIComponent(page.params.id!));
  let loading = $state(true);
  let blocks = $state<Mesocycle[]>([]);
  let allBlocks = $state<Mesocycle[]>([]);
  let sessions = $state<WorkoutSession[]>([]);
  let splits = $state<WorkoutSplit[]>([]);
  let musclesOf = $state<(n: string) => MuscleGroup[] | undefined>(() => undefined);
  let blockId = $state("");
  let other = $state("");
  let weeks = $state<(WeekType | null)[]>([]);
  let otherWeeks = $state<(WeekType | null)[]>([]);
  let error = $state<string | null>(null);

  const isBuiltin = $derived(id.startsWith("builtin:"));
  const entry = $derived(plugins.catalog?.find((e) => e.id === id) ?? null);
  const installed = $derived(plugins.get(id));
  const family = $derived(id === "builtin:week" ? "week-planner" : id === "builtin:season" ? "season-planner" : isBuiltin ? "block-planner" : (entry?.family ?? installed?.manifest.family ?? "block-planner"));
  const name = $derived(id === "builtin:week" ? "LogIt's week planner" : id === "builtin:season" ? "LogIt's season planner" : isBuiltin ? templateLabel(id.slice(8)) : entry?.name ?? installed?.manifest.name ?? id);
  // A week or season planner plugin, run in the sandbox like on the phone.
  const run = $derived(isBuiltin ? null : async (input: unknown) => {
    return runPlugin(family, await fetchSource(await manifestOf(id)), input);
  });
  // Installed, else the listed release's manifest (the catalog entry alone has no code link).
  async function manifestOf(pluginId: string): Promise<Parameters<typeof fetchSource>[0]> {
    const m = (plugins.get(pluginId)?.manifest as Parameters<typeof fetchSource>[0] | undefined) ?? (await pluginsApi.listed(pluginId).catch(() => null))?.manifest;
    if (!m) throw new Error("That planner isn't listed any more.");
    return m;
  }

  onMount(async () => {
    const [b, s, sp] = await Promise.all([loadBlocks().catch(() => []), getWebDeps().workoutRepo.listAllSessions().catch(() => []), loadSplits().catch(() => []), plugins.catalog ? null : plugins.loadCatalog(), plugins.installsLoaded ? null : plugins.loadInstalls().catch(() => {})]);
    allBlocks = b;
    blocks = b.filter((x) => x.startedAtMs && (x.endedAtMs != null || x.startedAtMs + x.weeks.length * 7 * 86_400_000 <= Date.now())).sort((x, y) => (y.startedAtMs ?? 0) - (x.startedAtMs ?? 0));
    sessions = s.filter((x) => x.endedAtMs != null); splits = sp;
    const index = await loadExerciseIndex(s);
    musclesOf = (n) => index.get(n)?.primaryMuscles;
    blockId = blocks[0]?.id ?? "";
    loading = false;
  });

  async function weeksFor(planner: string, length: number): Promise<(WeekType | null)[]> {
    if (planner.startsWith("builtin:")) return templateWeeks(planner.slice(8), length, planner === "builtin:when-needed" ? "when-needed" : "planned");
    const out = (await runPlugin("block-planner", await fetchSource(await manifestOf(planner)), { length: length + 1, deload: "planned", preferences: {} })) as { weeks?: (WeekType | null)[] };
    return (out?.weeks ?? []).slice(0, 16);
  }
  const block = $derived(blocks.find((b) => b.id === blockId) ?? null);
  $effect(() => { const b = block, p = id; if (!b || family !== "block-planner") return; error = null; void weeksFor(p, b.weeks.length).then((w) => (weeks = w)).catch((e) => (error = e instanceof Error ? e.message : "It couldn't plan")); });
  $effect(() => { const b = block, p = other; otherWeeks = []; if (!b || !p || family !== "block-planner") return; void weeksFor(p, b.weeks.length).then((w) => (otherWeeks = w)).catch(() => {}); });

  const base = $derived(block ? setsDone(block, sessions, musclesOf) : new Map<MuscleGroup, number>());
  const did = $derived(block ? setsUnder(block.weeks, base) : new Map());
  const would = $derived(setsUnder(weeks, base));
  const would2 = $derived(setsUnder(otherWeeks, base));
  const muscles = $derived([...base.keys()].sort((a, b) => (base.get(b) ?? 0) - (base.get(a) ?? 0)).slice(0, 6));
  const cap = (m: string) => m[0]!.toUpperCase() + m.slice(1);
  const splitName = (b: Mesocycle) => (b.plan.kind === "split" ? splits.find((x) => x.id === (b.plan as { splitId: string }).splitId)?.name : undefined);
  const summary = $derived.by(() => {
    if (!block || !weeks.length) return "";
    const longer = weeks.length - block.weeks.length;
    const a = [...did.values()].flat(), b = [...would.values()].flat();
    const sum = (x: number[]) => x.reduce((n, v) => n + v, 0);
    return `${longer > 0 ? `${longer} ${longer === 1 ? "week" : "weeks"} longer. ` : longer < 0 ? `${-longer} shorter. ` : ""}${sum(b) > sum(a) ? "More sets over the block" : sum(b) < sum(a) ? "Fewer sets over the block" : "The same sets over the block"} (${sum(b)} against your ${sum(a)}).`;
  });
  const others = $derived([...BLOCK_PLANNERS.filter((p) => p.id !== "own").map((p) => ({ value: `builtin:${p.id}`, label: p.label })), ...plugins.installed.filter((p) => p.manifest.family === "block-planner").map((p) => ({ value: p.manifest.id, label: p.manifest.name }))].filter((o) => o.value !== id));
</script>

{#snippet weekTable(title: string, ws: (WeekType | null)[], sets: Map<MuscleGroup, number[]>)}
  <section class="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <h2 class="text-sm font-semibold">{title}</h2>
    <div class="grid gap-1.5" style="grid-template-columns: repeat({Math.max(1, Math.min(ws.length, 8))}, minmax(0, 1fr))">
      {#each ws as w, i (i)}<div class="flex flex-col items-center rounded-lg px-1 py-1.5 {w?.progression === 'pauses' && w.kind !== 'find' ? 'bg-warning/12 text-warning' : 'bg-muted'}"><b class="text-[12px]">W{i + 1}</b><span class="w-full truncate text-center text-[11px]">{weekTypeLabel(w)}</span></div>{/each}
    </div>
    <table class="w-full text-[13px]"><thead><tr class="text-xs text-muted-foreground"><th class="py-1.5 text-left font-medium">Sets a week</th>{#each ws as _w, i (i)}<th class="py-1.5 text-right font-medium">W{i + 1}</th>{/each}</tr></thead>
      <tbody>{#each muscles as m (m)}<tr class="border-t border-border"><td class="py-2">{cap(m)}</td>{#each sets.get(m) ?? [] as v, i (i)}<td class="py-2 text-right tabular-nums {ws[i]?.progression === 'pauses' ? 'text-warning' : ''}">{v}</td>{/each}</tr>{/each}</tbody></table>
  </section>
{/snippet}

<div class="flex flex-col gap-4">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="flex flex-col"><span class="text-xs text-muted-foreground"><a href="/plugins?family={family}" class="hover:text-foreground">Plugins</a> › {name}</span><h1 class="text-[26px] font-bold tracking-tight">{family === "week-planner" ? "Try it on a past week" : family === "season-planner" ? "Try it on a season" : `Try it on your ${block && blocks[0]?.id !== block.id ? "older" : "last"} block`}</h1>
      <span class="text-[13px] text-muted-foreground">{familyLabel(family)} · {isBuiltin ? "LogIt's own, built in" : `by ${entry?.author ?? installed?.manifest.author ?? (id.startsWith("app.getlogit.") ? "LogIt" : "a community author")}${entry ? " · reviewed by LogIt" : ""}`}</span></div>
    <div class="flex gap-2">
      {#if !isBuiltin && !installed && entry}<Button onclick={() => goto(`/plugins?family=${family}`)}>Install on phone and web</Button>{/if}
      {#if isBuiltin && family === "block-planner"}<Button onclick={() => goto(`/plan?tab=next&next=1&planner=${id.slice(8)}`)}>Use for my next block</Button>{/if}
    </div>
  </div>
  {#if loading}
    <Skeleton class="h-80" />
  {:else if family === "week-planner"}
    <TryWeekPlanner {name} {run} blocks={allBlocks} {sessions} {splits} {musclesOf} />
  {:else if family === "season-planner"}
    <TrySeasonPlanner {name} {run} blocks={allBlocks} />
  {:else if !block}
    <p class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">Finish a block and you can try planners on it here.</p>
  {:else}
    {#if error}<p class="text-sm text-destructive">{error}</p>{/if}
    <div class="flex flex-wrap items-start gap-4">
      {@render weekTable(`What you did · ${blockTitle(block, splitName(block))}`, block.weeks, did)}
      {@render weekTable(`What ${name} would have planned`, weeks, would)}
      {#if other && otherWeeks.length}{@render weekTable(`What ${others.find((o) => o.value === other)?.label} would have planned`, otherWeeks, would2)}{/if}
    </div>
    {#if summary}<p class="text-[13px]">{summary}</p>{/if}
    <section class="rounded-[10px] border border-border bg-card px-[18px] py-3"><h2 class="text-sm font-semibold">What this can and can't tell you</h2><p class="text-[13px] text-muted-foreground">It shows what the planner would have done with your own numbers. It can't show whether you'd have gained more; only running a block with it can. Nothing changes until you install it and pick it for a block.</p></section>
    <div class="flex flex-wrap gap-2">
      <div class="w-60"><OptionSelect size="sm" bind:value={blockId} aria-label="Try on an older block" options={blocks.map((b) => ({ value: b.id, label: `Try on ${blockTitle(b, splitName(b))}` }))} /></div>
      <div class="w-60"><OptionSelect size="sm" bind:value={other} aria-label="Compare with another planner" options={[{ value: "", label: "Compare with another planner" }, ...others]} /></div>
    </div>
  {/if}
</div>
