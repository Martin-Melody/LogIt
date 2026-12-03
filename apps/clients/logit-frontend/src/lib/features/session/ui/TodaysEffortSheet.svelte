<!-- Today's effort from the workout's ⋮ menu (mock-up "How hard was that?", board 8): the rest of the
     workout at a share of its plan. Ticked sets keep what they were; 100% puts the rest back. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { slide } from "svelte/transition";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight } from "@logit/core/domain/units";
  import { todaysEffort } from "@logit/core/domain/lighter";
  import type { StrengthBlockData, WorkoutSession } from "@logit/core/domain/workout";

  const { open, onOpenChange, session, onPick }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    session: WorkoutSession;
    onPick: (pct: number) => void;
  } = $props();

  const EFFORTS = [100, 90, 80, 70];
  const effort = $derived(todaysEffort(session));
  const unit = $derived($profile.weightUnit);

  // Each exercise's next set still to do: its weight, and the plan's when it's lighter.
  const rows = $derived(
    session.blocks
      .filter((b) => b.type === "strength")
      .map((b) => {
        const d = b.data as StrengthBlockData;
        const next = [...d.sets].sort((x, y) => x.orderIndex - y.orderIndex).find((s) => !s.completed && s.setType !== "warmup");
        return { id: b.id, name: d.exerciseName, next };
      }),
  );
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="gap-3.5 bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Today's effort</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">{effort < 100 ? `The rest of this workout at ${effort}%` : "As planned"}</span>
    </div>
    <div class={segmentTrack} role="radiogroup" aria-label="Today's effort">
      {#each EFFORTS as p (p)}
        <button type="button" role="radio" aria-checked={effort === p} class={segment(effort === p)} onclick={() => onPick(p)}>{p}%</button>
      {/each}
    </div>
    <div class="flex flex-col">
      {#each rows as r (r.id)}
        <div class="flex min-h-11 items-center gap-2 border-t border-border text-[15px]">
          <span class="min-w-0 flex-1 truncate">{r.name}</span>
          {#if !r.next}
            <span class="text-sm text-muted-foreground">Done</span>
          {:else if r.next.weight > 0}
            <span class="text-sm tabular-nums {r.next.lighter ? 'text-sky-700 dark:text-sky-300' : 'text-muted-foreground'}">
              {formatWeight(r.next.weight, unit)}{#if r.next.lighter}<span class="ml-1.5 text-xs text-muted-foreground line-through">{formatWeight(r.next.lighter.fromKg, unit)}</span>{/if}
            </span>
          {/if}
        </div>
      {/each}
    </div>
    {#if effort < 100}
      <p class="text-[13px] text-muted-foreground" transition:slide={{ duration: 160 }}>Sets you've ticked stay as they are. Rounded down, and a lighter day won't lower your next plan.</p>
    {/if}
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => onOpenChange(false)}>Done</button>
  </Dialog.Content>
</Dialog.Root>
