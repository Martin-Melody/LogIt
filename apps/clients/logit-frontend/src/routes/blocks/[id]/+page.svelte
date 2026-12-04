<!-- A block so far (B25), or how it went once it's done: each week's workouts, the main lifts from the first
     two weeks to the last two (deloads left out), and the next step. -->
<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { page } from "$app/state";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight } from "@logit/core/domain/units";
  import BlockWeekTiles from "$lib/features/blocks/BlockWeekTiles.svelte";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { getSplit } from "$lib/usecases/Splits/getSplit";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blockToday, blockTitle } from "@logit/core/domain/mesocycle";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { Trophy } from "lucide-svelte";
  import WhatNextSheet from "$lib/features/blocks/WhatNextSheet.svelte";
  import { loadReview, nextRound, type BlockReview } from "$lib/features/blocks/review";
  import { getSetsSettings } from "$lib/features/blocks/trainingPrefs";
  import { saveBlock } from "$lib/features/blocks/blocksStore";
  import { endBlock, nextMonday } from "@logit/core/domain/mesocycle";
  import { LOW_WEEKLY_SETS } from "@logit/core/domain/splitVolume";

  let sessions = $state<WorkoutSession[]>([]);
  let split = $state<WorkoutSplit | null>(null);
  let loading = $state(true);
  const block = $derived($blocks.find((b) => b.id === page.params.id) ?? null);

  onMount(async () => {
    await loadBlocks();
    sessions = await listRecentSessions(300).catch(() => []);
    loading = false;
  });
  $effect(() => {
    const p = block?.plan;
    if (p?.kind === "split") void getSplit(p.splitId).then((s) => (split = s)).catch(() => {});
  });

  const today = $derived(block ? blockToday(block, Date.now(), split, sessions) : null);
  const so = $derived(block ? blockSoFar(block, sessions) : null);
  const title = $derived(block ? blockTitle(block, split?.name) : "Block");
  const over = $derived(today?.status === "done" || today?.status === "ended");
  const weeksDone = $derived(!today ? 0 : over ? block!.weeks.length : today.number - 1);
  const unit = $derived($profile.weightUnit);
  const fmtKg = (kg: number) => formatWeight(kg, unit);
  // B10: at the end, the review (records, muscles short of sets) and what next.
  let review = $state<BlockReview | null>(null);
  let choices = $state(false);
  $effect(() => { if (over && block && !review) void loadReview(block.id).then((r) => (review = r)); });
  const fewer = $derived(review ? review.worked.filter((w) => w.verdict === "fewer-than-worked" || w.now.sets < LOW_WEEKLY_SETS) : []);
  const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  async function again() {
    if (!review) return;
    const now = Date.now();
    if (review.block.endedAtMs == null) await saveBlock(endBlock(review.block, now));
    const next = nextRound(review, now, getSetsSettings().mode === "auto");
    await saveBlock(next);
    toast.success(`Round ${next.round} starts ${new Date(nextMonday(now)).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}`);
    void goto("/");
  }
  const short = $derived(so ? so.workouts.slice(0, weeksDone).findIndex((n, i) => i > 0 && n < Math.max(...so.workouts.slice(0, weeksDone))) : -1);
</script>

<div class="flex min-h-dvh flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/")} />
    <div class="flex min-w-0 flex-col">
      <h1 class="page-title truncate">{title}</h1>
      {#if today}<span class="text-xs text-muted-foreground">{over ? `${split?.name ? `${split.name} · ` : ""}${fmtDay(block!.startedAtMs!)} to ${fmtDay(block!.startedAtMs! + block!.weeks.length * 7 * 86_400_000 - 86_400_000)}` : `Week ${today.number} of ${today.of} · so far`}</span>{/if}
    </div>
  </PageHeader>

  {#if loading && !block}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if !block || !so || !today}
    <p class="px-4 py-6 text-sm text-muted-foreground">This block isn't here any more.</p>
  {:else}
    <div class="flex flex-col gap-5 px-4 pt-3">
      {#if over}<div class="flex flex-col"><h2 class="text-xl font-bold">Your block is done</h2><span class="text-[13px] text-muted-foreground">{block.weeks.length} weeks · {so.sessions} workouts</span></div>{/if}
      <BlockWeekTiles weeks={block.weeks} current={over ? null : today.number} done={weeksDone}
        notes={block.weeks.map((w, i) => (i < weeksDone || (!over && i === today.number - 1) ? `${so.workouts[i]} ${so.workouts[i] === 1 ? "workout" : "workouts"}` : undefined))} />

      <section class="flex flex-col gap-1">
        <h2 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Estimated max, first weeks against {over ? "the last" : "now"}</h2>
        {#if so.lifts.length}
          <table class="w-full text-[14px]">
            <thead><tr class="text-left text-[12px] text-muted-foreground"><th class="py-1.5 font-medium">Lift</th><th class="py-1.5 text-right font-medium">Start</th><th class="py-1.5 text-right font-medium">{over ? "End" : "Now"}</th><th></th></tr></thead>
            <tbody>
              {#each so.lifts as l (l.name)}
                <tr class="border-t border-border">
                  <td class="py-2.5">{l.name}</td>
                  <td class="py-2.5 text-right text-muted-foreground tabular-nums">{fmtKg(l.startKg)}</td>
                  <td class="py-2.5 text-right font-semibold tabular-nums">{fmtKg(l.nowKg)}</td>
                  <td class="py-2.5 pl-2 text-right"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {l.changeKg > 0 ? 'bg-muted' : 'border border-input text-muted-foreground'}">{l.changeKg > 0 ? `+${fmtKg(l.changeKg)}` : l.changeKg < 0 ? `−${fmtKg(-l.changeKg)}` : "Same"}</span></td>
                </tr>
              {/each}
            </tbody>
          </table>
          <p class="pt-1 text-[13px] text-muted-foreground">Deload and other easier weeks aren't counted: they're easy on purpose.</p>
        {:else}
          <p class="text-[14px] text-muted-foreground">Two weeks of workouts and this shows how your main lifts are moving.</p>
        {/if}
      </section>

      {#if short > 0 && !over}
        <p class="text-[14px] text-muted-foreground">Week {short + 1} had fewer workouts. Nothing to make up: the block carries on.</p>
      {/if}
      {#if over && review}
        {#if review.records.length}
          <p class="flex items-center gap-2 text-[14px]"><Trophy class="size-4 text-warning" />{review.records.length} {review.records.length === 1 ? "record" : "records"}: {review.records.slice(0, 3).map((x) => `${x.exerciseName} ${fmtKg(x.weight)} × ${x.reps}`).join(", ")}</p>
        {/if}
        {#if fewer.length}
          <section class="flex flex-col gap-1">
            <h2 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Fewer sets than usual</h2>
            {#each fewer as f (f.muscle)}<div class="flex justify-between text-[14px]"><span>{f.muscle[0]!.toUpperCase() + f.muscle.slice(1)}</span><span class="text-muted-foreground">{f.now.sets} a week · usual {Math.max(LOW_WEEKLY_SETS, f.prev?.sets ?? 0)}+</span></div>{/each}
          </section>
        {/if}
        <div class="flex flex-col gap-2 pt-2">
          <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={again}>Run it again from Monday</button>
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => (choices = true)}>Other choices…</button>
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => goto(`/blocks/${block.id}/worked`)}>What worked, and next block's sets</button>
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => goto(`/social?shareBlock=${block.id}`)}>Share how it went</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

{#if review}<WhatNextSheet bind:open={choices} {review} />{/if}
