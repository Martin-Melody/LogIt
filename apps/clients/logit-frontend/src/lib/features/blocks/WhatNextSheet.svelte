<!-- What next, at a block's end (B11): run it again, change the split first, or no more blocks for now. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { saveBlock } from "./blocksStore";
  import { getSetsSettings } from "./trainingPrefs";
  import { nextRound, type BlockReview } from "./review";
  import { endBlock, nextMonday } from "@logit/core/domain/mesocycle";

  let { open = $bindable(false), review }: { open: boolean; review: BlockReview } = $props();
  let pick = $state<"again" | "split" | "none">("again");
  const monday = $derived(new Date(nextMonday(Date.now())).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }));
  const weeks = $derived(review.block.weeks.length);

  async function go() {
    const b = review.block, now = Date.now();
    if (b.endedAtMs == null) await saveBlock(endBlock(b, now));
    if (pick === "again") {
      const next = nextRound(review, now, getSetsSettings().mode === "auto");
      await saveBlock(next);
      toast.success(`Round ${next.round} starts ${monday}`);
      open = false;
      void goto("/");
    } else if (pick === "split") {
      open = false;
      void goto(b.plan.kind === "split" ? `/splits/${b.plan.splitId}` : "/splits");
    } else {
      toast("No block for now. Your split carries on week to week.");
      open = false;
      void goto("/");
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="gap-4 bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5"><Dialog.Title class="text-lg font-semibold">What next?</Dialog.Title><span class="text-[13px] text-muted-foreground">Your split keeps its days either way.</span></div>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label="What next">
      {#each [["again", "Run it again", `Same split, same ${weeks} weeks. Weights plan from today's numbers.`], ["split", "Change the split first", "Swap exercises or days, then set up the next block."], ["none", "No more blocks for now", "Train your split week to week, as before."]] as [v, l, d] (v)}
        <button type="button" role="radio" aria-checked={pick === v} class="flex items-start gap-3 rounded-xl border p-3 text-left {pick === v ? 'border-foreground' : 'border-border'}" onclick={() => (pick = v as typeof pick)}>
          <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {pick === v ? 'border-primary' : 'border-input'}">{#if pick === v}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{l}</b><span class="text-[13px] text-muted-foreground">{d}</span></span>
        </button>
      {/each}
    </div>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={go}>{pick === "again" ? `Start ${monday}` : pick === "split" ? "Open the split" : "Done"}</button>
  </Dialog.Content>
</Dialog.Root>
