<!-- A coach's suggested change to one cell of your plan (canvas "One plan editor", board Pro-PhoneSuggest): yours now
     next to theirs, with their note. Nothing changes until you use it. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import type { PlanSuggestion } from "@logit/core/api/planApi";

  const { open, onOpenChange, suggestion, exercise, yours, theirs, onanswer }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    suggestion: PlanSuggestion;
    exercise: string;
    /** Your cell now, as text. */
    yours: string;
    /** The suggestion in this lifter's words and unit. */
    theirs: string;
    onanswer: (accept: boolean) => void;
  } = $props();
  const first = $derived(suggestion.coachName.split(" ")[0] || "Your coach");
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-3.5 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex items-center gap-2.5">
      <span class="flex size-8 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground" aria-hidden="true">{first.slice(0, 1)}</span>
      <div class="flex flex-col">
        <Dialog.Title class="text-base font-semibold">{first} suggests a change</Dialog.Title>
        <span class="text-[13px] text-muted-foreground">{exercise} · week {suggestion.week}</span>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div class="rounded-[10px] border border-border px-3 py-2.5"><span class="block text-xs text-muted-foreground">Yours now</span><span class="mt-1 block text-[15px] font-semibold tabular-nums text-info">{yours || "—"}</span></div>
      <div class="rounded-[10px] border border-info px-3 py-2.5"><span class="block text-xs text-muted-foreground">{first}'s</span><span class="mt-1 block text-[15px] font-semibold tabular-nums">{theirs}</span></div>
    </div>
    {#if suggestion.note}<p class="rounded-[10px] bg-muted/60 px-3 py-2.5 text-sm leading-relaxed">“{suggestion.note}”</p>{/if}
    <div class="flex gap-2">
      <button type="button" class="h-11 flex-1 rounded-lg border border-border text-sm font-medium" onclick={() => { onanswer(false); onOpenChange(false); }}>Not this one</button>
      <button type="button" class="h-11 flex-[1.3] rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { onanswer(true); onOpenChange(false); }}>Use {first}'s</button>
    </div>
  </Dialog.Content>
</Dialog.Root>
