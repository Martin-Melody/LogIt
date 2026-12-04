<!-- The planning desk for a lifter's block (B14, B61): the weeks as stretches you can drag, a week or several
     picked to change at once, the grid of every exercise week by week (done, typed, planned), and sets a week
     per muscle as you edit. Every change goes through `onchange` (the page saves and keeps Undo). -->
<script lang="ts">
  import OptionSelect from "$lib/components/option-select.svelte";
  import ActionMenu from "$lib/features/commands/ActionMenu.svelte";
  import type { RowAction } from "$lib/features/commands/commands.svelte";
  import { toast } from "$lib/components/ui/sonner";
  import { blockGrid, gridCellText, gridSetsByMuscle, type GridCell, type GridRow } from "@logit/core/domain/blockGrid";
  import { cellKey, copyWeek, fillCellToEnd, insertWeek, mondayOf, setBlockCell, setBlockWeek, templateLabel, type BlockCell, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { WEEK_TYPES, weekTypeLabel, type WeekKind, type WeekType } from "@logit/core/domain/weekTypes";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { MuscleGroup } from "@logit/core/domain/exercise";

  let { block, split, sessions, muscles, draft = false, note = "", onchange }: {
    block: Mesocycle;
    split: WorkoutSplit;
    sessions: WorkoutSession[];
    muscles: (name: string, id?: string) => MuscleGroup[] | undefined;
    /** The next block's draft (B61): every week is a plan, nothing done. */
    draft?: boolean;
    /** Under "Sets a week": where its numbers come from. */
    note?: string;
    onchange: (next: Mesocycle) => void;
  } = $props();

  const WEEK = 7 * 86_400_000;
  const now = Date.now();
  const n = $derived(block.weeks.length);
  const start = $derived(block.startedAtMs ?? block.plannedStartMs ?? mondayOf(now));
  const thisWeek = $derived(draft || !block.startedAtMs ? 0 : Math.max(1, Math.floor((mondayOf(now) - block.startedAtMs) / WEEK) + 1));
  const rows = $derived(blockGrid(block, split, sessions, now, draft ? 1 : undefined));
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  // ── Stretches: runs of weeks with the same type ──────────────────────────
  const runs = $derived.by(() => {
    const out: { from: number; to: number; label: string; easy: boolean }[] = [];
    block.weeks.forEach((w, i) => {
      const label = weekTypeLabel(w), last = out.at(-1);
      if (last && last.label === label) last.to = i + 1;
      else out.push({ from: i + 1, to: i + 1, label, easy: w?.progression === "pauses" && w.kind !== "find" });
    });
    return out;
  });
  let sel = $state<[number, number]>([1, 1]);
  $effect(() => { if (sel[1] > n) sel = [1, 1]; });
  const selWeeks = $derived(Array.from({ length: sel[1] - sel[0] + 1 }, (_, i) => sel[0] + i));
  function pick(w: number, e?: MouseEvent) {
    sel = e?.shiftKey ? [Math.min(sel[0], w), Math.max(sel[1], w)] : [w, w];
  }
  function pickRun(r: { from: number; to: number }, e: MouseEvent) {
    sel = e.shiftKey ? [Math.min(sel[0], r.from), Math.max(sel[1], r.to)] : [r.from, r.to];
  }

  // Drag an edge between two stretches: the weeks it passes take the type of the stretch that grows.
  let bar = $state<HTMLDivElement | null>(null);
  let dragging = $state<{ edge: number; at: number } | null>(null);
  function startDrag(edge: number, e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = { edge, at: edge };
  }
  function moveDrag(e: PointerEvent) {
    if (!dragging || !bar) return;
    const r = bar.getBoundingClientRect();
    dragging = { ...dragging, at: Math.max(1, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * n))) };
  }
  function endDrag() {
    if (!dragging) return;
    const { edge, at } = dragging;
    dragging = null;
    if (at === edge) return;
    // edge = weeks before it; moving right grows the left stretch, left grows the right one.
    const grow = at > edge ? block.weeks[edge - 1] ?? null : block.weeks[edge] ?? null;
    let next = block;
    const [a, b] = at > edge ? [edge + 1, at] : [at + 1, edge];
    for (let w = a; w <= b; w++) if (w > thisWeek - 1) next = setBlockWeek(next, w, grow, Date.now());
    onchange(next);
  }

  // ── The selected weeks' toolbar ───────────────────────────────────────────
  const kinds: Exclude<WeekKind, "own">[] = ["normal", "intro", "heavy", "test", "deload", "find"];
  const typeOf = (k: string): WeekType | null => { if (k === "normal") return null; const { label: _l, text: _t, ...t } = WEEK_TYPES[k as Exclude<WeekKind, "own" | "normal">]; return t; };
  const selKind = $derived(block.weeks[sel[0] - 1]?.kind ?? "normal");
  function setKind(k: string) {
    let next = block;
    for (const w of selWeeks) if (w >= thisWeek) next = setBlockWeek(next, w, typeOf(k), Date.now());
    onchange(next);
  }
  let copied = $state<number | null>(null);
  function copy() { copied = sel[0]; toast(`Week ${sel[0]} copied`); }
  function paste() { if (copied) onchange(copyWeek(block, copied, selWeeks.filter((w) => w >= thisWeek), Date.now())); }
  function fill() { onchange(copyWeek(block, sel[0], Array.from({ length: n - sel[0] }, (_, i) => sel[0] + 1 + i), Date.now())); }
  function insert() { onchange(insertWeek(block, sel[0], Date.now())); }

  // ── Cells ─────────────────────────────────────────────────────────────────
  let editing = $state<{ row: GridRow; week: number; text: string } | null>(null);
  let clip = $state<BlockCell | null>(null);
  /** "3 × 8 · 80", "3x8 80", "8 · 80" (reps · weight), "80" (weight). */
  function parse(t: string, c: GridCell): BlockCell | null {
    const s = t.trim().replace(",", ".");
    let m = s.match(/^(\d+)\s*[x×]\s*(\d+)(?:\s*[·@]?\s*([\d.]+))?\s*(?:kg|lb)?$/i);
    if (m) return { sets: Number(m[1]), reps: Number(m[2]), ...(m[3] ? { weight: Number(m[3]) } : c.weight != null ? { weight: c.weight } : {}) };
    m = s.match(/^(\d+)\s*[·@ ]\s*([\d.]+)\s*(?:kg|lb)?$/);
    if (m) return { sets: c.sets, reps: Number(m[1]), weight: Number(m[2]) };
    m = s.match(/^([\d.]+)$/);
    if (m) return { sets: c.sets, reps: c.reps, weight: Number(m[1]) };
    return null;
  }
  function commit() {
    if (!editing) return;
    const { row, week, text } = editing;
    editing = null;
    const cell = parse(text, row.cells[week - 1]!);
    if (!cell) { toast.error("Type it like 3 × 8 · 80"); return; }
    onchange(setBlockCell(block, week, [{ dayId: row.dayId, blockId: row.blockId }], cell, Date.now()));
  }
  function cellActions(row: GridRow, week: number): RowAction[] {
    const c = row.cells[week - 1]!;
    const typed = c.source === "typed";
    const others = rows.filter((r) => r.exerciseName === row.exerciseName);
    const as: BlockCell = { sets: c.sets, ...(c.reps != null ? { reps: c.reps } : {}), ...(c.weight != null ? { weight: c.weight } : {}) };
    return [
      { id: "copy", label: "Copy", run: () => (clip = as) },
      { id: "paste", label: "Paste", disabled: clip ? undefined : "Copy a cell first", run: () => clip && onchange(setBlockCell(block, week, [{ dayId: row.dayId, blockId: row.blockId }], clip, Date.now())) },
      { id: "fill", label: "Fill to the end of the block", disabled: typed ? undefined : "Type a number here first", run: () => onchange(fillCellToEnd(block, week, row.dayId, row.blockId, Date.now())) },
      ...(others.length > 1 ? [{ id: "every", label: `Same change on every ${row.exerciseName.split(" ").at(-1)} day`, disabled: typed ? undefined : "Type a number here first", run: () => onchange(setBlockCell(block, week, others.map((r) => ({ dayId: r.dayId, blockId: r.blockId })), block.cells?.[cellKey(week, row.dayId, row.blockId)] ?? as, Date.now())) }] : []),
      { id: "clear", label: "Clear (back to the plan)", disabled: typed ? undefined : "Nothing typed here", separatorBefore: true, run: () => onchange(setBlockCell(block, week, [{ dayId: row.dayId, blockId: row.blockId }], null, Date.now())) },
    ];
  }
  const days = $derived([...new Map(rows.map((r) => [r.dayId, r.dayName])).entries()]);

  // ── Sets a week ───────────────────────────────────────────────────────────
  const setWeeks = $derived(Array.from({ length: n }, (_, i) => i + 1).filter((w) => draft || w >= Math.max(1, thisWeek)).slice(0, 6));
  const bySets = $derived([...gridSetsByMuscle(rows, n, muscles).entries()].sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)).slice(0, 8));
  const label = (m: string) => m[0]!.toUpperCase() + m.slice(1);
