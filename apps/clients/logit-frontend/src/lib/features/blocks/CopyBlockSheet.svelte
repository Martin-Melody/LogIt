<!-- Copy a shared split with its block (B17): the split and its block, or just the split; start it now, or keep
     it as a draft on the split. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { copySplitToMine, type CopyableSplit } from "$lib/features/social/copyToMine";
  import { saveBlock } from "./blocksStore";
  import { newMesocycle, nextMonday, templateLabel } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";

  let { open = $bindable(false), payload, from }: { open: boolean; payload: CopyableSplit; from: string } = $props();
  let withBlock = $state(true);
  let startNow = $state(false);
  let busy = $state(false);
  const b = $derived(payload.block!);
  const days = $derived(payload.days.filter((d) => !d.rest).length);

  async function copy() {
    if (busy) return;
    busy = true;
    try {
      const split = await copySplitToMine(payload);
      if (withBlock) {
        const now = Date.now();
        const m = { ...newMesocycle({ plan: { kind: "split", splitId: split.id }, template: b.planner, length: b.weeks.length, endsWith: b.endsWith, startAtMs: startNow ? nextMonday(now) : null, nowMs: now }), weeks: b.weeks, ...(b.name ? { name: b.name } : {}) };
        await saveBlock(startNow ? m : { ...m, plannedStartMs: nextMonday(now) });
      }
      toast.success(withBlock ? (startNow ? `${split.name} starts as a block on Monday` : `${split.name} is in your splits, its block saved as a draft`) : `${split.name} is in your splits`);
      open = false;
      void goto(`/splits/${split.id}`);
    } catch {
      toast.error("Couldn't copy this");
    } finally {
      busy = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="gap-4 bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5"><Dialog.Title class="text-lg font-semibold">Copy {payload.name}</Dialog.Title><span class="text-[13px] text-muted-foreground">From {from}. Your copy is yours to change.</span></div>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label="What to copy">
      {#each [[true, "The split and its block", `${days} days, plus ${b.weeks.length} weeks: ${templateLabel(b.planner)}`], [false, "Just the split", "The days and exercises, no weeks"]] as [v, l, d] (String(v))}
        <button type="button" role="radio" aria-checked={withBlock === v} class="flex items-start gap-3 rounded-xl border p-3 text-left {withBlock === v ? 'border-foreground' : 'border-border'}" onclick={() => (withBlock = v as boolean)}>
          <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {withBlock === v ? 'border-primary' : 'border-input'}">{#if withBlock === v}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{l}</b><span class="text-[13px] text-muted-foreground">{d}</span></span>
        </button>
      {/each}
    </div>
    {#if withBlock}
      <label class="flex min-h-12 items-center gap-3">
        <span class="flex flex-1 flex-col"><span class="text-[15px] font-medium">Start it now</span><span class="text-[13px] text-muted-foreground">{startNow ? "Starts Monday" : "Off: saved as a draft on the split"}</span></span>
        <Switch checked={startNow} label="Start it now" onchange={(v) => (startNow = v)} />
      </label>
    {/if}
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy} onclick={copy}>Copy to mine</button>
  </Dialog.Content>
</Dialog.Root>
