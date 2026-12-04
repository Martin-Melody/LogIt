<!-- Manage a paused block (B26): it's offered back when the coach's program ends, or end it now. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { toast } from "svelte-sonner";
  import { saveBlock } from "./blocksStore";
  import { endBlock, type Mesocycle } from "@logit/core/domain/mesocycle";

  let { open = $bindable(false), block, week, coachName, title }: { open: boolean; block: Mesocycle; week: number; coachName: string; title: string } = $props();
  let choice = $state<"keep" | "end">("keep");
  $effect(() => { if (open) choice = "keep"; });
  const since = $derived(block.pausedAtMs ? new Date(block.pausedAtMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "");

  async function done() {
    if (choice === "end") { await saveBlock(endBlock(block, Date.now())); toast(`${title} ended. It's in Progress › Blocks.`); }
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="gap-4 bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Your {title}</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">Paused at week {week} of {block.weeks.length}{since ? ` since ${since}` : ""}, while {coachName}'s program runs.</span>
    </div>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label="Your block">
      {#each [["keep", "Offer it back when the program ends", `Week ${week}, planned from your numbers then`], ["end", "End it now", "It moves to Progress › Blocks with what you did"]] as [v, l, d] (v)}
        <button type="button" role="radio" aria-checked={choice === v} class="flex items-start gap-3 rounded-xl border p-3 text-left {choice === v ? 'border-foreground' : 'border-border'}" onclick={() => (choice = v as "keep" | "end")}>
          <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {choice === v ? 'border-primary' : 'border-input'}">{#if choice === v}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{l}</b><span class="text-[13px] text-muted-foreground">{d}</span></span>
        </button>
      {/each}
    </div>
    <p class="text-[13px] text-muted-foreground">{coachName} sees your workouts, not this block's settings, and can't change it.</p>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={done}>Done</button>
  </Dialog.Content>
</Dialog.Root>
