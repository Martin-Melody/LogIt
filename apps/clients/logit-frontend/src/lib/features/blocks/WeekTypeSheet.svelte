<!-- What a week does (B5): pick its type. "Find your weights" only for week 1; "Your own" opens B23. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { ChevronRight } from "lucide-svelte";
  import { WEEK_TYPES, type WeekKind, type WeekType } from "@logit/core/domain/weekTypes";
  import OwnWeekSheet from "./OwnWeekSheet.svelte";

  const { open, onOpenChange, week, value, subtitle, onpick }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    week: number;
    value: WeekType | null;
    /** "Build and deload · Mon 28 Dec to Sun 3 Jan" */
    subtitle: string;
    onpick: (t: WeekType | null) => void;
  } = $props();

  type Built = Exclude<WeekKind, "own">;
  const kinds = $derived<Built[]>(week === 1 ? ["normal", "intro", "heavy", "test", "deload", "find"] : ["normal", "intro", "heavy", "test", "deload"]);
  let picked = $state<WeekType | null>(null);
  let own = $state(false);
  $effect(() => { if (open) picked = value; });
  const kindOf = $derived(picked?.kind ?? "normal");
  const typeOf = (k: Built): WeekType | null => {
    if (k === "normal") return null;
    const { label: _l, text: _t, ...t } = WEEK_TYPES[k];
    return t;
  };
  function done() { onpick(picked); onOpenChange(false); }
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Week {week}</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">{subtitle}</span>
    </div>
    <div class="flex flex-col" role="radiogroup" aria-label="What week {week} does">
      {#each kinds as k (k)}
        <button type="button" role="radio" aria-checked={kindOf === k} class="flex min-h-14 items-center gap-3 border-t border-border py-2.5 text-left first:border-t-0" onclick={() => (picked = typeOf(k))}>
          <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {kindOf === k ? 'border-primary' : 'border-input'}">{#if kindOf === k}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-1 flex-col">
            <span class="flex items-center gap-2 text-[15px] font-medium">{WEEK_TYPES[k].label}{#if WEEK_TYPES[k].progression === "pauses"}<span class="rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning">Pauses</span>{/if}</span>
            <span class="text-[13px] text-muted-foreground">{WEEK_TYPES[k].text}</span>
          </span>
        </button>
      {/each}
      <button type="button" role="radio" aria-checked={kindOf === "own"} class="flex min-h-14 items-center gap-3 border-t border-border py-2.5 text-left" onclick={() => (own = true)}>
        <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {kindOf === 'own' ? 'border-primary' : 'border-input'}">{#if kindOf === "own"}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
        <span class="flex flex-1 flex-col">
          <span class="text-[15px] font-medium">{kindOf === "own" && picked?.name ? `Your own: ${picked.name}` : "Your own"}</span>
          <span class="text-[13px] text-muted-foreground">Sets, load, reps, which lifts, after it: you choose</span>
        </span>
        <ChevronRight class="size-4 text-muted-foreground" />
      </button>
    </div>
    {#if week !== 1}<p class="text-[13px] text-muted-foreground">Find your weights is offered for week 1 only.</p>{/if}
    <button type="button" class="mt-2 h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={done}>Done</button>
  </Dialog.Content>
</Dialog.Root>

<OwnWeekSheet bind:open={own} {week} value={picked?.kind === "own" ? picked : null} onsave={(t) => { picked = t; }} />
