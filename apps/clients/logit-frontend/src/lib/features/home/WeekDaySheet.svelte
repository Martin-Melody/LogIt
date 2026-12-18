<!-- A planned day before it starts (mock-up "Preview your next workout", approved 3 Dec): every exercise
     with last time beside the plan, set by set, Why?, and ⋯ to swap, change sets, move or remove it, for
     this workout or in the plan too. Opened from the Home card's exercises or a day on the week strip
     (mock-up A2: a done day opens what was done; a rest day says so). Nothing starts until Start. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { fade, slide } from "svelte/transition";
  import { ArrowDown, ArrowUp, ChevronRight, Ellipsis, Minus, Plus } from "lucide-svelte";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { menuRow, segment, segmentTrack } from "$lib/components/ui/choice";
  import LighterBlockSheet from "$lib/features/lighter/LighterBlockSheet.svelte";
  import { toast } from "$lib/components/ui/sonner/index";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";
  import { openOverlay, closeOverlay } from "$lib/stores/overlay.store";
  import { slotEntries, type WeekPlan, type WeekSlot } from "@logit/core/domain/weekPlan";
  import {
    addPlannedStrength, orderPlannedBlocks, removePlannedBlock, sortPlannedBlocks, updateSplitDay,
    plannedBlockName, type PlannedBlock, type SplitDay, type WorkoutSplit,
  } from "@logit/core/domain/WorkoutSplit";
  import {
    addedBlock, applyDayChanges, describeBlockChange, removedBlocks, withDayChange, withoutBlockChanges, type DayChange,
    dayEffort,
  } from "@logit/core/domain/dayChanges";
  import type { ProgressionOutput } from "@logit/core/domain/progression";
  import type { SetEntry, StrengthBlockData } from "@logit/core/domain/workout";
  import { formatLoad } from "@logit/core/domain/units";
  import { getExerciseHistory } from "@logit/core/usecases/progression/getExerciseHistory";
  import { get } from "svelte/store";
  import { profile } from "$lib/stores/profile.store";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { changesFor, dayChanges, setDayChanges } from "$lib/stores/dayChanges.store";
  import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { saveSplit } from "$lib/usecases/Splits/saveSplit";
  import { formatTargetReps } from "$lib/features/session/planFormat";
  import SwapSheet from "$lib/features/session/ui/SwapSheet.svelte";
  import WhySheet from "$lib/features/session/ui/WhySheet.svelte";
  import ExerciseDetailSheet from "$lib/features/exercise/components/ExerciseDetailSheet.svelte";

  const { slot, day, dayName, sessionId, isToday, onStart, onClose, week = null, todayIso = "", nextWeek = false, onMove, onOther }: {
    slot: WeekSlot | null;
    /** The plan's day on that date (planned or today), if any: the split's own, without this workout's changes. */
    day: SplitDay | null;
    dayName: string | null;
    /** The workout done that day, for a done day. */
    sessionId: string | null;
    isToday: boolean;
    onStart: (day: SplitDay) => void;
    onClose: () => void;
    /** The week the slot is in, on a plan by weekday: "Move to another day" and "Skip this day" (call A, board A2). */
    week?: WeekPlan | null;
    todayIso?: string;
    /** Show another of the date's workouts (a plan with two on one weekday). */
    onOther?: (slot: WeekSlot) => void;
    /** The slot is in next week. */
    nextWeek?: boolean;
    /** Move a day to a weekday that week only; null skips it that week. Called before onClose (the slot is still set). */
    onMove?: (dayId: string, to: number | null, said: string) => void;
  } = $props();

  // Move or skip, that week only (call A, board A2): only days still ahead, onto a free day still ahead.
  const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const canChange = $derived(!!week && !!onMove && !!slot?.dayId && (slot.state === "today" || slot.state === "planned"));
  const freeDays = $derived(week && slot ? week.slots.filter((x) => x.dateIso >= todayIso && x.state === "rest" && x.dateIso !== slot.dateIso) : []);
  const skippedHere = $derived(slot?.state === "rest" && slot.dateIso >= todayIso ? (week?.skipped?.find((x) => x.weekday === slot.weekday) ?? null) : null);
  let moving = $state(false);
  $effect(() => { void slot; moving = false; });
  const dayShort = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: "numeric" });

  $effect(() => {
    if (!slot) return;
    openOverlay();
    return () => closeOverlay();
  });

  const when = $derived(
    slot ? new Date(`${slot.dateIso}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }) : "",
  );
  const stateWord = $derived(slot?.state === "done" ? "done" : slot?.state === "rest" ? (skippedHere ? "skipped" : "rest") : isToday ? "today" : nextWeek ? "next week" : "planned");
  const planned = $derived(!!day && !!slot && slot.state !== "done" && slot.state !== "rest");
  const unit = $derived($profile.weightUnit);

  // This workout's changes, and the day with them made.
  // Loaded into the store in an effect: changesFor writes the store, which a $derived may not (state_unsafe_mutation
  // stopped the sheet opening for a day not looked at yet, e.g. next week's).
  $effect(() => { if (day) changesFor(day.id); });
  const changes = $derived(day ? ($dayChanges[day.id] ?? []) : []);
  const shown = $derived(day ? applyDayChanges(day, changes) : null);

  type Item = {
    block: PlannedBlock;
    sets: { n: number; last: string; plan: string; was?: string }[];
    suggestion: ProgressionOutput | null;
    /** The line under the name: why these numbers. */
    why: string | null;
    bodyweight: boolean;
    lastTime: string;
  };
  let items = $state<Item[]>([]);
  let loading = $state(false);

  $effect(() => {
    const d = day;
    const s = shown;
    void unit;
    if (!d || !s || !planned) { items = []; return; }
    loading = true;
    void load(d, s).finally(() => { if (day === d) loading = false; });
  });

  async function load(d: SplitDay, s: SplitDay) {
    const blocks = sortPlannedBlocks(s.blocks);
    const deps = getProgressionDeps();
    const all = deps.workoutRepo.listAllSessions();
    // One read of the history for every exercise.
    const historyDeps = { workoutRepo: { listAllSessions: () => all }, exerciseRepo: deps.exerciseRepo } as Parameters<typeof getExerciseHistory>[1];
    const [plan, lasts] = await Promise.all([
      planSplitDay(d, { splitId: get(activeSplit)?.id }),
      Promise.all(blocks.map((b) => b.type === "strength"
        ? getExerciseHistory({ id: b.exerciseId, name: b.exerciseName }, historyDeps).then((h) => h.history.at(-1)?.sets ?? []).catch(() => [] as SetEntry[])
        : Promise.resolve([] as SetEntry[]))),
    ]);
    if (day !== d) return;
    // The workout's blocks come in the day's order (splitDaySession), so they line up with it.
    items = blocks.map((block, i) => {
      const wb = plan.session.blocks[i];
      const suggestion = wb ? (plan.suggestions[wb.id] ?? null) : null;
      const bodyweight = !!suggestion?.bodyweightLoad;
      const done = lasts[i]!.filter((x) => x.setType !== "warmup" && x.completed !== false && x.reps > 0).sort((a, b) => a.orderIndex - b.orderIndex);
      const working = wb?.type === "strength" ? (wb.data as StrengthBlockData).sets.filter((x) => x.setType !== "warmup") : [];
      const last = done.map((x) => `${formatLoad(x.weight, unit, bodyweight, { withUnit: false })} × ${x.reps}`);
      const sets = Array.from({ length: working.length }, (_, j) => {
        const w = working[j]!;
        const t = w.target ?? { reps: w.reps, weight: w.weight };
        const load = t.weight || bodyweight ? `${formatLoad(t.weight ?? 0, unit, bodyweight)} × ` : "× ";
        return { n: j + 1, last: last[j] ?? "", plan: t.reps ? `${load}${formatTargetReps(t)}` : "", ...(w.lighter ? { was: formatLoad(w.lighter.fromKg, unit, bodyweight) } : {}) };
      });
      // Planned lighter for a while: say that, not the app's "went well, so it goes up" (round 30, Jess at 70%).
      const light = working.find((x) => x.lighter)?.lighter;
      const why = light ? `${light.pct}% while it's lighter` : (suggestion?.change?.detail ?? null);
      return { block, sets, suggestion, why, bodyweight, lastTime: last.length ? `Last time ${last.join(" · ")}` : "" };
    });
  }

  const setCount = $derived(items.reduce((n, x) => n + x.sets.length, 0));
  const removed = $derived(day ? removedBlocks(day, changes) : []);

  // ── Changes ────────────────────────────────────────────────────────────────
  let menuFor = $state<Item | null>(null);
  let scope = $state<"workout" | "plan">("workout");
  const added = (b: PlannedBlock) => changes.some((c) => c.kind === "add" && c.block.id === b.id);
  const menuIndex = $derived(menuFor && shown ? sortPlannedBlocks(shown.blocks).findIndex((b) => b.id === menuFor!.block.id) : -1);
  const menuSets = $derived(menuFor ? Math.max(1, menuFor.sets.length) : 0);
  let swapFor = $state<Item | null>(null);
  // Not reactive: picking closes the sheet (swapFor goes null) before the swap runs.
  let swapTarget: Item | null = null;
  let adding = $state(false);
  let whyFor = $state<Item | null>(null);
  let detail = $state<{ id: string; tab: "settings" | "progress" } | null>(null);

  function openMenu(item: Item) {
    scope = "workout";
    menuFor = item;
  }

  function forWorkout(change: DayChange) {
    if (!day) return;
    setDayChanges(day.id, withDayChange(changes, change));
  }

  /** "Change the plan too": the split changes (with Undo), and this workout's change of that kind goes. */
  async function forPlan(fn: (d: SplitDay) => SplitDay, kind: DayChange["kind"], blockId: string, said: string) {
    const split = get(activeSplit);
    if (!day || !split) return;
    const before: WorkoutSplit = split;
    try {
      await saveSplit(updateSplitDay(split, day.id, fn));
      setDayChanges(day.id, changes.filter((c) => !(c.kind === kind && "blockId" in c && c.blockId === blockId)));
      await activeSplit.load();
      toast(`${split.name}: ${said}`, { action: { label: "Undo", onClick: () => void saveSplit(before).then(() => activeSplit.load()) } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the plan");
    }
  }

  /** A planned exercise on a day, patched (the plan's own copy). */
  const patchBlock = (d: SplitDay, id: string, patch: Partial<PlannedBlock>): SplitDay =>
    ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as PlannedBlock) : b)) });

  async function setSets(item: Item, sets: number) {
    const b = item.block;
    if (b.type !== "strength" || sets < 1 || sets > 20) return;
    if (scope === "plan" && !added(b) && day) {
      const own = day.blocks.find((x) => x.id === b.id);
      await forPlan((d) => patchBlock(d, b.id, { targets: { ...(own?.type === "strength" ? own.targets : {}), sets } }),
        "sets", b.id, `${b.exerciseName} has ${sets} ${sets === 1 ? "set" : "sets"}`);
    } else if (added(b)) {
      setDayChanges(day!.id, changes.map((c) => (c.kind === "add" && c.block.id === b.id ? { ...c, block: { ...c.block, targets: { ...c.block.targets, sets } } } : c)));
    } else forWorkout({ kind: "sets", blockId: b.id, sets });
    menuFor = menuFor ? { ...menuFor, sets: Array.from({ length: sets }, (_, j) => menuFor!.sets[j] ?? { n: j + 1, last: "", plan: "" }) } : null;
  }

  async function move(item: Item, by: -1 | 1) {
    if (!day || !shown) return;
    if (scope === "plan" && !added(item.block)) {
      const ids = sortPlannedBlocks(day.blocks).map((b) => b.id);
      const i = ids.indexOf(item.block.id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      await forPlan((d) => orderPlannedBlocks(d, ids), "order", item.block.id, `${plannedBlockName(item.block)} moved ${by < 0 ? "up" : "down"}`);
      return;
    }
    const ids = sortPlannedBlocks(shown.blocks).map((b) => b.id);
    const i = ids.indexOf(item.block.id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    forWorkout({ kind: "order", ids });
  }

  async function remove(item: Item) {
    if (!day) return;
    const b = item.block;
    menuFor = null;
    if (added(b)) setDayChanges(day.id, withoutBlockChanges(changes, b.id));
    else if (scope === "plan") await forPlan((d) => removePlannedBlock(d, b.id), "remove", b.id, `${plannedBlockName(b)} taken out`);
    else forWorkout({ kind: "remove", blockId: b.id });
  }

  async function swap(item: Item, sel: { name: string; exerciseId?: string }, inPlan: boolean) {
    if (!day) return;
    const b = item.block;
    if (b.type !== "strength") return;
    if (added(b)) {
      setDayChanges(day.id, changes.map((c) => (c.kind === "add" && c.block.id === b.id ? { ...c, block: { ...c.block, exerciseName: sel.name, exerciseId: sel.exerciseId } } : c)));
      return;
    }
    // The split's own exercise is the one the plan changes; a swap for this workout keeps it underneath.
    const own = day.blocks.find((x) => x.id === b.id);
    if (inPlan && own?.type === "strength") {
      await forPlan((d) => patchBlock(d, b.id, { exerciseName: sel.name, exerciseId: sel.exerciseId }),
        "swap", b.id, `${own.exerciseName} is now ${sel.name}`);
    } else forWorkout({ kind: "swap", blockId: b.id, exerciseName: sel.name, exerciseId: sel.exerciseId });
  }

  async function add(sel: { name: string; exerciseId?: string }, inPlan: boolean) {
    if (!day) return;
    if (inPlan) {
      const split = get(activeSplit);
      if (!split) return;
      await forPlan(() => addPlannedStrength(split, day.id, { exerciseName: sel.name, exerciseId: sel.exerciseId }).days.find((x) => x.id === day.id)!,
        "add", "", `${sel.name} added`);
    } else forWorkout({ kind: "add", block: addedBlock(sel.name, sel.exerciseId) });
  }

  // Today's effort (mock-up "How hard was that?", board 3): this workout's weights at a share of the plan.
  const EFFORTS = [100, 90, 80, 70];
  let lighterOpen = $state(false);
  const effort = $derived(dayEffort(changes));
  function setEffort(pct: number) {
    if (!day) return;
    setDayChanges(day.id, pct >= 100 ? changes.filter((c) => c.kind !== "effort") : withDayChange(changes, { kind: "effort", pct }));
  }

  function undo(blockId: string) {
    if (day) setDayChanges(day.id, withoutBlockChanges(changes, blockId));
  }

  const exerciseIdOf = (b: PlannedBlock) => (b.type === "strength" ? b.exerciseId : undefined);
</script>

{#if slot}
  <button type="button" class="fixed inset-0 z-40 bg-black/40" onclick={onClose} aria-label="Close" transition:fade={{ duration: 150 }}></button>
  <div
    class="fixed bottom-0 left-0 right-0 z-50 mx-auto flex max-h-[92dvh] max-w-[500px] flex-col gap-3.5 rounded-t-2xl border-t border-border bg-card px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5"
    role="dialog"
    aria-modal="true"
    aria-label={when}
    use:sheetDrag={{ onDismiss: onClose }}
    use:backDismiss={onClose}
    transition:sheetUp
  >
    <div class="flex flex-col gap-0.5">
      <span class="text-xs text-muted-foreground">{when} · {stateWord}</span>
      <h2 class="text-xl font-bold tracking-tight">{slot.state === "rest" ? "Rest day" : (dayName ?? "Workout")}</h2>
      {#if planned && items.length}
        <span class="text-[13px] text-muted-foreground">{items.length} {items.length === 1 ? "exercise" : "exercises"}{setCount ? ` · ${setCount} sets` : ""}</span>
      {/if}
    </div>

    {#if onOther && slot.others?.length}
      {@const all = slotEntries(slot)}
      <div class="flex flex-col gap-1.5">
        <span class="text-xs text-muted-foreground">Also this day</span>
        {#each all.slice(1) as e (e.dayId)}
          <button type="button" class="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3 text-left text-sm font-medium"
            onclick={() => onOther({ dateIso: slot.dateIso, weekday: slot.weekday, ...e, others: all.filter((x) => x !== e) })}>
            <span class="min-w-0 truncate">{e.dayName ?? "Workout"}</span>
            <span class="shrink-0 text-[13px] font-normal text-muted-foreground">{e.state === "done" ? "Done" : "To do"}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if slot.state === "rest" && skippedHere}
      <p class="text-sm text-muted-foreground">{skippedHere.dayName} is skipped this week. Next week it's back on {LONG[skippedHere.weekday]}.</p>
      <button type="button" class="h-11 rounded-lg border border-border text-sm font-medium" onclick={() => { const s = skippedHere!; onMove?.(s.dayId, s.weekday, `${s.dayName} is back on ${LONG[s.weekday]}`); onClose(); }}>Put it back</button>
    {:else if slot.state === "rest"}
      <p class="text-sm text-muted-foreground">Nothing planned. Rest is part of the plan.</p>
    {:else if slot.state === "done"}
      <p class="text-sm text-muted-foreground">Done that day.</p>
      {#if sessionId}
        <!-- The link is read before closing: closing clears the slot, and with it sessionId (it went to /sessions/null). -->
        <button type="button" class="h-11 rounded-lg border border-border text-sm font-medium" onclick={() => { const href = `/sessions/${sessionId}`; onClose(); void goto(href); }}>Open the workout</button>
      {/if}
    {:else}
      {#if day}
        <div class="flex flex-col gap-2 rounded-[14px] border border-border bg-background/40 p-3">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-[15px] font-medium">{isToday ? "Today's effort" : "Effort that day"}</span>
            <span class="text-[13px] text-muted-foreground">{effort < 100 ? `${effort}% of planned weights` : "As planned"}</span>
          </div>
          <div class={segmentTrack} role="radiogroup" aria-label="Today's effort">
            {#each EFFORTS as p (p)}
              <button type="button" role="radio" aria-checked={effort === p} class={segment(effort === p)} onclick={() => setEffort(p)}>{p}%</button>
            {/each}
          </div>
          {#if effort < 100}
            <p class="text-xs text-muted-foreground" transition:slide={{ duration: 160 }}>Same sets and reps, lighter weights, rounded down. A lighter day won't lower your next plan, and it won't ask how hard its sets were. Only this workout.</p>
          {/if}
          <button type="button" class="h-10 rounded-[10px] border border-input text-[13px] font-medium" onclick={() => (lighterOpen = true)}>Keep it lighter for a while…</button>
        </div>
      {/if}
      <div class="-mx-4 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-4" data-sheet-scroll>
        {#if !items.length && loading}
          {#each sortPlannedBlocks(shown?.blocks ?? []) as b (b.id)}
            <div class="h-[118px] animate-pulse rounded-[14px] bg-muted/50" aria-hidden="true"></div>
          {/each}
        {/if}
        {#each items as item (item.block.id)}
          {@const note = day ? describeBlockChange(day, changes, item.block.id) : null}
          <section class="flex flex-col gap-2 rounded-[14px] border border-border bg-background/40 p-3" aria-label={plannedBlockName(item.block)} transition:slide={{ duration: 180 }}>
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 flex-col">
                <span class="truncate text-base font-semibold">{plannedBlockName(item.block)}</span>
                {#if item.why}<span class="line-clamp-2 text-xs text-muted-foreground">{item.why}</span>{/if}
              </div>
              {#if item.block.type === "strength"}
                <div class="flex shrink-0 gap-1.5">
                  {#if item.suggestion?.reasoning}
                    <button type="button" class="h-9 rounded-[10px] border border-input px-3 text-[13px] font-medium" onclick={() => (whyFor = item)}>Why?</button>
                  {/if}
                  <button type="button" class="flex size-9 items-center justify-center rounded-[10px] border border-input" aria-label="More for {plannedBlockName(item.block)}" onclick={() => openMenu(item)}>
                    <Ellipsis class="size-4" />
                  </button>
                </div>
              {/if}
            </div>
            {#if note}
              <div class="flex items-center justify-between gap-2 rounded-lg bg-info/10 py-1 pl-2.5 pr-1 text-xs text-info" transition:slide={{ duration: 160 }}>
                <span>{note}</span>
                <button type="button" class="h-8 shrink-0 rounded-md px-2 font-semibold" onclick={() => undo(item.block.id)}>Undo</button>
              </div>
            {/if}
            {#if item.sets.length}
              <div class="grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-sm tabular-nums">
                <span class="text-[11px] text-muted-foreground">#</span><span class="text-[11px] text-muted-foreground">Last</span><span class="text-[11px] text-muted-foreground">Plan</span>
                {#each item.sets as s (s.n)}
                  <span class="text-muted-foreground">{s.n}</span>
                  <span class="truncate text-muted-foreground">{s.last || "–"}</span>
                  <span class="truncate font-semibold text-sky-700 dark:text-sky-300">{s.plan || "–"}{#if s.was}<span class="ml-1.5 text-xs font-normal text-muted-foreground line-through">{s.was}</span>{/if}</span>
                {/each}
              </div>
            {/if}
          </section>
        {/each}
        {#each removed as r (r.id)}
          <div class="flex items-center justify-between gap-2 rounded-[14px] border border-dashed border-border px-3 py-1.5 text-sm text-muted-foreground" transition:slide={{ duration: 160 }}>
            <span class="truncate">{r.name} taken out for this workout</span>
            <button type="button" class="h-9 shrink-0 rounded-md px-2 text-[13px] font-semibold text-info" onclick={() => undo(r.id)}>Undo</button>
          </div>
        {/each}
        {#if day}
          <button type="button" class="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-input text-sm font-medium text-muted-foreground" onclick={() => (adding = true)}>
            <Plus class="size-4" aria-hidden="true" /> Add an exercise
          </button>
        {/if}
      </div>
      {#if nextWeek && day}
        <p class="text-xs text-muted-foreground">Weights are a guess until the workouts before it are done.</p>
      {/if}
      {#if canChange && day}
        <div class="flex flex-col">
          <button type="button" class={menuRow} aria-expanded={moving} disabled={!freeDays.length} onclick={() => (moving = !moving)}>
            <span class="flex-1 font-medium">Move to another day</span>
            <span class="text-[13px] text-muted-foreground">{freeDays.length ? `${nextWeek ? "next" : "this"} week only` : "no free day left"}</span>
          </button>
          {#if moving}
            <div class="grid grid-cols-4 gap-1.5 pb-2" role="group" aria-label="Move {dayName ?? 'it'} to" transition:slide={{ duration: 160 }}>
              {#each freeDays as f (f.dateIso)}
                <button type="button" class="h-11 rounded-[10px] border border-border text-[13px] font-medium" onclick={() => { onMove?.(day.id, f.weekday, `${dayName ?? "It"} moved to ${LONG[f.weekday]}`); onClose(); }}>{SHORT[f.weekday]} {dayShort(f.dateIso)}</button>
              {/each}
            </div>
          {/if}
          <button type="button" class="{menuRow} border-b" onclick={() => { onMove?.(day.id, null, `${dayName ?? "It"} skipped ${nextWeek ? "next" : "this"} week`); onClose(); }}>
            <span class="flex-1 font-medium">Skip this day</span>
            <span class="text-[13px] text-muted-foreground">the week keeps its shape</span>
          </button>
        </div>
      {/if}
      {#if day}
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={onClose}>Close</button>
          <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { const d = day; onClose(); onStart(d); }}>
            {isToday ? `Start ${dayName ?? "it"}` : "Start it now"}
          </button>
        </div>
      {/if}
    {/if}
  </div>
{/if}

<!-- ⋯ on an exercise: this workout, or the plan too. -->
<Dialog.Root open={!!menuFor} onOpenChange={(v) => { if (!v) menuFor = null; }}>
  <Dialog.Content sheet class="flex flex-col gap-3 bg-card">
    {#if menuFor}
      {@const item = menuFor}
      {@const isAdded = added(item.block)}
      <div class="flex flex-col gap-0.5 pr-8">
        <Dialog.Title class="text-[19px] font-semibold">{plannedBlockName(item.block)}</Dialog.Title>
        <Dialog.Description class="text-[13px]">{dayName ?? "Workout"} · {stateWord}</Dialog.Description>
      </div>
      {#if !isAdded}
        <div class={segmentTrack} role="group" aria-label="What it changes">
          <button type="button" class={segment(scope === "workout")} aria-pressed={scope === "workout"} onclick={() => (scope = "workout")}>This workout</button>
          <button type="button" class={segment(scope === "plan")} aria-pressed={scope === "plan"} onclick={() => (scope = "plan")}>Change the plan too</button>
        </div>
      {/if}
      <div class="flex flex-col">
        <button type="button" class="flex min-h-14 items-center gap-3 border-t border-border px-1 text-left first:border-t-0" onclick={() => { swapTarget = item; swapFor = item; menuFor = null; }}>
          <span class="flex-1 text-[15px] font-medium">Swap for another exercise</span>
          <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
        <div class="flex min-h-14 items-center gap-3 border-t border-border px-1">
          <span class="flex-1 text-[15px] font-medium">Sets</span>
          <button type="button" class="flex size-10 items-center justify-center rounded-[10px] border border-input disabled:opacity-40" aria-label="One set fewer" disabled={menuSets <= 1} onclick={() => void setSets(item, menuSets - 1)}><Minus class="size-4" /></button>
          <span class="w-6 text-center text-base font-semibold tabular-nums" aria-live="polite">{menuSets}</span>
          <button type="button" class="flex size-10 items-center justify-center rounded-[10px] border border-input disabled:opacity-40" aria-label="One more set" disabled={menuSets >= 20} onclick={() => void setSets(item, menuSets + 1)}><Plus class="size-4" /></button>
        </div>
        <div class="flex min-h-14 items-center gap-3 border-t border-border px-1">
          <span class="flex-1 text-[15px] font-medium">Move</span>
          <button type="button" class="flex h-10 items-center gap-1.5 rounded-[10px] border border-input px-3 text-sm disabled:opacity-40" disabled={menuIndex <= 0} onclick={() => void move(item, -1)}><ArrowUp class="size-4" aria-hidden="true" /> Up</button>
          <button type="button" class="flex h-10 items-center gap-1.5 rounded-[10px] border border-input px-3 text-sm disabled:opacity-40" disabled={menuIndex < 0 || menuIndex >= (shown?.blocks.length ?? 0) - 1} onclick={() => void move(item, 1)}><ArrowDown class="size-4" aria-hidden="true" /> Down</button>
        </div>
        {#if exerciseIdOf(item.block)}
          <button type="button" class="flex min-h-14 items-center gap-3 border-t border-border px-1 text-left" onclick={() => { detail = { id: exerciseIdOf(item.block)!, tab: "settings" }; menuFor = null; }}>
            <span class="flex-1 text-[15px] font-medium">Change how it plans</span>
            <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
          <button type="button" class="flex min-h-14 items-center gap-3 border-t border-border px-1 text-left" onclick={() => { detail = { id: exerciseIdOf(item.block)!, tab: "progress" }; menuFor = null; }}>
            <span class="flex-1 text-[15px] font-medium">Exercise history</span>
            <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
        {/if}
        <button type="button" class="flex min-h-14 items-center gap-3 border-t border-border px-1 text-left text-destructive" onclick={() => void remove(item)}>
          <span class="flex-1 text-[15px] font-medium">{isAdded || scope === "workout" ? "Take out of this workout" : "Take out of the plan"}</span>
        </button>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>

{#if swapFor && swapFor.block.type === "strength"}
  {@const item = swapFor}
  <SwapSheet
    open={!!swapFor}
    onOpenChange={(v) => { if (!v) swapFor = null; }}
    exerciseName={item.block.type === "strength" ? item.block.exerciseName : ""}
    exerciseId={exerciseIdOf(item.block)}
    canChangePlan={!added(item.block)}
    splitId={$activeSplit?.id}
    todayLabel="This workout"
    subtitle="Its plan is worked out from your history with the new exercise."
    onPick={(sel, inPlan) => (swapTarget ? swap(swapTarget, sel, inPlan) : undefined)}
  />
{/if}

{#if adding}
  {@const lastBlock = sortPlannedBlocks(shown?.blocks ?? []).filter((b) => b.type === "strength").at(-1)}
  <SwapSheet
    open={adding}
    onOpenChange={(v) => (adding = v)}
    title="Add to {dayName ?? 'this workout'}"
    subtitle="It goes at the end."
    exerciseName={lastBlock?.type === "strength" ? lastBlock.exerciseName : ""}
    exerciseId={lastBlock ? exerciseIdOf(lastBlock) : undefined}
    canChangePlan
    todayLabel="This workout"
    onPick={(sel, inPlan) => add(sel, inPlan)}
  />
{/if}

{#if whyFor?.suggestion?.reasoning}
  <WhySheet
    open={!!whyFor}
    onOpenChange={(v) => { if (!v) whyFor = null; }}
    exerciseName={plannedBlockName(whyFor.block)}
    suggestion={whyFor.suggestion}
    lastTime={whyFor.lastTime}
    weightUnit={unit}
    bodyweight={whyFor.bodyweight}
    onSettings={exerciseIdOf(whyFor.block) ? () => { detail = { id: exerciseIdOf(whyFor!.block)!, tab: "settings" }; whyFor = null; } : undefined}
  />
{/if}

<ExerciseDetailSheet exerciseId={detail?.id ?? null} tab={detail?.tab ?? "auto"} onClose={() => { detail = null; if (day && shown) void load(day, shown); }} />

<LighterBlockSheet open={lighterOpen} onOpenChange={(v) => (lighterOpen = v)} seed={{ allLifts: true, pct: effort < 100 ? effort : 70 }} />
