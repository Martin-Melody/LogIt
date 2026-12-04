<!-- Time for an easier week? (B12): a block with "deload when needed" asks when two main lifts stop, or after
     six weeks. Make next week a deload, or Not yet (asks again in a week). -->
<script lang="ts">
  import { slide } from "svelte/transition";
  import { toast } from "svelte-sonner";
  import { saveBlock } from "./blocksStore";
  import { deloadNextWeek, type BlockToday } from "@logit/core/domain/mesocycle";

  const { t, proposal }: { t: BlockToday; proposal: { reason: string; lifts: { name: string; status: "Flat" | "Down"; detail: string }[] } } = $props();
  const WEEK = 7 * 86_400_000;
  async function yes() { await saveBlock(deloadNextWeek(t.block, t.number, Date.now())); toast.success("Next week is a deload: half the sets, same weights"); }
  async function notYet() { await saveBlock({ ...t.block, deloadSnoozedUntil: Date.now() + WEEK }); toast("Asks again in a week"); }
</script>

<section class="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5" transition:slide={{ duration: 160 }} aria-label="Time for an easier week?" data-testid="deload-proposal">
  <div class="flex flex-col gap-0.5"><b class="text-[15px] font-semibold">Time for an easier week?</b><span class="text-[13px] text-muted-foreground">{proposal.reason}</span></div>
  {#each proposal.lifts as l (l.name)}
    <div class="flex items-center justify-between gap-2 border-t border-border pt-2 text-[14px]">
      <span>{l.name}</span>
      <span class="flex items-center gap-2 text-[13px] text-muted-foreground">{l.detail}<span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {l.status === 'Down' ? 'bg-warning/15 text-warning' : 'bg-muted text-foreground'}">{l.status}</span></span>
    </div>
  {/each}
  <div class="flex gap-2 pt-1">
    <button type="button" class="h-11 flex-1 rounded-[10px] bg-primary text-sm font-semibold text-primary-foreground" onclick={yes}>Make next week a deload</button>
    <button type="button" class="h-11 shrink-0 rounded-[10px] border border-border px-4 text-sm font-medium" onclick={notYet}>Not yet</button>
  </div>
  <p class="text-[13px] text-muted-foreground">Not yet asks again in a week. A deload: half the sets, same weights.</p>
</section>
