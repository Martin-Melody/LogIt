<!-- Assigning, step 2 (canvas SP2): does it fit, and where they start. Each exercise's first
     weight and where it came from; a swap in their copy only; what they said hurts, word for
     word (nothing is matched for you); and whether a Find your weights week goes first. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { slide } from "svelte/transition";
  import { Button } from "$lib/components/ui/button";
  import NamePicker from "$lib/features/plan/NamePicker.svelte";
  import { getWebDeps } from "$lib/deps";
  import { loadExerciseIndex, type ExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import { startupAnswers, hurtsAnswers } from "../client/startupAnswers";
  import { knownLifts, relatedEstimate, isBodyweightLift } from "@logit/core/domain/relatedLifts";
  import { cellText, planForWeek } from "@logit/core/domain/programPlan";
  import { weekRangeText, type CoachProgram } from "@logit/core/domain/CoachProgram";
  import { stretchesOf, stretchTitle } from "@logit/core/domain/stretches";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { fromDisplayWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";

  let { clientId, name, sharesWorkouts, sharesCheckins, program, swaps = $bindable({}), findFirst = $bindable(false), startWeights = $bindable({}) }: {
    clientId: string;
    name: string;
    sharesWorkouts: boolean;
    sharesCheckins: boolean;
    program: CoachProgram;
    /** Exercise name → what it becomes in their copy. */
    swaps?: Record<string, { exerciseName: string; exerciseId?: string }>;
    findFirst?: boolean;
    /** Exercise name → the kg the coach typed (mock-up D2). */
    startWeights?: Record<string, number>;
  } = $props();
  const unit = $derived(weightUnit());
  function typeWeight(exercise: string, raw: string) {
    const v = Number(raw.replace(",", "."));
    const { [exercise]: _x, ...rest } = startWeights;
    startWeights = raw.trim() === "" || !(v > 0) ? rest : { ...rest, [exercise]: fromDisplayWeight(v, unit) };
    // Every lift with nothing to go on has a weight from the coach now: no week of finding them.
    if (rows.filter((r) => r.kind === "none").every((r) => startWeights[r.name] != null)) findFirst = false;
  }

  const first = $derived(name.split(" ")[0] ?? name);
  let sessions = $state<WorkoutSession[] | null>(null);
  let hurts = $state<{ prompt: string; answer: string }[]>([]);
  let index = $state<ExerciseIndex | null>(null);
  let swapping = $state<string | null>(null);
  let decided = false;
  onMount(() => {
    void loadExerciseIndex([]).then((i) => (index = i), () => {});
    if (sharesCheckins) void startupAnswers(clientId).then((a) => (hurts = hurtsAnswers(a)));
    if (!sharesWorkouts) { sessions = []; return; }
    void getWebDeps(clientId).workoutRepo.listAllSessions().then((s) => (sessions = s.filter((x) => x.endedAtMs != null)), () => (sessions = []));
  });

  const known = $derived(knownLifts(sessions ?? [], Date.now(), 180));
  const e1rm = (n: string): number | null => {
    const k = known.find((x) => x.name.trim().toLowerCase() === n.trim().toLowerCase());
    return k ? k.e1rm : (relatedEstimate(n, known)?.e1rmKg ?? null);
  };
  // Each strength exercise once, in day order, with what week 1 plans for them.
  const rows = $derived.by(() => {
    if (!sessions) return [];
    const w = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber)[0];
    const plan = planForWeek(program, w?.weekNumber ?? 1, { e1rm });
    const seen = new Set<string>();
    const out: { name: string; blockId: string; starts: string; from: string; kind: "logged" | "related" | "none" }[] = [];
    for (const d of [...(w?.days ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)) {
      for (const b of [...d.blocks].sort((a, c) => a.orderIndex - c.orderIndex)) {
        if (b.type !== "strength" || seen.has(b.exerciseName.toLowerCase())) continue;
        seen.add(b.exerciseName.toLowerCase());
        const own = known.find((x) => x.name.trim().toLowerCase() === b.exerciseName.trim().toLowerCase());
        const rel = own ? null : relatedEstimate(b.exerciseName, known);
        const cell = plan(b.id);
        const work = b.sets.filter((s) => s.setType !== "warmup").length;
        out.push({
          name: b.exerciseName, blockId: b.id,
          starts: own && isBodyweightLift(b.exerciseName) ? `+${own.weight} × ${own.reps} lately` : cell && cell.source !== "words" ? cellText(cell, work) : "First set finds it",
          from: own ? `Logged ${own.weight} × ${own.reps}` : rel ? `From ${rel.basis.name} ${rel.basis.weight} × ${rel.basis.reps}` : "Nothing to go on",
          kind: own ? "logged" : rel ? "related" : "none",
        });
      }
    }
    return out;
  });
  // The program may already start by finding weights (its first stretch): then nothing to ask.
  const opening = $derived.by(() => {
    const s = stretchesOf(program)[0];
    return s && !s.plain && (s.what.kind === "find" || (s.what.kind === "pack" && s.what.findsWeights)) ? s : null;
  });
  const nothingKnown = $derived(rows.length > 0 && rows.every((r) => r.kind === "none"));
  // With nothing to go on for most of it, Find your weights first is picked (they can turn it off).
  $effect(() => {
    if (decided || !rows.length) return;
    decided = true;
    findFirst = !opening && rows.filter((r) => r.kind === "none").length * 2 >= rows.length;
  });
  const search = (q: string) => (index?.search(q, 8) ?? []).map((e) => ({ name: e.name, detail: e.primaryMuscles.slice(0, 2).join(", ") || undefined }));
</script>

<div class="flex flex-col gap-3">
  <!-- With a week of finding them first there's no box to type in (round 28: "Type one if you know it", no box). -->
  <p class="text-[13px] text-muted-foreground">Starting weights for {first}. {opening ? `${first} finds them in ${weekRangeText(opening).toLowerCase()}.` : `Type one if you know it; empty ones come from ${sharesWorkouts ? "their training or their first set" : "their first set: they don't share workouts"}.`} Swap any exercise in their copy only.</p>
  {#if !sessions}
    <p class="py-4 text-center text-[13px] text-muted-foreground">Reading {first}'s training…</p>
  {:else}
    <table class="w-full text-[13px]">
      <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-medium">Exercise</th><th class="font-medium">Starts at</th><th class="font-medium">From</th><th></th></tr></thead>
      <tbody>
        {#each rows as r (r.blockId)}
          <tr class="border-t border-border align-top">
            <td class="py-2 font-medium">{#if swaps[r.name]}<s class="text-muted-foreground">{r.name}</s> {swaps[r.name]!.exerciseName}{:else}{r.name}{/if}</td>
            <td class="py-1.5 tabular-nums {r.kind === 'related' ? 'text-info' : r.kind === 'none' ? 'text-muted-foreground' : ''}">
              {#if swaps[r.name]}Its own estimate
              {:else if opening}Found in {weekRangeText(opening).toLowerCase()}
              {:else}
                <!-- The coach can type it (mock-up D2): what LogIt would start from shows as the placeholder. -->
                <label class="flex h-8 w-28 items-center rounded-md border border-input bg-background px-2 focus-within:ring-1 focus-within:ring-ring">
                  <span class="sr-only">{r.name} starting weight</span>
                  <input type="text" inputmode="decimal" class="w-full min-w-0 bg-transparent text-[13px] font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground"
                    placeholder={r.kind === "none" ? "First set" : r.starts}
                    value={startWeights[r.name] != null ? String(Math.round(toDisplayWeight(startWeights[r.name]!, unit) * 100) / 100) : ""}
                    oninput={(e) => typeWeight(r.name, e.currentTarget.value)} />
                  <span class="shrink-0 text-xs text-muted-foreground">{weightUnitLabel(unit)}</span>
                </label>
              {/if}
            </td>
            <td class="py-2 text-xs {startWeights[r.name] != null && !swaps[r.name] && !opening ? 'text-foreground' : 'text-muted-foreground'}">{startWeights[r.name] != null && !swaps[r.name] && !opening ? "You" : r.from}</td>
            <td class="py-1.5 text-right">
              {#if swaps[r.name]}
                <Button variant="ghost" size="sm" onclick={() => { const { [r.name]: _x, ...rest } = swaps; swaps = rest; }}>Undo</Button>
              {:else}
                <Button variant="ghost" size="sm" onclick={() => (swapping = swapping === r.name ? null : r.name)}>Swap…</Button>
              {/if}
            </td>
          </tr>
          {#if swapping === r.name}
            <tr transition:slide={{ duration: 160 }}><td colspan="4" class="pb-2">
              <NamePicker id="fit-swap" label="Swap {r.name} in {first}'s copy for" placeholder="Search exercises" autofocus {search}
                onPick={(n) => { swaps = { ...swaps, [r.name]: { exerciseName: n, exerciseId: index?.get(n)?.id } }; swapping = null; }} onCancel={() => (swapping = null)} />
            </td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
    {#if rows.some((r) => r.kind === "related")}<p class="text-xs text-muted-foreground"><span class="text-info">Blue</span>: a guess from another lift; plain ones they've lifted.</p>{/if}
  {/if}

  {#if hurts.length}
    <div class="rounded-[10px] bg-muted/60 px-3.5 py-3 text-[13px]">
      <b class="font-semibold">{first} said, in their start-up form</b>
      {#each hurts as h (h.prompt)}<p class="mt-1"><span class="text-muted-foreground">{h.prompt} ·</span> "{h.answer}"</p>{/each}
    </div>
  {/if}

  {#if opening}
    <!-- The program already opens with it (its first stretch): nothing to choose. -->
    <div class="rounded-[10px] border border-info/40 bg-info/5 px-3.5 py-2.5 text-[13px]">
      <b class="font-semibold">{weekRangeText(opening)} · {stretchTitle(opening)}</b>
      <p class="text-xs text-muted-foreground">Planned in the program: they find their weights first, and week {opening.to + 1} plans from what they find. You check the numbers on Today before it starts.</p>
    </div>
  {:else}
  <div class="flex flex-col gap-2" role="radiogroup" aria-label="First week">
    <span class="text-xs font-semibold text-muted-foreground">First week</span>
    {#each [{ v: true, t: "Find your weights first (1 week)", d: "A week of LogIt's Weight finder on each lift; you check what they found before the program starts." }, { v: false, t: "Start straight away", d: nothingKnown ? `With nothing to go on, the first set of each lift in week 1 finds its weight.` : "Week 1 plans from the numbers above." }] as o (o.t)}
      <button type="button" role="radio" aria-checked={findFirst === o.v} onclick={() => (findFirst = o.v)}
        class="flex flex-col gap-0.5 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors {findFirst === o.v ? 'border-foreground bg-muted' : 'border-border hover:bg-muted/50'}">
        <span class="text-[13px] font-semibold">{o.t}</span><span class="text-xs text-muted-foreground">{o.d}</span>
      </button>
    {/each}
  </div>
  {/if}
</div>
