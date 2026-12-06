<!-- Try a season planner (B53, decision 18): on one of your seasons, or a 16-week one from next Monday when you
     have none. Its Build, Strength, Peak and Meet week next to yours and LogIt's. Nothing is saved. -->
<script lang="ts">
  import OptionSelect from "$lib/components/option-select.svelte";
  import { mondayOf, nextMonday, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { PART_LABEL, fitSeason, seasonFromPlugin, seasonIds, seasonPlannerInput, seasonView, type SeasonAim, type SeasonPart } from "@logit/core/domain/season";

  const WEEK = 7 * 86_400_000;
  const ORDER: SeasonPart[] = ["build", "strength", "peak", "meet"];

  const { name, run, blocks }: { name: string; run: ((input: unknown) => Promise<unknown>) | null; blocks: Mesocycle[] } = $props();

  type Pick = { id: string; label: string; total: number; fromMs: number; dateMs: number; aim: SeasonAim; yours: Record<SeasonPart, number> | null };
  const seasons = $derived.by<Pick[]>(() => {
    const now = Date.now();
    const mine = seasonIds(blocks).flatMap((id) => {
      const v = seasonView(blocks, id, now);
      if (!v || !v.parts.length) return [];
      const yours = Object.fromEntries(ORDER.map((p) => [p, v.parts.filter((x) => x.part === p).reduce((n, x) => n + x.weeks, 0)])) as Record<SeasonPart, number>;
      return [{ id, label: v.name, total: v.of, fromMs: v.parts[0]!.from, dateMs: v.dateMs, aim: v.aim, yours }];
    });
    const from = nextMonday(now);
    return [...mine, { id: "new", label: "A 16-week season from next Monday", total: 16, fromMs: from, dateMs: mondayOf(from + 15 * WEEK + WEEK / 14) + 5 * 86_400_000, aim: { kind: "date" }, yours: null }];
  });
  let pick = $state("");
  $effect(() => { if (!pick && seasons[0]) pick = seasons[0].id; });
  const s = $derived(seasons.find((x) => x.id === pick) ?? null);
  const logit = $derived(s ? fitSeason(s.total) : null);
  let theirs = $state<{ parts: Record<SeasonPart, number>; reasoning?: string } | null | "failed">(null);
  $effect(() => {
    const x = s;
    theirs = null;
    if (!run || !x) return;
    void run({ ...seasonPlannerInput(x.total, x.aim, x.fromMs, x.dateMs), preferences: {} })
      .then((out) => (theirs = seasonFromPlugin(out, x.total) ?? "failed"))
      .catch(() => (theirs = "failed"));
  });
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
</script>

{#snippet row(title: string, parts: Record<SeasonPart, number> | null, note?: string)}
  <div class="flex flex-col gap-1.5">
    <span class="text-[13px] font-semibold">{title}</span>
    {#if parts}
      <div class="flex h-10 gap-1 overflow-hidden rounded-lg">
        {#each ORDER.filter((p) => parts[p] > 0) as p (p)}
          <div class="flex min-w-0 flex-col justify-center px-2 {p === 'peak' || p === 'meet' ? 'bg-warning/15 text-warning' : p === 'strength' ? 'bg-primary/15' : 'bg-muted'}" style="flex: {parts[p]} 1 0">
            <b class="truncate text-[12px]">{PART_LABEL[p]}</b><span class="text-[11px]">{parts[p]} {parts[p] === 1 ? "week" : "weeks"}</span>
          </div>
        {/each}
      </div>
    {/if}
    {#if note}<span class="text-xs text-muted-foreground">{note}</span>{/if}
  </div>
{/snippet}

{#if s}
  <div class="w-72"><OptionSelect size="sm" bind:value={pick} aria-label="Season to try it on" options={seasons.map((x) => ({ value: x.id, label: x.label }))} /></div>
  <section class="flex flex-col gap-4 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <h2 class="text-sm font-semibold">{s.total} weeks, {fmt(s.fromMs)} to {fmt(s.dateMs)}</h2>
    {#if s.yours}{@render row("Yours", s.yours)}{/if}
    {#if run}
      {@render row(`What ${name} would plan`, theirs && theirs !== "failed" ? theirs.parts : null,
        theirs === "failed" ? "It didn't give an answer that fits these weeks, so LogIt's plan would be used." : theirs == null ? "Planning…" : theirs.reasoning)}
    {/if}
    {@render row("LogIt's season planner", logit, logit ? undefined : "Under 3 weeks is too short for a season.")}
  </section>
  <p class="text-xs text-muted-foreground">Only the lengths are compared here; the weeks inside each part show when you plan a season with it.</p>
{/if}
