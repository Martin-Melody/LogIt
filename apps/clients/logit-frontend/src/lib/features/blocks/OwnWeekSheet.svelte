<!-- Your own week (B23): name it, pick the lifts it's for, then sets, load, reps, back-off sets and what
     happens after. Kept on the block's week; the rest of the day stays as planned. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { segment, segmentTrack, chip } from "$lib/components/ui/choice";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import { X } from "lucide-svelte";
  import type { WeekType } from "@logit/core/domain/weekTypes";

  let { open = $bindable(false), week, value, onsave }: {
    open: boolean;
    week: number;
    value: WeekType | null;
    onsave: (t: WeekType) => void;
  } = $props();

  type Load = "pct" | "max" | "rpe";
  let name = $state("");
  let lifts = $state<{ id?: string; name: string }[]>([]);
  let times = $state(1);
  let delta = $state(0);
  // "Same" beside "−2" read as a contradiction (round 29 re-test): say what the two make together.
  const setsText = $derived(`${times === 1 ? "The planned sets" : times === 0.75 ? "¾ of the planned sets" : "Half the planned sets"}${delta ? `, then ${Math.abs(delta)} ${delta > 0 ? "more" : "fewer"} on each lift (at least 1)` : ""}.`);
  let load = $state<Load>("rpe");
  let loadPct = $state(0);
  let pctOfMax = $state(90);
  let rpe = $state(8);
  let exact = $state(false);
  let reps = $state(5);
  let backoffSets = $state(0);
  let after = $state<"moves" | "pauses">("moves");

  $effect(() => {
    if (!open) return;
    const v = value;
    name = v?.name ?? "";
    lifts = [...(v?.lifts ?? [])];
    times = v?.setsTimes ?? 1;
    delta = v?.setsDelta ?? 0;
    load = v?.pctOfMax ? "max" : v?.loadPct != null && !v?.rpe ? "pct" : "rpe";
    loadPct = v?.loadPct ?? 0;
    pctOfMax = v?.pctOfMax ?? 90;
    rpe = v?.rpe?.[0] ?? 8;
    exact = v?.reps != null;
    reps = v?.reps ?? 5;
    backoffSets = v?.backoff?.sets ?? 0;
    after = v?.progression ?? "moves";
  });

  const loadText = $derived(load === "pct" ? `${loadPct > 0 ? "+" : ""}${loadPct}%` : load === "max" ? `${pctOfMax}%` : `RPE ${rpe}–${rpe + 1}`);
  function stepLoad(d: number) {
    if (load === "pct") loadPct = Math.max(-50, Math.min(25, loadPct + 5 * d));
    else if (load === "max") pctOfMax = Math.max(50, Math.min(100, pctOfMax + 2.5 * d));
    else rpe = Math.max(5, Math.min(9, rpe + d));
  }
  function save() {
    const t: WeekType = {
      kind: "own", name: name.trim() || `Week ${week}`, progression: after,
      ...(times !== 1 ? { setsTimes: times } : {}), ...(delta ? { setsDelta: delta } : {}),
      ...(load === "pct" && loadPct ? { loadPct } : {}), ...(load === "max" ? { pctOfMax } : {}), ...(load === "rpe" ? { rpe: [rpe, rpe + 1] as [number, number] } : {}),
      ...(exact ? { reps } : {}), ...(lifts.length ? { lifts } : {}),
      ...(backoffSets ? { backoff: { sets: backoffSets, reps: Math.max(reps, 3), pct: 85 } } : {}),
    };
    onsave(t);
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-4 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Week {week}: your own</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">Week {week} only</span>
    </div>
    <label class="flex flex-col gap-1.5"><span class="text-[13px] text-muted-foreground">Name</span>
      <input class="h-11 rounded-xl border border-input bg-background px-3 text-[15px]" placeholder="Heavy singles" bind:value={name} /></label>

    <div class="flex flex-col gap-2">
      <span class="text-[15px] font-medium">On these lifts</span>
      {#if lifts.length}
        <div class="flex flex-wrap gap-1.5">
          {#each lifts as l (l.id ?? l.name)}
            <span class="flex h-9 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-[13px]">{l.name}<button type="button" class="flex size-8 items-center justify-center rounded-full" aria-label="Take {l.name} out" onclick={() => (lifts = lifts.filter((x) => x !== l))}><X class="size-3.5" /></button></span>
          {/each}
        </div>
      {/if}
      <ExerciseSearchInput clearOnConfirm placeholder="Add a lift" onConfirm={(e) => { if (!lifts.some((l) => l.name === e.name)) lifts = [...lifts, { id: e.exerciseId, name: e.name }]; }} />
      <span class="text-[13px] text-muted-foreground">{lifts.length ? "The rest of the day stays as planned." : "No lifts picked: every lift that week."}</span>
    </div>

    <div class="flex flex-col gap-2">
      <span class="text-[15px] font-medium">Sets</span>
      <div class="flex gap-2">
        <div class="{segmentTrack} flex-1" role="radiogroup" aria-label="Sets">
          {#each [[1, "Same"], [0.75, "¾"], [0.5, "½"]] as [v, l] (v)}
            <button type="button" role="radio" aria-checked={times === v} class={segment(times === v)} onclick={() => (times = v as number)}>{l}</button>
          {/each}
        </div>
        <div class="flex h-11 items-center rounded-lg border border-input">
          <button type="button" class="h-full w-10 text-lg" aria-label="One set fewer" onclick={() => (delta = Math.max(-5, delta - 1))}>−</button>
          <b class="w-8 text-center tabular-nums">{delta > 0 ? "+" : ""}{delta}</b>
          <button type="button" class="h-full w-10 text-lg" aria-label="One set more" onclick={() => (delta = Math.min(5, delta + 1))}>+</button>
        </div>
      </div>
      <span class="text-[13px] text-muted-foreground" aria-live="polite">{setsText}</span>
    </div>

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between"><span class="text-[15px] font-medium">Load</span>
        <div class="flex h-11 items-center rounded-lg border border-input">
          <button type="button" class="h-full w-10 text-lg" aria-label="Less load" onclick={() => stepLoad(-1)}>−</button>
          <b class="min-w-16 text-center tabular-nums">{loadText}</b>
          <button type="button" class="h-full w-10 text-lg" aria-label="More load" onclick={() => stepLoad(1)}>+</button>
        </div></div>
      <div class={segmentTrack} role="radiogroup" aria-label="Load by">
        <button type="button" role="radio" aria-checked={load === "pct"} class={segment(load === "pct")} onclick={() => (load = "pct")}>% of the plan</button>
        <button type="button" role="radio" aria-checked={load === "max"} class={segment(load === "max")} onclick={() => (load = "max")}>% of max</button>
        <button type="button" role="radio" aria-checked={load === "rpe"} class={segment(load === "rpe")} onclick={() => (load = "rpe")}>RPE</button>
      </div>
    </div>

    <div class="flex items-center justify-between gap-3">
      <span class="flex flex-col"><span class="text-[15px] font-medium">Reps</span><span class="text-[13px] text-muted-foreground">{exact ? "Exactly" : "As the plan says"}</span></span>
      <div class="flex items-center gap-2">
        <button type="button" class={chip(exact, "h-11")} aria-pressed={exact} onclick={() => (exact = !exact)}>Set them</button>
        {#if exact}
          <div class="flex h-11 items-center rounded-lg border border-input">
            <button type="button" class="h-full w-10 text-lg" aria-label="Fewer reps" onclick={() => (reps = Math.max(1, reps - 1))}>−</button>
            <b class="w-8 text-center tabular-nums">{reps}</b>
            <button type="button" class="h-full w-10 text-lg" aria-label="More reps" onclick={() => (reps = Math.min(30, reps + 1))}>+</button>
          </div>
        {/if}
      </div>
    </div>

    <div class="flex items-center justify-between gap-3">
      <span class="flex flex-col"><span class="text-[15px] font-medium">Back-off sets after it</span><span class="text-[13px] text-muted-foreground">At 85% of the top set</span></span>
      <div class="flex h-11 items-center rounded-lg border border-input">
        <button type="button" class="h-full w-10 text-lg" aria-label="Fewer back-off sets" onclick={() => (backoffSets = Math.max(0, backoffSets - 1))}>−</button>
        <b class="min-w-12 text-center tabular-nums">{backoffSets ? `${backoffSets} × ${Math.max(exact ? reps : 3, 3)}` : "None"}</b>
        <button type="button" class="h-full w-10 text-lg" aria-label="More back-off sets" onclick={() => (backoffSets = Math.min(5, backoffSets + 1))}>+</button>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <span class="text-[15px] font-medium">After this week</span>
      <div class={segmentTrack} role="radiogroup" aria-label="After this week">
        <button type="button" role="radio" aria-checked={after === "moves"} class={segment(after === "moves")} onclick={() => (after = "moves")}>Weights carry on</button>
        <button type="button" role="radio" aria-checked={after === "pauses"} class={segment(after === "pauses")} onclick={() => (after = "pauses")}>Next week repeats them</button>
      </div>
    </div>

    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={save}>Save</button>
  </Dialog.Content>
</Dialog.Root>
