<!-- After a set is ticked (round 30 board E1): "Reps left?" opens inside that set's own row, drawn as the app's
     segmented control. It stays, answered or not, until the next tick folds it into the row's "2 left" tag;
     a tap on the tag or the set number opens it again to change the answer. -->
<script lang="ts">
  import { EFFORT, effortFor } from "@logit/core/domain/effort";
  import { segment, segmentTrack } from "$lib/components/ui/choice";

  let { setNumber = null, value = null, onAnswer }: { setNumber?: number | null; value?: number | null; onAnswer: (rpe: number) => void } = $props();
  // Taps in its first moment are ignored: a tap meant for the next set's tick landed on "0" (round 27, J5).
  const shownAt = performance.now();
  const answer = (rpe: number) => { if (performance.now() - shownAt >= 400) onAnswer(rpe); };
  const picked = $derived(effortFor(value)?.rpe ?? null);
</script>

<!-- The answers stop short of the tick column: where the page can't scroll to hold the next set still, a tap
     aimed at a tick must not land on "0". -->
<div class="@container flex items-center gap-2 bg-muted/40 pb-2 pl-3 pr-[4.25rem]" data-testid="effort-prompt" data-no-tab-swipe>
  <!-- The long question needs 22rem of row: narrower rows, or big text (rem grows), keep the short one. -->
  <span class="w-[4.5rem] shrink-0 text-xs text-muted-foreground @[22rem]:hidden" aria-hidden="true">Reps left?</span>
  <span class="hidden w-[6.5rem] shrink-0 text-xs leading-tight text-muted-foreground @[22rem]:block" aria-hidden="true">How many more could you do?</span>
  <div role="group" aria-label="{setNumber ? `Set ${setNumber}, reps` : 'Reps'} left: how many more could you have done?" class="{segmentTrack} flex-1">
    {#each EFFORT as e (e.rpe)}
      <button type="button" class={segment(picked === e.rpe)} aria-pressed={picked === e.rpe} aria-label="{e.left === '0' ? 'Nothing' : e.left} left" onclick={() => answer(e.rpe)}>{e.left}</button>
    {/each}
  </div>
</div>
