<!-- After the last week on the phone (canvas row RW, board "Phone · the plan's weeks and After week 3"): the plan
     ends or starts again, a number of times or until I stop, with the same numbers, my max up by a step, or
     LogIt Adaptive. The step per lift is set on the web. -->
<script lang="ts">
  import { untrack } from "svelte";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";
  import { formatWeight } from "@logit/core/domain/units";
  import { profile } from "$lib/stores/profile.store";

  const { open, onOpenChange, program, onsave }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    program: CoachProgram;
    onsave: (next: Pick<CoachProgram, "repeats" | "afterLast">) => void;
  } = $props();
  let repeat = $state(true);
  let forever = $state(true);
  let times = $state("4");
  let each = $state<"same" | "step" | "adaptive">("same");
  // Reset only when it opens, not when the plan saves meanwhile.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      repeat = !!program.repeats;
      forever = !program.afterLast?.times;
      times = String(program.afterLast?.times ?? 4);
      each = program.afterLast?.each ?? "same";
    });
  });
  function save() {
    if (!repeat) onsave({ repeats: false, afterLast: undefined });
    else {
      const n = Math.max(2, Math.min(52, Math.round(Number(times) || 0)));
      onsave({ repeats: true, afterLast: { ...(program.afterLast ?? {}), ...(forever ? { times: undefined } : { times: n }), each } });
    }
    onOpenChange(false);
  }
  const L = $derived(program.weeks.length);
  const EACH = $derived([["same", "Same numbers", ""], ["step", "Raise my max", `Squat, deadlift +${formatWeight(5, $profile.weightUnit)} · other lifts +${formatWeight(2.5, $profile.weightUnit)}; change per lift on the web`], ["adaptive", "From how my + sets went", "LogIt Adaptive"]] as const);
</script>

{#snippet dot(on: boolean)}
  <span class="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 {on ? 'border-primary' : 'border-input'}">{#if on}<span class="size-2 rounded-full bg-primary"></span>{/if}</span>
{/snippet}

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-2 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <Dialog.Title class="text-lg font-semibold">After week {L}</Dialog.Title>
    <div class="flex flex-col" role="radiogroup" aria-label="After week {L}">
      <button type="button" role="radio" aria-checked={!repeat} class="flex min-h-12 items-start gap-3 border-t border-border py-3 text-left first:border-t-0" onclick={() => (repeat = false)}>{@render dot(!repeat)}<span class="text-[15px] font-medium">The plan ends</span></button>
      <div class="flex items-start gap-3 border-t border-border py-3">
        <button type="button" role="radio" aria-checked={repeat} class="flex items-start gap-3 text-left" onclick={() => (repeat = true)}>{@render dot(repeat)}<span class="text-[15px] font-medium">Start again at week 1</span></button>
      </div>
      {#if repeat}
        <div class="flex items-center gap-2 pb-2 pl-8 text-[13px]">
          {#if forever}
            <span>Until I stop</span> · <button type="button" class="h-9 font-medium underline underline-offset-2" onclick={() => (forever = false)}>a number of times</button>
          {:else}
            <input class="h-9 w-16 rounded-lg border border-input bg-background text-center text-[15px] font-semibold tabular-nums" inputmode="numeric" bind:value={times} aria-label="Times round" /> times round · <button type="button" class="h-9 font-medium underline underline-offset-2" onclick={() => (forever = true)}>until I stop</button>
          {/if}
        </div>
      {/if}
    </div>
    {#if repeat}
      <p class="mt-1 text-[11px] font-medium tracking-wide text-muted-foreground">EACH TIME ROUND</p>
      <div class="flex flex-col" role="radiogroup" aria-label="Each time round">
        {#each EACH as [v, title, text] (v)}
          <button type="button" role="radio" aria-checked={each === v} class="flex min-h-12 items-start gap-3 border-t border-border py-3 text-left first:border-t-0" onclick={() => (each = v)}>{@render dot(each === v)}<span class="flex flex-col"><span class="text-[15px] font-medium">{title}</span>{#if text}<span class="text-[13px] text-muted-foreground">{text}</span>{/if}</span></button>
        {/each}
      </div>
    {/if}
    <div class="flex gap-2 pt-2">
      <button type="button" class="h-11 flex-1 rounded-lg border border-border text-sm font-medium" onclick={() => onOpenChange(false)}>Cancel</button>
      <button type="button" class="h-11 flex-[1.4] rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={save}>Save</button>
    </div>
  </Dialog.Content>
</Dialog.Root>
