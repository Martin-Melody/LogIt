<!-- Fill the weeks (canvas "One plan editor", board Web-Fill): one choice fills a row's weeks, with weeks 1–4 shown
     before it's done. Cells typed into a week stay typed; 5/3/1 writes its sets into every week. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import { Button } from "$lib/components/ui/button";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";
  import { formatWeight, fromDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { fillWeeks, tableCell, type FillKind } from "@logit/core/domain/planTable";
  import { cellWordsIn } from "@logit/core/domain/planCell";

  let { open = $bindable(false), program, blockId, name, onfill, onplugin }: {
    open?: boolean;
    program: CoachProgram;
    blockId: string;
    name: string;
    onfill: (p: CoachProgram) => void;
    /** A plugin's rule: the progression picker. */
    onplugin: () => void;
  } = $props();

  let kind = $state<FillKind>("linear");
  // The step in their unit (2.5 kg, 5 lb).
  let step = $state(weightUnit() === "lbs" ? "5" : "2.5");
  const stepKg = $derived(Number(step.replace(",", ".")) > 0 ? fromDisplayWeight(Number(step.replace(",", ".")), weightUnit()) : 2.5);
  const result = $derived(fillWeeks(program, blockId, kind, { stepKg }));
  const shown = $derived([1, 2, 3, 4].filter((w) => w <= result.weeks.length).map((w) => ({ w, cell: tableCell(result, blockId, w) })));
  const ruleWords = $derived<Record<FillKind, string>>({ same: "the same every week", linear: `+${formatWeight(stepKg, weightUnit())} a week`, adaptive: "from how their sets go", wave531: "" });
  const OPTIONS: { value: FillKind; title: string; text: string }[] = [
    { value: "same", title: "Same every week", text: "Every week as week 1" },
    { value: "linear", title: "Add weight each week", text: "A rep range goes up a rep at a time first, then the weight" },
    { value: "wave531", title: "5/3/1 wave", text: "65–85%, 70–90%, 75–95%, then a deload; works from 90% of their max" },
    { value: "adaptive", title: "LogIt Adaptive", text: "Works out each client's weight from how their sets went" },
  ];
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-lg">
    <Dialog.Header>
      <Dialog.Title>Fill the weeks for {name}</Dialog.Title>
      <Dialog.Description>From week 1. Weeks you've typed into stay as they are, except with 5/3/1, which writes every week.</Dialog.Description>
    </Dialog.Header>
    <RadioGroup.Root bind:value={kind} aria-label="How the weeks go" class="gap-2">
      {#each OPTIONS as o (o.value)}
        <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[[data-state=checked]]:border-primary">
          <RadioGroup.Item value={o.value} class="mt-0.5" />
          <span class="flex flex-1 flex-col gap-0.5"><span class="text-sm font-medium">{o.title}</span><span class="text-xs text-muted-foreground">{o.text}</span>
            {#if o.value === "linear" && kind === "linear"}
              <span class="mt-1.5 flex items-center gap-1.5 text-[13px]">+<input class="h-8 w-16 rounded-md border border-input bg-background px-2 text-right tabular-nums" inputmode="decimal" aria-label="{weightUnitLabel(weightUnit())} a week" bind:value={step} /> {weightUnitLabel(weightUnit())} a week</span>
            {/if}
          </span>
        </label>
      {/each}
      <button type="button" class="rounded-lg border border-dashed border-input p-3 text-left text-sm font-medium hover:bg-muted/50" onclick={() => { open = false; onplugin(); }}>A plugin's rule…<span class="block text-xs font-normal text-muted-foreground">GZCLP, Texas Method and others you've added</span></button>
    </RadioGroup.Root>
    <div>
      <div class="mb-1.5 text-xs text-muted-foreground">Weeks 1–{shown.length} will read</div>
      <div class="grid gap-1.5" style="grid-template-columns: repeat({shown.length}, minmax(0, 1fr))">
        {#each shown as s (s.w)}
          <div class="rounded-lg border border-border px-2 py-1.5 text-[12px] font-semibold leading-snug tabular-nums {s.w === 1 || s.cell?.typed ? 'text-foreground' : 'text-info'}">
            <span class="mb-0.5 block text-[11px] font-normal text-muted-foreground">Week {s.w}</span>
            {#each !s.cell || s.cell.none ? ["—"] : cellWordsIn(s.cell.sets, weightUnit()) as line, i (i)}<span class="block">{line}</span>{/each}
            {#if s.w > 1 && !s.cell?.typed && ruleWords[kind]}<span class="mt-0.5 block text-[11px] font-normal">{ruleWords[kind]}</span>{/if}
          </div>
        {/each}
      </div>
    </div>
    <Dialog.Footer class="gap-2">
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button onclick={() => { onfill(result); open = false; }}>{result.weeks.length === 2 ? "Fill week 2" : `Fill weeks 2–${result.weeks.length}`}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
