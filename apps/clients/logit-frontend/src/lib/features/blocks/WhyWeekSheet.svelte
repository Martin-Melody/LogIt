<!-- Why is this a deload week? (B24): what the week changes, why the planner put it there, and a way out
     ("Make it a normal week"). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { toast } from "svelte-sonner";
  import { saveBlock } from "./blocksStore";
  import { blockTitle, setBlockWeek, templateLabel, type BlockToday } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel, weekTypeText } from "@logit/core/domain/weekTypes";

  let { open = $bindable(false), today, splitName }: { open: boolean; today: BlockToday; splitName?: string } = $props();

  const t = $derived(today.type);
  const label = $derived(weekTypeLabel(t));
  const article = $derived("AEIOU".includes(label[0] ?? "") ? "an" : "a");
  const sets = $derived(!t ? "Same" : t.setsTimes === 0.5 ? "Half" : t.setsTimes && t.setsTimes !== 1 ? `× ${t.setsTimes}` : t.setsDelta ? `${t.setsDelta > 0 ? "+" : ""}${t.setsDelta}` : "Same");
  const weights = $derived(!t ? "Same" : t.pctOfMax ? `${t.pctOfMax}% of max` : t.rpe ? `RPE ${t.rpe[0]}–${t.rpe[1]}` : t.loadPct ? `${t.loadPct > 0 ? "+" : ""}${t.loadPct}%` : "Same");
  const after = $derived(t?.progression === "pauses" ? "Carry on from before" : "Carry on");
  const planner = $derived(today.block.planner.id);
  const pinned = $derived((today.block.pinnedWeeks ?? []).includes(today.number));
  const reason = $derived(pinned ? "You set this week yourself." :
    t?.kind === "deload" ? `Your block's planner, ${templateLabel(planner)}, puts an easier week last${planner === "strength" ? ", after the heavy week" : `, after ${today.of - 1} building weeks`}.` :
    t?.kind === "heavy" ? "The Strength planner puts a heavy week just before the deload." :
    t?.kind === "find" ? "Find weights first starts with a week to work up to the weights that fit." :
    `Your block's planner, ${templateLabel(planner)}, planned this week.`);

  async function normal() {
    await saveBlock(setBlockWeek(today.block, today.number, null, Date.now()));
    toast(`Week ${today.number} is a normal week now`);
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-4 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-1">
      <span class="flex items-center gap-2 text-[13px] text-muted-foreground"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {t?.progression === 'pauses' ? 'bg-warning/15 text-warning' : 'bg-muted text-foreground'}">{label}</span>Week {today.number} of {today.of} · {blockTitle(today.block, splitName)}</span>
      <Dialog.Title class="text-lg font-semibold">Why is this {article} {label.toLowerCase()} week?</Dialog.Title>
    </div>
    <div class="grid grid-cols-3 gap-2">
      {#each [["Sets", sets], ["Weights", weights], ["After it", after]] as [k, v] (k)}
        <div class="flex flex-col gap-0.5 rounded-xl bg-muted/60 p-2.5"><span class="text-[12px] text-muted-foreground">{k}</span><b class="text-[15px] font-semibold">{v}</b></div>
      {/each}
    </div>
    <ol class="flex list-decimal flex-col gap-2 pl-5 text-[14px]">
      <li>{reason}</li>
      {#if t}<li>{weekTypeText(t).replace(/^./, (c) => c.toUpperCase())}.</li>{/if}
      {#if t?.progression === "pauses"}<li>These workouts don't count as a step back, and the next block plans from the week before this one.</li>{/if}
    </ol>
    {#if t}
      <div class="flex flex-col gap-1.5">
        <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={normal}>Make it a normal week</button>
        <p class="text-[13px] text-muted-foreground">Then the block has no {label.toLowerCase()} week this time. Your weights carry on as normal.</p>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>
