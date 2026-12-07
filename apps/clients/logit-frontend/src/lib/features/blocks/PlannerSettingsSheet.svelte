<!-- A planner plugin's settings (B29): its choices from the plugin's own schema, and the weeks they plan. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import BlockWeekTiles from "./BlockWeekTiles.svelte";
  import { planWeeksWith, type PlannerOption } from "./planners";
  import type { WeekType } from "@logit/core/domain/weekTypes";

  const { planner, onclose, onuse }: { planner: PlannerOption; onclose: () => void; onuse: (prefs: Record<string, unknown>) => void } = $props();
  let open = $state(true);
  let prefs = $state<Record<string, unknown>>({ ...(planner.defaults ?? {}) });
  let weeks = $state<(WeekType | null)[]>([]);
  let reasoning = $state("");
  // What it would plan: a block planner's weeks. Week and season planners need your week or season to say.
  $effect(() => { if (planner.plugin?.manifest.family === "block-planner") void planWeeksWith(planner, 6, "planned", prefs).then((r) => { weeks = r.weeks; reasoning = r.reasoning ?? ""; }).catch(() => {}); });
  $effect(() => { if (!open) onclose(); });
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="gap-4 bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5"><Dialog.Title class="text-lg font-semibold">{planner.label}</Dialog.Title><span class="text-[13px] text-muted-foreground">{planner.text} · a plugin by {planner.plugin?.manifest.author ?? "its author"}</span></div>
    {#each planner.schema ?? [] as f (f.key)}
      {#if f.type === "number"}
        <div class="flex items-center justify-between gap-3">
          <span class="text-[15px] font-medium">{f.label}</span>
          <div class="flex h-11 items-center rounded-lg border border-input">
            <button type="button" class="h-full w-10 text-lg" aria-label="Less" onclick={() => (prefs = { ...prefs, [f.key]: Math.max(f.min ?? 0, Number(prefs[f.key] ?? f.default ?? 0) - (f.step ?? 1)) })}>−</button>
            <b class="min-w-12 text-center tabular-nums">{prefs[f.key] ?? f.default}{f.unit ? ` ${f.unit}` : ""}</b>
            <button type="button" class="h-full w-10 text-lg" aria-label="More" onclick={() => (prefs = { ...prefs, [f.key]: Math.min(f.max ?? 99, Number(prefs[f.key] ?? f.default ?? 0) + (f.step ?? 1)) })}>+</button>
          </div>
        </div>
      {/if}
    {/each}
    {#if weeks.length}<BlockWeekTiles {weeks} />{/if}
    {#if reasoning}<p class="text-[13px] text-muted-foreground">{reasoning}</p>{/if}
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => onuse(prefs)}>Use {planner.label}</button>
  </Dialog.Content>
</Dialog.Root>
