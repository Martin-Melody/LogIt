<script lang="ts">
  import { Link2, Music, Plus, Repeat } from "lucide-svelte";
  import { get } from "svelte/store";
  import { untrack } from "svelte";
  import { fade, slide } from "svelte/transition";
  import {
    adjustRest,
    getRunningRests,
    groupIntoSuperset,
    isContinuationSet,
    nextSetAfter,
    type StrengthBlockData,
    type WorkoutSession,
  } from "@logit/core/domain/workout";
  import { lastTick, supersetAsk } from "$lib/features/session/stage";
  import { motionOK } from "$lib/transitions";
  import { profile } from "$lib/stores/profile.store";
  import { announce } from "$lib/platform/announce.svelte";
  import MusicBar from "$lib/features/music/MusicBar.svelte";

  // The workout's bottom bar (merged design): it stands in for the nav during a workout.
  // "Add to workout" and the music button. Once a rest runs, a small Add stays beside the rest panel
  // ("Next: Incline Dumbbell Press, set 2", the clock, −15 / +15); at 0:00 it reads "Rest done" and stays until
  // the next tick, so nothing swaps under the thumb (round 30 board G1: a "+15" meant for the rest opened Add).
  // A track playing shows the now-playing bar above it.
  const {
    session,
    disabled = false,
    onAdd,
    onMutate,
  }: {
    session: WorkoutSession | null;
    disabled?: boolean;
    onAdd: () => void;
    onMutate: (updater: (s: WorkoutSession) => WorkoutSession, opts?: { auto?: boolean }) => Promise<void>;
  } = $props();

  let musicBar = $state<MusicBar | null>(null);
  let musicPlaying = $state(false);
  let musicAvailable = $state(false);

  let now = $state(Date.now());
  const rest = $derived.by(() => {
    if (!session) return null;
    const running = getRunningRests(session, $profile.restDefaults);
    return running.sort((a, b) => b.startedAtMs - a.startedAtMs)[0] ?? null;
  });
  $effect(() => {
    if (!rest) return;
    now = Date.now();
    const id = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(id);
  });
  // The rest that ran out, kept as "Rest done" until the next tick. One cleared before its end (a tick, an
  // untick) just goes.
  let ranOut = $state<string | null>(null);
  let seen: { setId: string; endsAtMs: number } | null = null;
  $effect(() => {
    const r = rest;
    untrack(() => {
      if (r) { seen = { setId: r.setId, endsAtMs: r.endsAtMs }; ranOut = null; return; }
      if (seen && Date.now() >= seen.endsAtMs - 1_000) ranOut = seen.setId;
      seen = null;
    });
  });
  $effect(() => {
    void $lastTick;
    untrack(() => (ranOut = null));
  });
  const restSetId = $derived(rest?.setId ?? ranOut);
  const remainingMs = $derived(rest ? Math.max(0, rest.endsAtMs - now) : 0);
  const restDone = $derived(!!restSetId && remainingMs <= 0);
  const progress = $derived(rest ? Math.min(1, (now - rest.startedAtMs) / Math.max(1, rest.endsAtMs - rest.startedAtMs)) : 0);
  const clock = $derived.by(() => {
    const total = Math.ceil(remainingMs / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  });

  /** "Next: Incline Dumbbell Press, set 2" (in a superset, the next exercise round it). */
  const next = $derived.by(() => {
    if (!session || !restSetId) return null;
    const n = nextSetAfter(session, restSetId);
    if (!n) return null;
    const d = n.block.data as StrengthBlockData;
    const working = [...d.sets].sort((a, b) => a.orderIndex - b.orderIndex).filter((x) => x.setType !== "warmup" && !isContinuationSet(x.setType));
    const i = working.findIndex((x) => x.id === n.set.id);
    return { name: d.exerciseName, set: i === -1 ? null : i + 1 };
  });

  // The clock is silent (a ticking live region would read every second): say once when the rest is over.
  let announcedDone = false;
  $effect(() => {
    if (restDone && !announcedDone) announce(`Rest done${next ? `. Next: ${next.name}${next.set ? `, set ${next.set}` : ""}` : ""}`);
    announcedDone = restDone;
  });

  // The superset card (canvas JnSiTTmdeKiEdWX7eUb6uj): while the rest of the set that raised it runs.
  const ask = $derived($supersetAsk && rest?.setId === $supersetAsk.restSetId && remainingMs > 0 ? $supersetAsk : null);
  const askText = $derived.by(() => {
    if (!ask || !session) return null;
    const name = (id: string) => (session.blocks.find((b) => b.id === id)?.data as StrengthBlockData | undefined)?.exerciseName ?? "it";
    const n = ask.names.length;
    const title = ask.kind === "superset"
      ? `Superset ${ask.names[0]} and ${ask.names[1]}?`
      : ask.joining ? `Add ${ask.joining} to make a circuit?` : `Make a circuit of all ${n}?`;
    const each = n === 2 ? "both" : n === 3 ? "all three" : `all ${n}`;
    return { title, body: `You did ${name(ask.tickedBlockId)} in ${name(ask.restingBlockId)}'s rest. Rest comes after each round of ${each}.` };
  });
  function groupThem() {
    const a = ask;
    supersetAsk.set(null);
    if (a) void onMutate((s) => groupIntoSuperset(s, [a.restingBlockId, a.tickedBlockId], undefined, a.kind === "circuit" ? "circuit" : undefined));
  }

  function nudge(deltaMs: number) {
    const r = rest;
    if (!r) return;
    void onMutate((s) => adjustRest(s, r.setId, deltaMs, get(profile).restDefaults), { auto: true });
  }

  const restBtn = "flex h-11 items-center justify-center rounded-md border border-input bg-background text-[15px] font-medium tabular-nums transition-colors hover:bg-muted disabled:opacity-50";
</script>

<div class="flex flex-col gap-2 border-t border-border bg-background px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
  <div class={musicPlaying ? "" : "hidden"}>
    <MusicBar bind:this={musicBar} bind:visible={musicPlaying} bind:available={musicAvailable} playingOnly />
  </div>
  {#if ask && askText}
    <div class="flex flex-col gap-2.5 rounded-xl border border-border bg-background p-3 shadow-lg" role="status" transition:slide={{ duration: motionOK() ? 180 : 0 }} data-testid="superset-ask">
      <div class="flex items-start gap-3">
        <span class="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true">
          {#if ask.kind === "circuit"}<Repeat class="size-4" />{:else}<Link2 class="size-4" />{/if}
        </span>
        <span class="flex min-w-0 flex-col gap-0.5">
          <span class="text-[15px] leading-5 font-semibold">{askText.title}</span>
          <span class="text-[13px] leading-[18px] text-muted-foreground">{askText.body}</span>
        </span>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" class={restBtn} onclick={() => supersetAsk.set(null)}>Just switch</button>
        <button type="button" class="flex h-11 items-center justify-center rounded-md bg-primary text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/90" onclick={groupThem}>
          {ask.kind === "circuit" ? "Make a circuit" : "Superset"}
        </button>
      </div>
    </div>
  {/if}
  <div class="flex items-stretch gap-2">
    {#if restSetId}
      <div class="relative flex min-h-[52px] min-w-0 flex-1 flex-wrap items-center gap-x-2 overflow-hidden rounded-[10px] bg-muted py-1 pl-3.5 pr-1"
        role="timer" aria-live="off" aria-label={restDone ? "Rest done" : `Rest timer, ${clock} left`} transition:fade={{ duration: motionOK() ? 150 : 0 }}>
        <span class="flex min-w-[7.5rem] flex-1 flex-col"><!-- wraps the buttons below before the name loses room -->
          {#if next}
            <span class="line-clamp-2 break-words text-xs text-muted-foreground">Next:&nbsp;{next.name}{#if next.set}, set {next.set}{/if}</span>
          {/if}
          <span class="text-lg leading-6 font-semibold tabular-nums">{restDone ? "Rest done" : clock}</span>
        </span>
        <button type="button" class="{restBtn} w-[52px] shrink-0" aria-label="15 seconds less" disabled={restDone} onclick={() => nudge(-15_000)}>−15</button>
        <button type="button" class="{restBtn} w-[52px] shrink-0" aria-label="15 seconds more" disabled={restDone} onclick={() => nudge(15_000)}>+15</button>
        <span class="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-foreground/10" aria-hidden="true">
          <span class="block h-full bg-foreground transition-[width] duration-200 motion-reduce:transition-none" style="width: {(restDone ? 1 : progress) * 100}%"></span>
        </span>
      </div>
    {/if}
    <!-- One button: small beside the rest, full width without it. -->
    <button
      type="button"
      class="flex shrink-0 items-center justify-center rounded-[10px] font-medium transition-[width,background-color] disabled:opacity-50 {restSetId
        ? 'h-[52px] w-16 flex-col gap-0 border border-input bg-background text-xs hover:bg-muted'
        : 'h-12 flex-1 gap-2 bg-muted text-[15px] hover:bg-muted/80'}"
      {disabled}
      onclick={onAdd}
      aria-label="Add to workout"
      data-testid="add-to-workout"
    >
      <Plus class="size-5" />{restSetId ? "Add" : "Add to workout"}
    </button>
    {#if musicAvailable}{@render musicButton(restSetId ? "size-[52px] bg-background" : "size-12 bg-muted")}{/if}
  </div>
</div>

{#snippet musicButton(cls: string)}
  <button type="button" class="flex shrink-0 items-center justify-center rounded-xl border border-input {cls}" aria-label="Music" onclick={() => musicBar?.openMusic()}>
    <Music class="size-5" />
  </button>
{/snippet}
