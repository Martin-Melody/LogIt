<script lang="ts">
  import { openAllSignal } from "$lib/features/session/openAll";
  import { foldFor } from "$lib/features/session/stage";
  import { untrack } from "svelte";
  import { Plus, Trash2, Timer, Ruler, GripVertical, ChevronDown, ChevronRight, MoreHorizontal, Link2, ArrowDownUp, Check } from "lucide-svelte";
  import { addButton } from "$lib/components/ui/choice";
  import ActionSheet, { type ActionItem } from "$lib/components/ActionSheet.svelte";
  import { blockProgress } from "$lib/features/session/stage";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import { createId } from "@logit/core/domain/ids";
  import { get } from "svelte/store";
  import { profile } from "$lib/stores/profile.store";
  import type { CardioBlockData, CardioInterval, WorkoutSession } from "@logit/core/domain/workout";
  import type { BlockBaseProps } from "$lib/features/session/blocks/types";
  import { justAdded } from "../justAdded";
  import CoachWords from "$lib/features/session/ui/CoachWords.svelte";
  import { coachFor } from "$lib/features/coaching/coachCache.svelte";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { distanceInputValue, formatDistance, parseDistance, parseDuration } from "./cardioInput";
  import { findBuiltinCardio, type CardioActivity, type CardioMeasure } from "@logit/core/domain/cardioActivity";
  import { lastCardioIntervals } from "@logit/core/domain/exerciseHistory";
  import { formatWeight, fromDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { reveal } from "$lib/transitions";
  import { loadLibrary } from "$lib/data/library/library";
  import { getWorkoutRepo } from "$lib/data/repoProvider";

  const {
    blockId,
    data,
    saving,
    grouped = false,
    stage,
    onReorder,
    gripAction,
    onGroup,
    onDelete,
    onMutate,
  }: BlockBaseProps<CardioBlockData> = $props();

  const isNew = untrack(() => justAdded.delete(blockId));
  let collapsed = $state(
    untrack(() => stage) ? !isNew && foldFor(untrack(() => stage)!, get(profile).blocksCollapsedByDefault) : get(profile).blocksCollapsedByDefault && !isNew,
  );

  // Done and upcoming blocks fold, the one you're on opens (stage.ts); a tap overrides until the stage changes.
  let seenStage = untrack(() => stage);
  $effect(() => {
    const st = stage;
    untrack(() => {
      if (!st || st === seenStage) return;
      seenStage = st;
      collapsed = foldFor(st, get(profile).blocksCollapsedByDefault);
    });
  });

  // "Open every exercise" in the workout menu.
  let seenOpenAll = get(openAllSignal);
  $effect(() => {
    const n = $openAllSignal;
    untrack(() => {
      if (n === seenOpenAll) return;
      seenOpenAll = n;
      collapsed = false;
    });
  });
  const unit = get(profile).weightUnit === "lbs" ? "mi" : "km";

  function sortByOrder(a: { orderIndex: number }, b: { orderIndex: number }) {
    return a.orderIndex - b.orderIndex;
  }

  function formatDuration(ms: number | null): string {
    if (!ms) return "—";
    const totalSecs = Math.round(ms / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function durationInputValue(ms: number | null): string {
    if (!ms) return "";
    const totalSecs = Math.round(ms / 1000);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return s ? `${m}:${String(s).padStart(2, "0")}` : String(m);
  }

  function updateCardioBlock(
    s: WorkoutSession,
    updater: (current: CardioBlockData) => CardioBlockData,
  ) {
    const idx = s.blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return s;
    const current = s.blocks[idx].data as CardioBlockData;
    return { ...s, blocks: s.blocks.map((b, i) => i === idx ? { ...b, data: updater(current) } : b) };
  }

  async function addInterval() {
    await onMutate((s) =>
      updateCardioBlock(s, (current) => {
        const newInterval: CardioInterval = {
          id: createId("ci"),
          orderIndex: current.intervals.length,
          durationMs: null,
          distanceM: null,
          note: null,
        };
        return { ...current, intervals: [...current.intervals, newInterval] };
      }),
    );
    if (collapsed) collapsed = false;
  }

  // A run added mid-workout starts with one interval to fill in, not "+ Add first interval".
  if (isNew && untrack(() => data.intervals.length === 0)) void addInterval();

  async function updateInterval(intervalId: string, patch: Partial<CardioInterval>) {
    await onMutate((s) =>
      updateCardioBlock(s, (current) => ({
        ...current,
        intervals: current.intervals.map((iv) => iv.id === intervalId ? { ...iv, ...patch } : iv),
      })),
    );
  }

  async function removeInterval(intervalId: string) {
    await onMutate((s) =>
      updateCardioBlock(s, (current) => {
        const filtered = current.intervals.filter((iv) => iv.id !== intervalId);
        return { ...current, intervals: filtered.map((iv, i) => ({ ...iv, orderIndex: i })) };
      }),
    );
  }

  async function renameActivity(name: string) {
    await onMutate((s) =>
      updateCardioBlock(s, (current) => ({ ...current, activityName: name.trim() })),
    );
  }

  const ui = $state({ editing: false, draft: "" });
  let confirmRemove = $state(false);
  let nameInput = $state<HTMLInputElement | null>(null);
  $effect(() => { if (ui.editing) nameInput?.focus(); });

  function startEdit() { ui.draft = data.activityName; ui.editing = true; }
  async function commitEdit() {
    const next = ui.draft.trim();
    ui.editing = false;
    if (next && next !== data.activityName) await renameActivity(next);
  }

  // ── Interval drag-to-reorder ──────────────────────────────────────────────

  let ivDragId = $state<string | null>(null);
  let ivDragFromIdx = $state(-1);
  let ivDragToIdx = $state(-1);
  let ivDragStartY = $state(0);
  let ivListEl = $state<HTMLElement | null>(null);

  function liveIvOrder(sorted: CardioInterval[]): CardioInterval[] {
    if (!ivDragId || ivDragFromIdx === ivDragToIdx) return sorted;
    const result = [...sorted];
    const [item] = result.splice(ivDragFromIdx, 1);
    result.splice(ivDragToIdx, 0, item!);
    return result;
  }

  async function commitIvDrag() {
    const from = ivDragFromIdx;
    const to = ivDragToIdx;
    ivDragId = null;
    ivDragFromIdx = -1;
    ivDragToIdx = -1;
    if (from === to || from === -1) return;

    await onMutate((s) =>
      updateCardioBlock(s, (current) => {
        const sorted = [...current.intervals].sort(sortByOrder);
        const reordered = [...sorted];
        const [item] = reordered.splice(from, 1);
        reordered.splice(to, 0, item!);
        return {
          ...current,
          intervals: current.intervals.map((iv) => {
            const newIdx = reordered.findIndex((r) => r.id === iv.id);
            return newIdx !== -1 ? { ...iv, orderIndex: newIdx } : iv;
          }),
        };
      }),
    );
  }

  function ivGripAction(node: HTMLElement, ivId: string) {
    let currentId = ivId;

    function startDrag(clientY: number) {
      const sorted = [...data.intervals].sort(sortByOrder);
      const idx = sorted.findIndex((iv) => iv.id === currentId);
      if (idx === -1) return false;
      ivDragId = currentId;
      ivDragFromIdx = idx;
      ivDragToIdx = idx;
      ivDragStartY = clientY;
      return true;
    }

    function moveDrag(clientY: number) {
      if (ivDragId !== currentId) return;
      const total = data.intervals.length || 1;
      const rowH = ivListEl ? ivListEl.getBoundingClientRect().height / total : 44;
      const newIdx = Math.max(0, Math.min(total - 1, Math.round(ivDragFromIdx + (clientY - ivDragStartY) / rowH)));
      if (newIdx !== ivDragToIdx) ivDragToIdx = newIdx;
    }

    function onTouchStart(e: TouchEvent) {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      startDrag(e.touches[0]!.clientY);
    }
    function onTouchMove(e: TouchEvent) {
      if (ivDragId !== currentId) return;
      e.preventDefault();
      moveDrag(e.touches[0]!.clientY);
    }
    function onTouchEnd() {
      if (ivDragId !== currentId) return;
      void commitIvDrag();
    }
    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0) return;
      e.preventDefault();
      if (!startDrag(e.clientY)) return;
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    }
    function onMouseMove(e: MouseEvent) { moveDrag(e.clientY); }
    function onMouseUp() {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (ivDragId !== currentId) return;
      void commitIvDrag();
    }

    node.addEventListener("touchstart", onTouchStart, { passive: false });
    node.addEventListener("touchmove", onTouchMove, { passive: false });
    node.addEventListener("touchend", onTouchEnd, { passive: true });
    node.addEventListener("touchcancel", onTouchEnd, { passive: true });
    node.addEventListener("mousedown", onMouseDown);

    return {
      update(newId: string) { currentId = newId; },
      destroy() {
        node.removeEventListener("touchstart", onTouchStart);
        node.removeEventListener("touchmove", onTouchMove);
        node.removeEventListener("touchend", onTouchEnd);
        node.removeEventListener("touchcancel", onTouchEnd);
        node.removeEventListener("mousedown", onMouseDown);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      },
    };
  }

  const sortedIntervals = $derived([...data.intervals].sort(sortByOrder));

  const totalDistance = $derived(
    sortedIntervals.reduce((sum, iv) => sum + (iv.distanceM ?? 0), 0)
  );
  const totalDuration = $derived(
    sortedIntervals.reduce((sum, iv) => sum + (iv.durationMs ?? 0), 0)
  );
  // ── Weight and distance (round 30, Dev: a sled push is kg and metres, not minutes and km) ──
  // The library says how the activity is logged; a block that already has a weight stays weighted.
  let measure = $state<CardioMeasure | null>(null);
  // A derived name, so editing a set doesn't reload the library or the history.
  const nameKey = $derived(data.activityName.trim().toLowerCase());
  $effect(() => {
    const name = nameKey;
    void loadLibrary("cardio")
      .then((entries) => (entries.find((e) => e.item.name.toLowerCase() === name)?.item as CardioActivity | undefined)?.measures ?? null)
      .catch(() => null)
      .then((m) => (measure = m ?? findBuiltinCardio(name)?.measures ?? null));
  });
  const weighted = $derived(measure === "weight-distance" || data.intervals.some((iv) => iv.weightKg != null));
  const wUnit = get(profile).weightUnit;
  let last = $state<CardioInterval[]>([]);
  $effect(() => {
    if (!weighted) return;
    const name = nameKey;
    void getWorkoutRepo().listAllSessions().then((all) => (last = lastCardioIntervals(all, name, get(currentSession)?.id))).catch(() => {});
  });
  const filled = (iv: CardioInterval | undefined) => !!iv && (iv.distanceM ?? 0) > 0;
  /** What a set is planned at: the last done set above it, else last time's same set. */
  function planFor(i: number): CardioInterval | undefined {
    const above = sortedIntervals.slice(0, i).findLast(filled);
    return above ?? last[i] ?? last.at(-1);
  }
  const loadText = (iv: CardioInterval | undefined) =>
    !iv || !filled(iv) ? "" : `${iv.weightKg != null ? `${formatWeight(iv.weightKg, wUnit, { withUnit: false })} × ` : ""}${iv.distanceM} m`;
  /** The folded row of a weighted block: "40 kg × 20 m · 50 kg × 20 m", the load with the distance. */
  const loadedSummary = $derived(
    sortedIntervals.filter((iv) => filled(iv) && (iv.weightKg ?? 0) > 0).map((iv) => `${formatWeight(iv.weightKg!, wUnit)} × ${formatDistance(iv.distanceM, unit)}`).join(" · "),
  );
  function weightValue(kg: number | null | undefined): string {
    return kg == null ? "" : formatWeight(kg, wUnit, { withUnit: false });
  }
  async function tick(iv: CardioInterval, i: number) {
    const plan = planFor(i);
    const distanceM = iv.distanceM ?? plan?.distanceM ?? null;
    if (!distanceM) return;
    await updateInterval(iv.id, { distanceM, weightKg: iv.weightKg ?? plan?.weightKg ?? null });
  }
  // A set's ⋯: its time (optional) and remove.
  let setMenu = $state<CardioInterval | null>(null);
  let timeShown = $state<string[]>([]);
  // The sheet closes (setMenu = null) before a row acts, so each row keeps its own set.
  function setMenuFor(iv: CardioInterval): ActionItem[] {
    return [
      { icon: Timer, label: "Time", value: iv.durationMs ? formatDuration(iv.durationMs) : "Add", onSelect: () => { timeShown = [...timeShown, iv.id]; } },
      { icon: Trash2, label: "Remove this set", destructive: true, onSelect: () => void removeInterval(iv.id) },
    ];
  }

  let menuOpen = $state(false);
  const progress = $derived(blockProgress({ id: blockId, type: "cardio", orderIndex: 0, data }));
  const menuItems = $derived<ActionItem[]>([
    ...(onGroup ? [{ icon: Link2, label: "Superset or circuit with…", onSelect: () => onGroup() }] : []),
    ...(onReorder ? [{ icon: ArrowDownUp, label: "Change the order", onSelect: onReorder }] : []),
    { icon: Trash2, label: "Remove from this workout", destructive: true, onSelect: () => (confirmRemove = true) },
  ]);
</script>

<!-- Block header -->
<div class={stage === "current" ? "" : "border-t border-border bg-muted/20"}>
  <!-- Same row as a strength exercise: 44px controls, remove in the ⋯ menu. -->
  <div class="flex items-center pl-1 pr-1">
    <!-- Grip handle -->
    <button
      type="button"
      class="shrink-0 h-11 w-9 flex items-center justify-center rounded-md text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
      style="touch-action: none"
      use:gripAction
      aria-label={grouped ? "Drag to reorder within the group" : "Drag to reorder"}
      tabindex="-1"
      disabled={saving}
    >
      <GripVertical class="h-4 w-4" />
    </button>

    <!-- Collapse toggle -->
    <button
      type="button"
      class="shrink-0 h-11 w-9 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
      onclick={() => (collapsed = !collapsed)}
      disabled={saving}
      aria-label={collapsed ? "Expand" : "Collapse"}
    >
      {#if collapsed}
        <ChevronRight class="h-4 w-4" />
      {:else}
        <ChevronDown class="h-4 w-4" />
      {/if}
    </button>

    {#if ui.editing}
      <input
        bind:this={nameInput}
        class="flex-1 min-w-0 h-10 mx-1 bg-transparent text-sm font-semibold focus:outline-none border-b border-primary"
        bind:value={ui.draft}
        disabled={saving}
        onkeydown={(e) => { if (e.key === "Enter") void commitEdit(); if (e.key === "Escape") ui.editing = false; }}
        onblur={() => void commitEdit()}
      />
    {:else}
      <button type="button" class="flex-1 min-w-0 h-11 pl-1 pr-2 text-left" onclick={startEdit} disabled={saving} aria-label="{data.activityName} — rename">
        <span class="block truncate font-semibold {stage === 'current' ? 'text-[17px]' : 'text-[15px]'}">{data.activityName}</span>
        {#if data.planned && !collapsed}<span class="block truncate text-xs font-normal text-info tabular-nums">Planned: {data.planned}</span>{/if}
        {#if collapsed}<span class="block truncate text-xs font-normal text-muted-foreground tabular-nums">{#if loadedSummary}{loadedSummary}{:else}Cardio{totalDuration > 0 ? ` · ${formatDuration(totalDuration)}` : ""}{totalDistance > 0 ? ` · ${formatDistance(totalDistance, unit)}` : ""}{/if}</span>{/if}
      </button>
    {/if}

    {#if progress.total > 0}
      <span class="flex shrink-0 items-center gap-1 text-xs tabular-nums {progress.done === progress.total ? 'text-success' : 'text-muted-foreground'}">
        {#if progress.done === progress.total}<Check class="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />{/if}{progress.done} of {progress.total}
      </span>
    {/if}
    <button
      type="button"
      class="shrink-0 h-11 w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50"
      disabled={saving}
      aria-label="More actions for {data.activityName}"
      onclick={() => (menuOpen = true)}
    >
      <MoreHorizontal class="h-5 w-5" />
    </button>

    <ActionSheet open={menuOpen} onOpenChange={(v) => (menuOpen = v)} title={data.activityName} subtitle="Cardio" items={menuItems} />

    <ConfirmDialog
      title="Remove activity?"
      description="Removes this activity and all its intervals."
      confirmLabel="Remove"
      {saving}
      onConfirm={onDelete}
      open={confirmRemove}
      onOpenChange={(v: boolean) => (confirmRemove = v)}
    />
  </div>

  {#if !collapsed && data.coach}
    <CoachWords words={data.coach} coachName={$currentSession?.source?.kind === "program" ? coachFor($currentSession.source.coachId)?.name : undefined} />
  {/if}
  <!-- Totals summary line -->
  {#if !collapsed && (totalDistance > 0 || totalDuration > 0)}
    <p class="px-3 pb-1.5 text-xs text-muted-foreground -mt-1">
      {#if totalDistance > 0}<span class="inline-flex items-center gap-1"><Ruler class="h-3 w-3" />{formatDistance(totalDistance, unit)}</span>{/if}
      {#if totalDistance > 0 && totalDuration > 0}<span class="mx-1">·</span>{/if}
      {#if totalDuration > 0}<span class="inline-flex items-center gap-1"><Timer class="h-3 w-3" />{formatDuration(totalDuration)}</span>{/if}
    </p>
  {/if}
</div>

<!-- Intervals -->
{#if !collapsed && weighted}
  {#if sortedIntervals.length > 0}
    <div class="grid grid-cols-[2rem_minmax(0,1fr)_4.75rem_3.25rem_2.75rem_2.25rem] gap-1.5 px-3 pb-1 pt-2 text-xs text-muted-foreground">
      <span class="text-center">#</span>
      <span>Last</span>
      <span class="text-center">{weightUnitLabel(wUnit)}</span>
      <span class="text-center">m</span>
      <span></span>
      <span></span>
    </div>
    {@const liveIntervals = liveIvOrder(sortedIntervals)}
    <div bind:this={ivListEl}>
      {#each liveIntervals as iv, i (iv.id)}
        {@const plan = filled(iv) ? undefined : planFor(i)}
        {@const done = filled(iv)}
        <div class="grid grid-cols-[2rem_minmax(0,1fr)_4.75rem_3.25rem_2.75rem_2.25rem] items-center gap-1.5 px-3 py-0.5 transition-colors {done ? 'bg-muted/40' : ''} {ivDragId === iv.id ? 'opacity-50' : ''}">
          <!-- The set number is the drag handle, as on a lift. -->
          <button type="button" class="flex h-11 items-center justify-center rounded-md text-xs tabular-nums text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
            style="touch-action: none" use:ivGripAction={iv.id} aria-label="Set {i + 1}, drag to reorder" tabindex="-1" disabled={saving}>{i + 1}</button>
          <span class="truncate text-xs text-muted-foreground tabular-nums">{loadText(last[i])}</span>
          <input
            class="h-10 w-full rounded-md border border-border bg-background px-2 text-center text-[15px] font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-ring placeholder:font-medium placeholder:text-info"
            type="text" inputmode="decimal" aria-label="Set {i + 1} {weightUnitLabel(wUnit)}"
            placeholder={weightValue(plan?.weightKg)} value={weightValue(iv.weightKg)} disabled={saving}
            onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
            onchange={(e) => {
              const n = Number((e.currentTarget as HTMLInputElement).value.replace(",", "."));
              void updateInterval(iv.id, { weightKg: Number.isFinite(n) && n > 0 ? fromDisplayWeight(n, wUnit) : null });
            }}
          />
          <input
            class="h-10 w-full rounded-md border border-border bg-background px-1 text-center text-[15px] font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-ring placeholder:font-medium placeholder:text-info"
            type="text" inputmode="numeric" aria-label="Set {i + 1} metres"
            placeholder={plan?.distanceM ? String(plan.distanceM) : ""} value={iv.distanceM ? String(iv.distanceM) : ""} disabled={saving}
            onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
            onchange={(e) => {
              const n = Math.round(Number((e.currentTarget as HTMLInputElement).value.replace(",", ".")));
              void updateInterval(iv.id, { distanceM: Number.isFinite(n) && n > 0 ? n : null });
            }}
          />
          <button type="button" class="flex h-11 w-11 items-center justify-center justify-self-center" disabled={saving || done || !(iv.distanceM || plan?.distanceM)}
            onclick={() => void tick(iv, i)} aria-label={done ? `Set ${i + 1} done` : `Mark set ${i + 1} done`}>
            <span class="flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors {done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground'}">
              {#if done}<Check class="h-3 w-3" />{/if}
            </span>
          </button>
          <button type="button" class="flex h-11 w-9 items-center justify-center justify-self-center rounded-md text-muted-foreground hover:text-foreground"
            disabled={saving} aria-label="Set {i + 1} options" onclick={() => (setMenu = iv)}>
            <MoreHorizontal class="h-4 w-4" />
          </button>
        </div>
        {#if iv.durationMs || timeShown.includes(iv.id)}
          <label class="flex items-center gap-2 px-3 pb-1 pl-12 text-xs text-muted-foreground" transition:reveal>
            Time
            <input class="h-9 w-20 rounded-md border border-border bg-background px-2 text-center text-sm font-semibold tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              type="text" inputmode="numeric" placeholder="min" aria-label="Set {i + 1} time" value={durationInputValue(iv.durationMs)} disabled={saving}
              onchange={(e) => {
                const input = e.currentTarget as HTMLInputElement;
                const ms = parseDuration(input.value);
                input.value = durationInputValue(ms);
                void updateInterval(iv.id, { durationMs: ms });
              }} />
          </label>
        {/if}
      {/each}
    </div>
  {/if}
  <ActionSheet open={!!setMenu} onOpenChange={(v) => { if (!v) setMenu = null; }} title="Set {setMenu ? sortedIntervals.findIndex((x) => x.id === setMenu!.id) + 1 : ''}" subtitle={data.activityName} items={setMenu ? setMenuFor(setMenu) : []} />
  <div class="flex flex-wrap gap-2 px-3 pt-2 pb-3">
    <button type="button" class={addButton} disabled={saving} onclick={addInterval}>
      <Plus class="h-3.5 w-3.5" /> Add a set
    </button>
  </div>
{:else if !collapsed}
  {#if sortedIntervals.length > 0}
    <!-- Column headers -->
    <div class="grid grid-cols-[2.25rem_1.25rem_1fr_1fr_2.75rem] gap-1.5 px-3 py-1 text-xs text-muted-foreground border-b border-border">
      <span></span>
      <span>#</span>
      <span>Minutes</span>
      <span>{unit === "mi" ? "Miles" : "Km"}</span>
      <span></span>
    </div>

    {@const liveIntervals = liveIvOrder(sortedIntervals)}
    <div bind:this={ivListEl}>
      {#each liveIntervals as iv, i (iv.id)}
        <div class="grid grid-cols-[2.25rem_1.25rem_1fr_1fr_2.75rem] gap-1.5 items-center px-3 py-0.5 {ivDragId === iv.id ? 'opacity-50' : ''}">

          <button
            type="button"
            class="h-11 w-9 -ml-1 flex items-center justify-center text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
            style="touch-action: none"
            use:ivGripAction={iv.id}
            aria-label="Drag to reorder"
            tabindex="-1"
            disabled={saving}
          >
            <GripVertical class="h-4 w-4" />
          </button>

          <span class="text-xs text-muted-foreground tabular-nums">{i + 1}</span>

          <!-- Duration: plain minutes or a clock without the colon (cardioInput.ts) -->
          <input
            class="h-10 w-full rounded-md border bg-background px-2 text-[15px] font-semibold tabular-nums text-center focus:outline-none focus:ring-1 focus:ring-ring"
            type="text"
            inputmode="numeric"
            placeholder="min"
            aria-label="Interval {i + 1} minutes"
            value={durationInputValue(iv.durationMs)}
            disabled={saving}
            onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
            onchange={(e) => {
              const input = e.currentTarget as HTMLInputElement;
              const ms = parseDuration(input.value);
              input.value = durationInputValue(ms); // "2000" reads back as 20, what was saved
              void updateInterval(iv.id, { durationMs: ms });
            }}
          />

          <!-- Distance input: km or m -->
          <input
            class="h-10 w-full rounded-md border bg-background px-2 text-[15px] font-semibold tabular-nums text-center focus:outline-none focus:ring-1 focus:ring-ring"
            type="text"
            inputmode="decimal"
            placeholder={unit}
            aria-label="Interval {i + 1} distance"
            value={distanceInputValue(iv.distanceM, unit)}
            disabled={saving}
            onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
            onchange={(e) => {
              const input = e.currentTarget as HTMLInputElement;
              const m = parseDistance(input.value, unit);
              input.value = distanceInputValue(m, unit);
              void updateInterval(iv.id, { distanceM: m });
            }}
          />

          <button
            type="button"
            class="h-11 w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive disabled:opacity-50 justify-self-center"
            disabled={saving}
            onclick={() => removeInterval(iv.id)}
            aria-label="Remove interval"
          >
            <Trash2 class="h-4 w-4" />
          </button>
        </div>
      {/each}
    </div>
  {:else}
  {/if}
  <div class="flex flex-wrap gap-2 px-3 pt-2 pb-3">
    <button type="button" class={addButton} disabled={saving} onclick={addInterval}>
      <Plus class="h-3.5 w-3.5" /> {sortedIntervals.length ? "Add an interval" : "Add first interval"}
    </button>
  </div>
{/if}
