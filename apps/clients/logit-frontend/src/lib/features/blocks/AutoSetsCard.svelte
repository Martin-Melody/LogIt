<!-- Sets changed for this block (B56): you picked "Adjust automatically", so next block's sets changed on their
     own. Each line says why, with Undo; Undo all; change or turn it off. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { X } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import { toast } from "svelte-sonner";
  import { saveBlock } from "./blocksStore";
  import { loadMusclesOf } from "./review";
  import { getSplit } from "$lib/usecases/Splits/getSplit";
  import { placeSetChanges } from "@logit/core/domain/blockReview";
  import { blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import type { MuscleGroup } from "@logit/core/domain/exercise";

  const { block, splitName }: { block: Mesocycle; splitName?: string } = $props();
  const note = $derived(block.setsNote!);
  const label = (m: string) => m[0]!.toUpperCase() + m.slice(1);

  async function keepOnly(rows: NonNullable<Mesocycle["setsNote"]>["rows"]) {
    const split = block.plan.kind === "split" ? await getSplit(block.plan.splitId).catch(() => null) : null;
    const musclesOf = await loadMusclesOf();
    const setChanges = split ? placeSetChanges(split, rows.map((r) => ({ muscle: r.muscle as MuscleGroup, delta: r.to - r.from })), musclesOf) : {};
    await saveBlock({ ...block, setChanges, setsNote: rows.length ? { ...note, rows } : { ...note, rows, dismissed: true } });
  }
  async function undo(m: string) { await keepOnly(note.rows.filter((r) => r.muscle !== m)); toast(`${label(m)} back to ${note.rows.find((r) => r.muscle === m)?.from} a week`); }
  async function undoAll() { await keepOnly([]); toast("Last block's sets, then"); }
  async function dismiss() { await saveBlock({ ...block, setsNote: { ...note, dismissed: true } }); }
</script>

<section class="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5" transition:slide={{ duration: 160 }} aria-label="Sets changed for this block">
  <div class="flex items-start justify-between gap-2">
    <div class="flex flex-col"><b class="text-[15px] font-semibold">Sets changed for this block</b><span class="text-[13px] text-muted-foreground">{blockTitle(block, splitName)} · from your last {note.blocks} {note.blocks === 1 ? "block" : "blocks"} · you picked "Adjust automatically"</span></div>
    <button type="button" class="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground" aria-label="Hide" onclick={dismiss}><X class="size-4" /></button>
  </div>
  {#each note.rows as r (r.muscle)}
    <div class="flex items-start gap-2.5 border-t border-border pt-2">
      <span class="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{r.to > r.from ? "+" : "−"}{Math.abs(r.to - r.from)} {Math.abs(r.to - r.from) === 1 ? "set" : "sets"}</span>
      <span class="flex min-w-0 flex-1 flex-col"><span class="text-[14px] font-medium">{label(r.muscle)}, {r.from} → {r.to} a week</span><span class="text-[13px] text-muted-foreground">{r.why}</span></span>
      <button type="button" class="h-9 shrink-0 rounded-lg border border-border px-3 text-[13px] font-medium" onclick={() => void undo(r.muscle)}>Undo</button>
    </div>
  {/each}
  <div class="grid grid-cols-2 gap-2 pt-1">
    <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={undoAll}>Undo all</button>
    <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={() => goto("/settings/sets")}>Change, or turn off…</button>
  </div>
</section>
