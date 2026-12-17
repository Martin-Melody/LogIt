<!-- A finished workout as friends see it (round 30, call H, board H1): its name, when and how long,
     the first lift's heaviest set and the rest by name, then Cheer and Comment. The same card on
     the phone and the web, on a profile and in the feed. Your own shows how many cheered instead. -->
<script lang="ts">
  import { whenLabel, workoutLine, type FriendWorkout } from "@logit/core/api/workoutsApi";
  import type { WeightUnit } from "@logit/core/domain/units";

  let {
    workout,
    unit,
    oncheer,
    oncomment,
    class: className = "",
  }: {
    workout: FriendWorkout;
    unit: WeightUnit;
    /** Left out: no Cheer button (your own workout, or their cheers are off). */
    oncheer?: () => void;
    /** Left out: no Comment button. */
    oncomment?: () => void;
    class?: string;
  } = $props();

  const minutes = $derived(Math.round(workout.duration / 60_000));
  const line = $derived(workoutLine(workout, unit));
  const btn = "inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors duration-200 motion-reduce:transition-none";
</script>

<article class="flex flex-col gap-2 rounded-xl border border-border bg-card px-3.5 py-3 {className}">
  <div class="flex items-baseline justify-between gap-3">
    <h3 class="min-w-0 text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{workout.name || "Workout"}</h3>
    <span class="shrink-0 text-xs tabular-nums text-muted-foreground">{whenLabel(workout.atMs, Date.now())}{minutes > 0 ? ` · ${minutes} min` : ""}</span>
  </div>
  {#if line}<p class="text-[13px] leading-snug text-muted-foreground">{line}</p>{/if}
  {#if workout.cheers}
    <p class="text-[13px] text-muted-foreground">{workout.cheers} {workout.cheers === 1 ? "cheer" : "cheers"}</p>
  {/if}
  {#if oncheer || oncomment}
    <div class="flex gap-2">
      {#if oncheer}
        <button type="button" class="{btn} {workout.cheered ? 'bg-muted text-muted-foreground' : 'border border-border text-foreground'}"
          aria-pressed={workout.cheered} disabled={workout.cheered} onclick={oncheer}>{workout.cheered ? "Cheered" : "Cheer"}</button>
      {/if}
      {#if oncomment}
        <button type="button" class="{btn} border border-border text-foreground" onclick={oncomment}>Comment</button>
      {/if}
    </div>
  {/if}
</article>
