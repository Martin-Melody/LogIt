<!-- After the last week (canvas row RW, board "After the last week"): the plan ends, or starts again at week 1 a
     number of times or until they stop, with the same numbers, the max they work from up by a step per lift, or
     LogIt Adaptive. A deload or test week between rounds isn't built yet. -->
<script lang="ts" module>
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";

  /** The builder bar's words: "Ends", "Repeats 4 times · max up each time", "Repeats until they stop". */
  export function afterLastText(p: Pick<CoachProgram, "repeats" | "afterLast">): string {
    if (!p.repeats) return "Ends";
    const n = p.afterLast?.times;
    const each = p.afterLast?.each === "step" ? " · max up each time" : p.afterLast?.each === "adaptive" ? " · LogIt Adaptive" : "";
    return `${n ? `Repeats ${n} times` : "Repeats until they stop"}${each}`;
  }

</script>

<script lang="ts">
  import { untrack } from "svelte";
  import * as Dialog from "$lib/components/ui/dialog";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { roundStep } from "@logit/core/domain/CoachProgram";
  import { templateOf } from "@logit/core/domain/programBuilder";
  import { fromDisplayWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { weightUnit } from "$lib/weightUnit.svelte";

  let { open = $bindable(false), program, who = "they", onsave }: {
    open?: boolean;
    program: CoachProgram;
    /** "they" for a coach's program, "I" for a lifter's own plan. */
    who?: "they" | "I";
    onsave: (next: Pick<CoachProgram, "repeats" | "afterLast">) => void;
  } = $props();

  let repeat = $state("repeat");
  let forever = $state(false);
  let times = $state("4");
  let each = $state("same");
  let steps = $state<Record<string, string>>({});
  const lifts = $derived([...new Set(templateOf(program).days.flatMap((d) => d.blocks).filter((b) => b.type === "strength" && b.sets.some((s) => s.percent1RM != null)).map((b) => (b as { exerciseName: string }).exerciseName))]);
  // Reset only when it opens: an autosave changing the program mustn't undo choices being made.
  $effect(() => {
    if (!open) return;
    untrack(() => reset());
  });
  function reset() {
    repeat = program.repeats ? "repeat" : "end";
    forever = program.repeats ? !program.afterLast?.times : who === "I";
    times = String(program.afterLast?.times ?? 4);
    each = program.afterLast?.each ?? "same";
    steps = Object.fromEntries(lifts.map((n) => [n, String(toDisplayWeight(roundStep(program, n), weightUnit()))]));
  }
  const L = $derived(program.weeks.length);
  function save() {
    if (repeat === "end") { onsave({ repeats: false, afterLast: undefined }); open = false; return; }
    const n = Math.max(2, Math.min(52, Math.round(Number(times) || 0)));
    const own = Object.fromEntries(Object.entries(steps).flatMap(([k, v]) => {
      const kg = fromDisplayWeight(Number(v.replace(",", ".")), weightUnit());
      return Number.isFinite(kg) && kg >= 0 && Math.abs(kg - roundStep({}, k)) > 0.01 ? [[k, kg]] : [];
    }));
    onsave({ repeats: true, afterLast: { ...(forever ? {} : { times: n }), each: each as "same" | "step" | "adaptive", ...(each === "step" && Object.keys(own).length ? { steps: own } : {}) } });
    open = false;
  }
  const opt = "flex gap-2.5 rounded-[10px] border border-border p-3 text-[13px] leading-snug data-[on=true]:border-primary data-[on=true]:ring-1 data-[on=true]:ring-primary";
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90svh] overflow-y-auto sm:max-w-xl">
    <Dialog.Header>
      <Dialog.Title>After week {L}</Dialog.Title>
      <Dialog.Description>What happens when {who === "I" ? "you finish" : "someone finishes"} the last week.</Dialog.Description>
    </Dialog.Header>
    <RadioGroup.Root bind:value={repeat} class="gap-2" aria-label="After the last week">
      <label class={opt} data-on={repeat === "end"}><RadioGroup.Item value="end" class="mt-0.5" /><span><span class="block text-sm font-semibold">The plan ends</span>{who === "I" ? "Your phone asks what's next." : "Their phone asks what's next."}</span></label>
      <label class={opt} data-on={repeat === "repeat"}><RadioGroup.Item value="repeat" class="mt-0.5" />
        <span class="flex flex-1 flex-col gap-2"><span class="block text-sm font-semibold">Start again at week 1</span>
          <span class="flex flex-wrap items-center gap-2">
            {#if forever}
              <span>Until {who === "I" ? "I" : "they"} stop</span> · <button type="button" class="font-medium underline underline-offset-2" onclick={() => (forever = false)}>a number of times</button>
            {:else}
              <Input class="h-8 w-16 text-center tabular-nums" inputmode="numeric" bind:value={times} aria-label="Times round" /> times round <span class="text-muted-foreground">({(Number(times) || 0) * L} weeks)</span> · <button type="button" class="font-medium underline underline-offset-2" onclick={() => (forever = true)}>until {who === "I" ? "I" : "they"} stop</button>
            {/if}
          </span>
        </span></label>
    </RadioGroup.Root>
    {#if repeat === "repeat"}
      <div class="flex flex-col gap-2">
        <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Each time round</p>
        <RadioGroup.Root bind:value={each} class="gap-2" aria-label="Each time round">
          <label class={opt} data-on={each === "same"}><RadioGroup.Item value="same" class="mt-0.5" /><span><span class="block text-sm font-semibold">Same numbers</span>% cells follow {who === "I" ? "your" : "their"} max as LogIt estimates it.</span></label>
          <label class={opt} data-on={each === "step"}><RadioGroup.Item value="step" class="mt-0.5" />
            <span class="flex flex-1 flex-col gap-2"><span><span class="block text-sm font-semibold">Raise the max {who === "I" ? "I" : "they"} work from by a set amount</span>From the max at the start; 5/3/1's usual is +2.5 kg upper body, +5 kg lower.</span>
              {#if each === "step"}
                {#if lifts.length}
                  <span class="flex flex-col">
                    {#each lifts as n (n)}
                      <span class="flex items-center justify-between gap-2 border-t border-border py-1.5"><span>{n}</span><span class="flex items-center gap-1.5">+<Input class="h-8 w-20 text-right tabular-nums" inputmode="decimal" bind:value={steps[n]} aria-label="{n} step" />{weightUnitLabel(weightUnit())}</span></span>
                    {/each}
                  </span>
                {:else}
                  <span class="text-muted-foreground">Only lifts typed as a % of the max go up; this plan has none yet.</span>
                {/if}
              {/if}
            </span></label>
          <label class={opt} data-on={each === "adaptive"}><RadioGroup.Item value="adaptive" class="mt-0.5" /><span><span class="block text-sm font-semibold">From how the + sets went (LogIt Adaptive)</span>A good last set raises the max more; a missed one holds it.</span></label>
        </RadioGroup.Root>
      </div>
    {/if}
    <Dialog.Footer class="gap-2">
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button onclick={save}>Save</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
