<!-- A coach's group on a clock in the workout (canvas row TF, board "Phone · the client's EMOM"): every minute,
     as many rounds as possible, for time, or intervals. The start is kept on the workout, so the clock survives
     the app closing; the score is asked for when it's scored. -->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { SupersetInfo, WorkoutSession } from "@logit/core/domain/workout";
  import { setGroupSettings } from "@logit/core/domain/workout";
  import { clockNow, clockWords, scoreWords } from "@logit/core/domain/groupClock";

  const { info, supersetId, rounds, onMutate }: {
    info: SupersetInfo & { clock: NonNullable<SupersetInfo["clock"]> };
    supersetId: string;
    rounds: number;
    onMutate: (updater: (s: WorkoutSession) => WorkoutSession) => Promise<void>;
  } = $props();

  let now = $state(Date.now());
  const tick = setInterval(() => (now = Date.now()), 250);
  onDestroy(() => clearInterval(tick));
  const at = $derived(clockNow(info.clock, Math.max(1, rounds), info.clockStartedAtMs, now));
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const set = (patch: Parameters<typeof setGroupSettings>[2]) => void onMutate((s) => setGroupSettings(s, supersetId, patch));

  // The boxes start from the saved score and are then theirs to type in.
  let scoreRounds = $state(untrack(() => (info.score?.rounds != null ? String(info.score.rounds) : "")));
  let scoreReps = $state(untrack(() => (info.score?.reps != null ? String(info.score.reps) : "")));
  function saveAmrap() {
    const r = Number(scoreRounds), x = Number(scoreReps);
    if (!scoreRounds.trim() || !Number.isFinite(r)) return;
    set({ score: { rounds: Math.max(0, Math.round(r)), ...(Number.isFinite(x) && x > 0 ? { reps: Math.round(x) } : {}) } });
  }
  const pips = $derived(at.kind === "emom" ? at.of : at.kind === "intervals" ? at.of : 0);
  const donePips = $derived(at.kind === "emom" ? at.minute - (at.done ? 0 : 1) : at.kind === "intervals" ? at.round - (at.done ? 0 : 1) : 0);
</script>

<section class="mx-3 mb-2 flex flex-col gap-2.5 rounded-xl border border-border p-3" aria-label={clockWords(info.clock, rounds)}>
  <p class="text-[13px] font-semibold">{clockWords(info.clock, rounds)}</p>
  {#if at.kind === "ready"}
    <button type="button" class="h-11 rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => set({ clockStartedAtMs: Date.now(), score: null })}>Start the clock</button>
  {:else}
    <div class="flex flex-col items-center gap-0.5 py-1" aria-live="polite">
      {#if at.kind === "emom"}
        <span class="text-[13px] text-muted-foreground">{at.done ? "Done" : `Minute ${at.minute} of ${at.of}`}</span>
        {#if !at.done}<span class="text-5xl font-bold tabular-nums tracking-tight">{mmss(at.leftSec)}</span><span class="text-[13px] text-muted-foreground">left in this minute · rest until the next starts</span>{/if}
      {:else if at.kind === "amrap"}
        <span class="text-[13px] text-muted-foreground">{at.done ? "Time" : "Left"}</span>
        <span class="text-5xl font-bold tabular-nums tracking-tight">{mmss(at.leftSec)}</span>
      {:else if at.kind === "fortime"}
        <span class="text-[13px] text-muted-foreground">{info.score?.timeSec != null ? "Your time" : at.done ? "Time cap" : at.capLeftSec != null ? `Cap in ${mmss(at.capLeftSec)}` : "Go"}</span>
        <span class="text-5xl font-bold tabular-nums tracking-tight">{mmss(info.score?.timeSec ?? at.elapsedSec)}</span>
      {:else if at.kind === "intervals"}
        <span class="text-[13px] text-muted-foreground">{at.done ? "Done" : `Round ${at.round} of ${at.of} · ${at.work ? "work" : "rest"}`}</span>
        {#if !at.done}<span class="text-5xl font-bold tabular-nums tracking-tight {at.work ? '' : 'text-muted-foreground'}">{mmss(at.leftSec)}</span>{/if}
      {/if}
    </div>
    {#if pips}
      <div role="img" aria-label="{donePips} of {pips} done" class="flex gap-[3px]">
        {#each Array.from({ length: pips }, (_, i) => i) as i (i)}<span class="h-1.5 flex-1 rounded-full {i < donePips ? 'bg-primary' : 'bg-muted'}"></span>{/each}
      </div>
    {/if}
    {#if info.clock.kind === "amrap"}
      <div class="flex items-center gap-2 text-sm">
        <span>Score</span>
        <input class="h-11 w-16 rounded-lg border border-input bg-background text-center text-base font-semibold tabular-nums" inputmode="numeric" aria-label="Rounds" bind:value={scoreRounds} onchange={saveAmrap} />
        <span class="text-muted-foreground">rounds +</span>
        <input class="h-11 w-16 rounded-lg border border-input bg-background text-center text-base font-semibold tabular-nums" inputmode="numeric" aria-label="Extra reps" bind:value={scoreReps} onchange={saveAmrap} />
        <span class="text-muted-foreground">reps</span>
      </div>
    {:else if info.clock.kind === "fortime" && info.score?.timeSec == null}
      <button type="button" class="h-11 rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => set({ score: { timeSec: at.kind === "fortime" ? at.elapsedSec : 0 } })}>Done: stop the clock</button>
    {/if}
    {#if scoreWords(info.score)}<p class="text-[13px] text-muted-foreground">Scored: {scoreWords(info.score)}</p>{/if}
    <button type="button" class="h-9 self-start text-[13px] font-medium text-muted-foreground underline underline-offset-2" onclick={() => set({ clockStartedAtMs: null, score: null })}>Reset the clock</button>
  {/if}
</section>
