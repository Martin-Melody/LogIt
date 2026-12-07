<!-- Fill the weeks on the phone (canvas "One plan editor", board Phone-Fill): one choice fills a row's weeks, with
     each week's top set shown before it's done. The same choices as the web table. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";
  import { fillWeeks, tableCell, type FillKind } from "@logit/core/domain/planTable";
  import { formatWeight } from "@logit/core/domain/units";
  import { cellWordsIn } from "@logit/core/domain/planCell";
  import { profile } from "$lib/stores/profile.store";

  const { open, onOpenChange, program, blockId, name, onfill }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    program: CoachProgram;
    blockId: string;
    name: string;
    onfill: (p: CoachProgram) => void;
  } = $props();

  let kind = $state<FillKind>("linear");
  const result = $derived(fillWeeks(program, blockId, kind));
  const top = $derived([1, 2, 3, 4].filter((w) => w <= result.weeks.length).map((w) => {
    const c = tableCell(result, blockId, w);
    return { w, text: !c || c.none ? "—" : (cellWordsIn(c.sets, $profile.weightUnit).at(-1) ?? ""), follows: w > 1 && !c?.typed };
  }));
  const OPTIONS = $derived<{ value: FillKind; title: string; text: string }[]>([
    { value: "same", title: "Same every week", text: "Every week as week 1" },
    { value: "linear", title: "Add weight each week", text: `+${formatWeight(2.5, $profile.weightUnit)} a week; a rep range fills first` },
    { value: "wave531", title: "5/3/1 wave", text: "With a deload in week 4" },
    { value: "adaptive", title: "LogIt Adaptive", text: "From how each set went" },
  ]);
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Fill the weeks</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">{name}, from week 1. Weeks you typed stay, except with 5/3/1.</span>
    </div>
    <div class="flex flex-col" role="radiogroup" aria-label="How the weeks go">
      {#each OPTIONS as o (o.value)}
        <button type="button" role="radio" aria-checked={kind === o.value} class="flex min-h-14 items-start gap-3 border-t border-border py-2.5 text-left first:border-t-0" onclick={() => (kind = o.value)}>
          <span class="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 {kind === o.value ? 'border-primary' : 'border-input'}">{#if kind === o.value}<span class="size-2 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><span class="text-[15px] font-medium">{o.title}</span><span class="text-[13px] text-muted-foreground">{o.text}</span></span>
        </button>
      {/each}
    </div>
    <div>
      <p class="mb-1.5 text-xs text-muted-foreground">Last set by week</p>
      <div class="flex gap-1.5">
        {#each top as t (t.w)}
          <div class="flex-1 rounded-lg border border-border px-1 py-2 text-center text-[13px] font-semibold tabular-nums {t.follows ? 'text-info' : ''}"><span class="block text-[11px] font-normal text-muted-foreground">Wk {t.w}</span>{t.text}</div>
        {/each}
      </div>
    </div>
    <div class="flex gap-2 pt-1">
      <button type="button" class="h-11 flex-1 rounded-lg border border-border text-sm font-medium" onclick={() => onOpenChange(false)}>Cancel</button>
      <button type="button" class="h-11 flex-[1.4] rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { onfill(result); onOpenChange(false); }}>{result.weeks.length === 2 ? "Fill week 2" : `Fill weeks 2–${result.weeks.length}`}</button>
    </div>
  </Dialog.Content>
</Dialog.Root>
