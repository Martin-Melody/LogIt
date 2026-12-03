<script lang="ts">
  import { nameMatches } from "@logit/core/domain/exercise";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { ChevronRight, Plus, Repeat, Search } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import type { Exercise } from "@logit/core/domain/exercise";
  import { placeCanDo, type Place } from "@logit/core/domain/place";
  import type { StrengthBlockData } from "@logit/core/domain/workout";
  import { loadLibrary } from "$lib/data/library/library";
  import { getWorkoutRepo } from "$lib/data/repoProvider";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { profile } from "$lib/stores/profile.store";
  import { setsLine } from "$lib/features/session/planFormat";
  import { usualSwap, USUAL_SWAP_TIMES } from "@logit/core/domain/usualSwap";

  // Swap an exercise (design canvas S-swap): exercises for the same muscles first, with what
  // you did last time; "Just today" or "Change the plan too" (the split day it came from).
  const {
    open,
    onOpenChange,
    exerciseName,
    exerciseId,
    place = null,
    doneCount = 0,
    totalCount = 0,
    canChangePlan = false,
    splitId,
    todayLabel = "Just today",
    title,
    subtitle: subtitleText,
    onPick,
  }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    exerciseName: string;
    exerciseId?: string;
    /** Where they are: suggestions they can't do there are left out (call 9). */
    place?: Place | null;
    doneCount?: number;
    totalCount?: number;
    /** The workout came from a split day, so the plan can change too. */
    canChangePlan?: boolean;
    /** The split the plan comes from: the same swap made the last few times it planned this exercise is offered first. */
    splitId?: string;
    /** "Just today" in a workout, "This workout" in the preview of one. */
    todayLabel?: string;
    /** Used to pick an exercise rather than swap one (a plugin block's lift). */
    title?: string;
    subtitle?: string;
    onPick: (selection: { name: string; exerciseId?: string }, changePlan: boolean) => void | Promise<void>;
  } = $props();

  let query = $state("");
  let changePlan = $state(false);
  let library = $state<Exercise[]>([]);
  let lastTimes = $state(new Map<string, string>());
  // High Row → T-Bar Row three times in a row (Martin, 3 Dec): offered first, and to put in the plan.
  let usual = $state<{ name: string; exerciseId?: string } | null>(null);

  $effect(() => {
    if (!open) {
      query = "";
      changePlan = false;
      usual = null;
      return;
    }
    void loadLibrary("strength").then((e) => (library = e.map((x) => x.item as Exercise))).catch(() => (library = []));
    void getWorkoutRepo().listRecentSessions({ limit: 30 }).then((sessions) => {
      const out = new Map<string, string>();
      for (const s of sessions) for (const b of s.blocks) {
        if (b.type !== "strength") continue;
        const d = b.data as StrengthBlockData;
        const key = d.exerciseId ?? d.exerciseName.toLowerCase();
        if (out.has(key)) continue;
        const done = d.sets.filter((x) => x.completed && x.setType !== "warmup" && x.reps > 0);
        if (done.length) out.set(key, `Last time ${setsLine(done, $profile.weightUnit)}`);
      }
      lastTimes = out;
      usual = splitId && canChangePlan ? usualSwap(sessions, splitId, { name: exerciseName, exerciseId }) : null;
    }).catch(() => {});
  });

  const current = $derived(library.find((e) => e.id === exerciseId || e.name.toLowerCase() === exerciseName.toLowerCase()));
  const muscle = $derived(current?.primaryMuscles?.[0] ?? null);
  const q = $derived(query.trim().toLowerCase());
  const isUsual = (e: { id: string; name: string }) => !!usual && (usual.exerciseId ? e.id === usual.exerciseId : e.name.toLowerCase() === usual.name.toLowerCase());
  const others = $derived(library.filter((e) => e.id !== current?.id && e.name.toLowerCase() !== exerciseName.toLowerCase() && !isUsual(e)));
  const sameMuscles = $derived(
    muscle
      ? others
          .filter((e) => e.primaryMuscles?.includes(muscle) && (!place || placeCanDo(place, e)))
          .sort((a, b) => Number(lastTimes.has(b.id)) - Number(lastTimes.has(a.id)))
          .slice(0, 12)
      : [],
  );
  const results = $derived(q ? others.filter((e) => nameMatches(e.name, q)).slice(0, 30) : []);
  const shown = $derived(q ? results : sameMuscles);
  const subtitle = $derived(
    subtitleText ?? (doneCount > 0 && doneCount < totalCount
      ? `The ${doneCount === 1 ? "set" : `${doneCount} sets`} done stay as ${exerciseName}. The rest move over.`
      : doneCount > 0 ? `The sets done stay as ${exerciseName}.` : "Your plan moves over to the new exercise."),
  );

  async function pick(sel: { name: string; exerciseId?: string }, plan = changePlan) {
    onOpenChange(false);
    await onPick(sel, plan);
  }
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet class="top-24 flex max-h-none flex-col gap-3 bg-card" onOpenAutoFocus={(e) => e.preventDefault()}>
    <div class="flex flex-col gap-0.5 pr-8">
      <Dialog.Title class="text-[19px] font-semibold">{title ?? `Instead of ${exerciseName}`}</Dialog.Title>
      <Dialog.Description class="text-[13px]">{subtitle}</Dialog.Description>
    </div>
    <label class="flex h-12 shrink-0 items-center gap-2.5 rounded-xl border border-input bg-background px-3.5 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
      <Search class="h-4 w-4 shrink-0" />
      <input bind:value={query} type="search" placeholder="Search exercises" aria-label="Search exercises"
        class="h-full min-w-0 flex-1 bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none" />
    </label>
    {#if canChangePlan}
      <div class={segmentTrack} role="group" aria-label="How long">
        <button type="button" class={segment(!changePlan)} aria-pressed={!changePlan} onclick={() => (changePlan = false)}>{todayLabel}</button>
        <button type="button" class={segment(changePlan)} aria-pressed={changePlan} onclick={() => (changePlan = true)}>Change the plan too</button>
      </div>
      {#if usual && !q}
        <div class="flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/10 p-3" transition:slide={{ duration: 180 }}>
          <Repeat class="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <p class="text-sm leading-snug">You've done {usual.name} instead of {exerciseName} the last {USUAL_SWAP_TIMES} times.</p>
            <button type="button" class="h-9 self-start rounded-[10px] border border-info px-3.5 text-sm font-semibold text-info" onclick={() => void pick(usual!, true)}>Put {usual.name} in the plan</button>
          </div>
        </div>
      {/if}
    {/if}

    <div class="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
      {#if usual && !q}
        <h3 class="mb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">You usually pick</h3>
        <button type="button" class="mb-3 flex min-h-[60px] w-full items-center gap-3 px-1 text-left" onclick={() => void pick(usual!)}>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-[15px] font-semibold">{usual.name}</span>
            <span class="truncate text-xs text-muted-foreground tabular-nums">{lastTimes.get(usual.exerciseId ?? usual.name.toLowerCase()) ?? ""}</span>
          </span>
          <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      {/if}
      {#if !q && sameMuscles.length}
        <h3 class="mb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">Same muscles</h3>
      {/if}
      <div class="flex flex-col">
        {#each shown as e (e.id)}
          <button type="button" class="flex min-h-[60px] w-full items-center gap-3 border-t border-border px-1 text-left first:border-t-0" onclick={() => void pick({ name: e.name, exerciseId: e.id })}>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate text-[15px]">{e.name}</span>
              <span class="truncate text-xs text-muted-foreground tabular-nums">{lastTimes.get(e.id) ?? ([e.primaryMuscles?.[0], e.equipment].filter(Boolean).join(" · ") || "Never done · LogIt picks a start weight")}</span>
            </span>
            <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        {/each}
        {#if q && !results.some((e) => e.name.toLowerCase() === q)}
          <button type="button" class="flex min-h-14 w-full items-center gap-3 border-t border-border px-1 text-left" onclick={() => void pick({ name: query.trim() })}>
            <Plus class="h-4 w-4 shrink-0 text-muted-foreground" />
            <span class="truncate text-[15px]">Use “{query.trim()}”, a new exercise</span>
          </button>
        {/if}
        {#if !q && !sameMuscles.length}
          <p class="py-6 text-center text-sm text-muted-foreground">Search for the exercise to do instead.</p>
        {/if}
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>