</script>

<div class="flex flex-wrap items-start gap-4">
  <section class="flex min-w-0 flex-[999_1_560px] flex-col gap-3 rounded-[10px] border border-border bg-card p-4">
    <div class="flex flex-col gap-1.5">
      <div bind:this={bar} class="relative flex h-10 select-none" role="group" aria-label="Weeks" onpointermove={moveDrag} onpointerup={endDrag}>
        {#each runs as r, i (r.from)}
          {@const on = sel[0] <= r.from && r.to <= sel[1]}
          <button type="button" style="flex: {r.to - r.from + 1} 1 0" class="flex min-w-0 items-center justify-start gap-1 truncate border px-3 text-[13px] font-medium {i === 0 ? 'rounded-l-lg' : ''} {i === runs.length - 1 ? 'rounded-r-lg' : ''} {r.easy ? 'border-transparent bg-warning/14 text-warning' : 'border-border bg-muted/60'} {on ? 'ring-2 ring-inset ring-foreground' : ''}" onclick={(e) => pickRun(r, e)}>
            <span class="truncate">{r.from === r.to ? r.from : `Weeks ${r.from}–${r.to}`} · {r.label}</span>
          </button>
          {#if i < runs.length - 1}
            <span role="slider" tabindex="0" aria-label="Drag to move where week {r.to} ends" aria-valuenow={r.to} aria-valuemin={1} aria-valuemax={n - 1}
              class="z-10 -mx-1 w-2 shrink-0 cursor-col-resize rounded bg-foreground/70 hover:bg-foreground" onpointerdown={(e) => startDrag(r.to, e)}
              onkeydown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { dragging = { edge: r.to, at: Math.max(1, Math.min(n - 1, r.to + (e.key === "ArrowRight" ? 1 : -1))) }; endDrag(); } }}></span>
          {/if}
        {/each}
        {#if dragging}<span class="pointer-events-none absolute inset-y-0 w-0.5 bg-info" style="left: {(dragging.at / n) * 100}%"></span>{/if}
      </div>
      <span class="text-xs text-muted-foreground">Weeks: {templateLabel(block.planner.id)}. Drag an edge to move it. Shift-click weeks to pick several.</span>
    </div>

    <div class="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-2">
      <span class="px-1.5 text-[13px] font-semibold">{draft ? "Draft · nothing starts until you press Start" : sel[0] === sel[1] ? `Week ${sel[0]} selected` : `Weeks ${sel[0]}–${sel[1]} selected`}</span>
      <div class="w-48"><OptionSelect options={kinds.filter((k) => k !== "find" || sel[0] === 1).map((k) => ({ value: k, label: `Kind of week: ${WEEK_TYPES[k].label}` }))} value={selKind} onValueChange={setKind} /></div>
      <button type="button" class="h-8 rounded-md bg-background px-3 text-[13px] font-medium" onclick={copy}>Copy week</button>
      <button type="button" class="h-8 rounded-md bg-background px-3 text-[13px] font-medium disabled:opacity-50" disabled={!copied} onclick={paste}>Paste</button>
      <button type="button" class="h-8 rounded-md bg-background px-3 text-[13px] font-medium" onclick={fill}>Fill to the end</button>
      <button type="button" class="h-8 rounded-md bg-background px-3 text-[13px] font-medium disabled:opacity-50" disabled={n >= 16} onclick={insert}>Insert a week</button>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[720px] border-collapse text-[13px]">
        <thead>
          <tr class="text-left text-xs text-muted-foreground">
            <th class="w-[26%] px-2 py-2 font-medium">Exercise</th>
            {#each block.weeks as w, i (i)}
              {@const wk = i + 1}
              <th class="px-2 py-2 font-medium {wk === thisWeek ? 'text-foreground' : ''} {sel[0] <= wk && wk <= sel[1] ? 'bg-muted' : ''} {w?.progression === 'pauses' && w.kind !== 'find' ? 'text-warning' : ''}">
                <button type="button" class="text-left" onclick={(e) => pick(wk, e)}>W{wk}{i === 0 || draft ? ` · ${fmt(start + i * WEEK)}` : ""}{wk === thisWeek ? " · now" : w ? ` · ${weekTypeLabel(w)}` : ""}</button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each days as [dayId, dayName] (dayId)}
            <tr><td colspan={n + 1} class="px-2 pt-3 pb-1 font-semibold">{dayName}</td></tr>
            {#each rows.filter((r) => r.dayId === dayId) as row (row.blockId)}
              <tr class="border-t border-border">
                <td class="px-2 py-2">{row.exerciseName}</td>
                {#each row.cells as c, i (i)}
                  {@const wk = i + 1}
                  {@const easy = block.weeks[i]?.progression === "pauses" && block.weeks[i]?.kind !== "find"}
                  <td class="px-1 py-1 {sel[0] <= wk && wk <= sel[1] ? 'bg-muted' : easy ? 'bg-warning/[0.06]' : ''}">
                    {#if editing && editing.row.blockId === row.blockId && editing.row.dayId === row.dayId && editing.week === wk}
                      <!-- svelte-ignore a11y_autofocus -->
                      <input class="h-8 w-full min-w-24 rounded-md border border-info bg-background px-2 tabular-nums" bind:value={editing.text} autofocus
                        onkeydown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") editing = null; }} onblur={commit} aria-label="{row.exerciseName}, week {wk}" />
                    {:else if c.source === "done"}
                      <span class="block px-1 py-1 tabular-nums">{gridCellText(c)}</span>
                    {:else}
                      <ActionMenu actions={cellActions(row, wk)} label="More for {row.exerciseName}, week {wk}">
                        {#snippet children({ props })}
                          <button type="button" {...props} class="block w-full rounded-md px-1 py-1 text-left font-semibold tabular-nums text-info {c.source === 'typed' ? 'ring-[1.5px] ring-info' : ''}"
                            onclick={() => (editing = { row, week: wk, text: c.source === "none" ? "" : gridCellText(c) })}>{gridCellText(c)}</button>
                        {/snippet}
                      </ActionMenu>
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-xs text-muted-foreground">{draft ? "Blue: a forecast from where this block ends. Nothing here has happened yet." : "White: done. Blue: a forecast from your numbers; your phone works out each workout on the day."} Click a number to type your own; it gets a blue edge and stays put. Right-click for more.</p>
  </section>

  <aside class="flex flex-[1_1_240px] flex-col gap-2.5 rounded-[10px] border border-border bg-card p-4">
    <h3 class="text-sm font-semibold">Sets a week</h3>
    {#if bySets.length}
      <table class="w-full text-[13px]">
        <thead><tr class="text-xs text-muted-foreground"><th class="py-1.5 text-left font-medium">Muscle</th>{#each setWeeks as w (w)}<th class="py-1.5 text-right font-medium">W{w}</th>{/each}</tr></thead>
        <tbody>
          {#each bySets as [m, per] (m)}
            <tr class="border-t border-border"><td class="py-2">{label(m)}</td>{#each setWeeks as w (w)}<td class="py-2 text-right tabular-nums {block.weeks[w - 1]?.progression === 'pauses' ? 'text-warning' : ''}">{per[w - 1]}</td>{/each}</tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="text-[13px] text-muted-foreground">Add exercises to the split's days to see sets per muscle.</p>
    {/if}
    <span class="text-xs text-muted-foreground">{note || "Updates as you edit."}</span>
  </aside>
</div>
