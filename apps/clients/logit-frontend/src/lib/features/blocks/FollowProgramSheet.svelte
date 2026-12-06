<!-- A multi-week program, followed as your block (B33): its weeks as written, or one week copied into a split. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { toast } from "svelte-sonner";
  import { goto } from "$app/navigation";
  import { followProgramAsBlock, keepProgramAsPlan } from "$lib/features/coaching/keepProgram";
  import { programAsBlock } from "@logit/core/domain/programToSplit";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";

  let { open = $bindable(false), program, from, onchosen }: { open: boolean; program: CoachProgram; from?: string; onchosen?: () => void } = $props();
  const plan = $derived(programAsBlock(program));
  const days = $derived(plan.split.days.filter((d) => !d.rest).length);
  // Each week's first lift, as the board shows it.
  const first = $derived(plan.split.days.flatMap((d) => d.blocks.filter((b) => b.type === "strength").map((b) => ({ d, b })))[0]);
  const line = (w: number) => {
    if (!first) return "";
    const c = plan.cells[`${w}|${first.d.id}|${first.b.id}`];
    const t = (first.b as { targets?: { sets?: number; reps?: number } }).targets;
    return `${(first.b as { exerciseName: string }).exerciseName} ${c?.sets ?? t?.sets ?? 3} × ${c?.reps ?? t?.reps ?? "?"}`;
  };
  // Different sets or reps from week to week, or only some weeks typed (a deload): say which.
  const numbersDiffer = $derived(plan.weeks.some((_, i) => i > 0 && plan.split.days.some((d) => d.blocks.some((b) => {
    // Week 1 is the split itself, so it has no cell of its own.
    const t = (b as { targets?: { sets?: number; reps?: number } }).targets;
    const a = plan.cells[`1|${d.id}|${b.id}`] ?? t, c = plan.cells[`${i + 1}|${d.id}|${b.id}`] ?? t;
    return a?.sets !== c?.sets || a?.reps !== c?.reps;
  }))));
  const typed = $derived(plan.weeks.flatMap((t, i) => (t ? [`week ${i + 1} (${weekTypeLabel(t).toLowerCase()})`] : [])));
  let busy = $state(false);
  async function follow() {
    busy = true;
    try { toast(`${await followProgramAsBlock(program)} is your block now, from this week`); open = false; onchosen?.(); void goto("/blocks"); }
    catch { toast.error("Couldn't set it up"); } finally { busy = false; }
  }
  async function oneWeek() {
    busy = true;
    try { toast(`${await keepProgramAsPlan(program)} is your plan now`); open = false; onchosen?.(); } finally { busy = false; }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[90svh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col"><Dialog.Title class="text-lg font-semibold">{program.name}</Dialog.Title><span class="text-[13px] text-muted-foreground">{from ? `${from} · ` : ""}{plan.weeks.length} weeks · {days} days</span></div>
    <p class="text-[13px] text-muted-foreground">{numbersDiffer ? "Its weeks are different from each other, so it runs as written instead of wrapping a split." : `The same sets each week apart from ${typed.join(", ")}, so it runs week by week as written.`}</p>
    <ul class="flex flex-col">
      {#each plan.weeks as t, i (i)}
        <li class="flex items-center gap-3 border-t border-border py-2.5"><b class="w-8 text-[15px]">W{i + 1}</b><span class="flex-1 text-[15px]">{line(i + 1)}</span>{#if t}<span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {t.progression === 'pauses' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{weekTypeLabel(t)}</span>{/if}</li>
      {/each}
    </ul>
    <p class="text-[13px] text-muted-foreground">Weights come from your numbers now, not from when it was written.</p>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy} onclick={follow}>Follow it as your block</button>
    <button type="button" class="h-11 rounded-xl border border-border text-sm font-medium" disabled={busy} onclick={oneWeek}>Copy one week into a split instead</button>
  </Dialog.Content>
</Dialog.Root>
