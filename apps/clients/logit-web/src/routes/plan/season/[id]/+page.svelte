<!-- A season on the web (B41): its blocks on a timeline to the date; drag a block's edge (or − and +, or the
     arrow keys on the edge) to change its length, the others re-fit and Peak never goes under 2 weeks. Drag a
     middle block's body (or its grip and the arrow keys) to move it whole. The
     expected max moves as you drag. Undo, and a table of the blocks. A meet's total (F2); Shift the season after
     weeks off (F3): back N weeks, keeping the meet or moving it. -->
<script lang="ts">
  import { onMount } from "svelte";
  import GripHorizontal from "@lucide/svelte/icons/grip-horizontal";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { toast } from "$lib/components/ui/sonner";
  import { getWebDeps } from "$lib/deps";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { loadBlocks, saveBlock } from "$lib/features/blocks/blocks";
  import { estimatesFrom } from "@logit/core/domain/programPlan";
  import { liftGoalSeries, liftTrend } from "@logit/core/domain/goals";
  import { exerciseHistoryFrom } from "@logit/core/domain/exerciseHistory";
  import { templateLabel, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import { PART_LABEL, expectedOnDay, movePart, refitSeason, resizePart, seasonView, shiftSeason, totalKg, withMeetTotal, bigThreeNames, type MeetTotal, trainingWeeksLeft, type SeasonPart } from "@logit/core/domain/season";
  import * as Dialog from "$lib/components/ui/dialog";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const WEEK = 7 * 86_400_000;
  let loading = $state(true);
  let blocks = $state<Mesocycle[]>([]);
  let sessions = $state<WorkoutSession[]>([]);
  let undo = $state<Mesocycle[][]>([]);
  let note = $state<string | null>(null);
  const now = Date.now();
  const id = $derived(page.params.id ?? "");

  onMount(async () => {
    const [b, s] = await Promise.all([loadBlocks().catch(() => []), getWebDeps().workoutRepo.listAllSessions().catch(() => [])]);
    blocks = b; sessions = s.filter((x) => x.endedAtMs != null); loading = false;
  });

  const saved = $derived(seasonView(blocks, id, now));
  // While dragging an edge: the season as it would be (nothing saved until you let go).
  let preview = $state<Mesocycle[] | null>(null);
  let drag = $state<{ part: SeasonPart; x0: number; perWeek: number; weeks: number; by: number; whole?: boolean } | null>(null);
  let bar = $state<HTMLDivElement | null>(null);
  const v = $derived(preview ? seasonView(blocks.map((b) => preview!.find((x) => x.id === b.id) ?? b), id, now) : saved);
  const partsOf = (s: NonNullable<typeof saved>) => Object.fromEntries((["build", "strength", "peak", "meet"] as SeasonPart[]).map((p) => [p, s.parts.find((x) => x.part === p)?.weeks ?? 0])) as Record<SeasonPart, number>;
  const parts = $derived(saved ? partsOf(saved) : null);
  const unit = $derived(weightUnit());
  const short = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  async function apply(next: Mesocycle[]) {
    const before = saved!.parts.map((p) => p.block);
    for (const b of next) await saveBlock(b);
    blocks = blocks.map((b) => next.find((x) => x.id === b.id) ?? b);
    undo = [...undo, before];
  }
  function refit(part: SeasonPart, weeks: number) {
    if (!saved || !parts) return null;
    const r = resizePart(parts, part, weeks);
    const next = r ? refitSeason(saved, r.parts, now) : null;
    return r && next ? { next, note: r.note ?? null } : null;
  }
  // Moving a block whole: the one before and the one after change, it keeps its length.
  function shift(part: SeasonPart, by: number) {
    if (!saved || !parts) return null;
    const m = movePart(parts, part, by);
    const next = m ? refitSeason(saved, m, now) : null;
    return next ? { next, note: null } : null;
  }
  const movable = (part: SeasonPart) => !!(shift(part, 1) || shift(part, -1));
  async function moveBy(part: SeasonPart, by: number) {
    const f = shift(part, by);
    if (!f) { toast.error("That doesn't fit: a block that's done stays as it was, and Peak keeps at least 2 weeks"); return; }
    note = null;
    await apply(f.next);
  }
  async function resize(part: SeasonPart, by: number) {
    if (!saved || !parts) return;
    const f = refit(part, parts[part] + by);
    if (!f) { toast.error("That doesn't fit: a block that's done stays as it was, and Peak keeps at least 2 weeks"); return; }
    note = f.note;
    await apply(f.next);
  }

  // Drag a block's right edge: a week per block-width-per-week, snapped; what doesn't fit stays where it was.
  function grab(e: PointerEvent, part: SeasonPart, whole = false) {
    if (!saved || !parts || !bar) return;
    // The body moves the block; its buttons and edge do their own thing.
    if (whole && (e.target as HTMLElement).closest("button, [role=slider]")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { part, x0: e.clientX, perWeek: bar.clientWidth / saved.of, weeks: parts[part], by: 0, whole };
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const by = Math.round((e.clientX - drag.x0) / drag.perWeek);
    if (by === drag.by) return;
    const f = by === 0 ? null : drag.whole ? shift(drag.part, by) : refit(drag.part, drag.weeks + by);
    if (by !== 0 && !f) return;
    drag = { ...drag, by };
    preview = f?.next ?? null;
    note = f?.note ?? null;
  }
  async function drop() {
    const next = preview;
    drag = null; preview = null;
    if (next) await apply(next);
  }
  async function undoLast() {
    preview = null;
    const last = undo.at(-1);
    if (!last) return;
    for (const b of last) await saveBlock(b);
    blocks = blocks.map((b) => last.find((x) => x.id === b.id) ?? b);
    undo = undo.slice(0, -1); note = null;
  }

  // F3: back N weeks after time off, keeping the meet or moving it (the phone's Shift the season).
  let shiftOpen = $state(false);
  let shiftBy = $state(1);
  let shiftMode = $state<"keep" | "move">("keep");
  const shifted = $derived(saved && shiftOpen ? { keep: shiftSeason(saved, shiftBy, "keep", now), move: shiftSeason(saved, shiftBy, "move", now) } : null);
  const isMeet = $derived(saved?.aim.kind === "meet" || saved?.aim.kind === "event");
  async function doShift() {
    const next = shifted?.[shiftMode];
    if (!next) return;
    note = null;
    const to = saved!.week - shiftBy;
    await apply(next);
    shiftOpen = false;
    toast.success(`Back to week ${to}`);
  }

  // A meet's total, set or changed after the season exists (the phone's Set your total).
  const LIFTS = [["squat", "Squat"], ["bench", "Bench"], ["deadlift", "Deadlift"]] as const;
  let totalOpen = $state(false);
  let typed = $state({ squat: "", bench: "", deadlift: "" });
  const kgOf = (t: string) => { const n = Number(t.replace(",", ".")); return n > 0 ? fromDisplayWeight(n, unit) : 0; };
  const typedTotal = $derived<MeetTotal | null>(kgOf(typed.squat) && kgOf(typed.bench) && kgOf(typed.deadlift) ? { squat: kgOf(typed.squat), bench: kgOf(typed.bench), deadlift: kgOf(typed.deadlift) } : null);
  const nowTotal = $derived.by(() => {
    const names = bigThreeNames(estimatesFrom(sessions, now).keys());
    const kgs = LIFTS.map(([k]) => (names[k] ? liftTrend(sessions, names[k], now)?.nowKg : undefined));
    return kgs.every(Boolean) ? Math.round(kgs.reduce((a, b) => a! + b!, 0)! * 2) / 2 : null;
  });
  function openTotal() {
    const t = saved?.aim.kind === "meet" ? saved.aim.total : undefined;
    typed = Object.fromEntries(LIFTS.map(([k]) => [k, t ? String(Math.round(toDisplayWeight(t[k], unit) * 10) / 10) : ""])) as typeof typed;
    totalOpen = true;
  }
  async function saveTotal() {
    if (!typedTotal) return;
    await apply(withMeetTotal(saved!.parts.map((p) => p.block), id, typedTotal, now));
    totalOpen = false;
    toast.success("Total set");
  }

  // The lift: the goal's, else the squat (or the first lift with an estimate).
  const lift = $derived.by(() => {
    if (!v) return null;
    const name = v.aim.kind === "goal" && v.aim.exercise ? v.aim.exercise : (() => {
      const e = estimatesFrom(sessions, now);
      return [...e.keys()].find((n) => /\bsquat\b/.test(n)) ?? [...e.keys()][0];
    })();
    if (!name) return null;
    // The goal chart's points and trend (one estimate everywhere), from 8 weeks back when the season hasn't started.
    const from = Math.min(v.parts[0]!.from, now - 8 * WEEK);
    const trend = liftTrend(sessions, name, now);
    if (!trend) return null;
    const pts = liftGoalSeries(exerciseHistoryFrom(sessions, { name }, { includeExcluded: true }), { weightKg: Infinity, reps: 1 }).points
      .filter((p) => p.tMs >= from && p.tMs <= now).map((p) => ({ t: p.tMs, kg: p.value }));
    const cur = { t: now, kg: trend.nowKg }, perWeek = trend.perWeekKg;
    pts.push(cur);
    return { name: name[0]!.toUpperCase() + name.slice(1), pts, perWeek, expected: expectedOnDay(cur.kg, perWeek, trainingWeeksLeft(v, now)), cur };
  });
  const expectedNow = $derived(lift && saved && preview ? expectedOnDay(lift.cur.kg, lift.perWeek, trainingWeeksLeft(saved, now)) : null);
  const W = 960, H = 140;
  const span = $derived(v ? { from: Math.min(v.parts[0]!.from, lift?.pts[0]?.t ?? Infinity), to: v.dateMs } : { from: 0, to: 1 });
  const x = (t: number) => ((t - span.from) / (span.to - span.from)) * W;
  const ys = $derived.by(() => {
    if (!lift) return null;
    const vals = [...lift.pts.map((p) => p.kg), lift.expected];
    const lo = Math.min(...vals) - 5, hi = Math.max(...vals) + 5;
    return (kg: number) => H - 10 - ((kg - lo) / (hi - lo)) * (H - 20);
  });
</script>

{#if loading}
  <Skeleton class="h-96" />
{:else if !v}
  <p class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">This season isn't here any more. <a href="/plan" class="font-medium text-foreground">Back to Plan</a></p>
{:else}
  <div class="flex flex-col gap-4 pb-20">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex flex-col"><h1 class="text-[26px] font-bold tracking-tight">{v.name}</h1><span class="text-[13px] text-muted-foreground">{short(v.dateMs)}{v.aim.kind === "event" && v.aim.group ? ` · ${v.aim.group}` : ""} · {v.weeksToGo} weeks to go · {v.parts[0]?.block.season?.plannedBy ? `planned by ${v.parts[0].block.season.plannedBy}` : "planned back from the date"}</span></div>
      <div class="flex gap-2">{#if undo.length}<Button variant="outline" onclick={() => void undoLast()}>Undo</Button>{/if}{#if v.now && v.week > 1}<Button variant="outline" onclick={() => { shiftBy = 1; shiftMode = "keep"; shiftOpen = true; }}>Shift the season…</Button>{/if}<Button variant="outline" onclick={() => goto("/plan")}>Plan</Button></div>
    </header>

    {#if v.aim.kind === "meet"}
      <p class="flex flex-wrap items-center gap-x-3 text-[13px] tabular-nums">
        {#if v.aim.total}<b class="font-semibold">Total {formatWeight(totalKg(v.aim.total), unit)}</b> <span class="text-muted-foreground">· squat {formatWeight(v.aim.total.squat, unit)}, bench {formatWeight(v.aim.total.bench, unit)}, deadlift {formatWeight(v.aim.total.deadlift, unit)}</span>{/if}
        <Button variant="outline" size="sm" onclick={openTotal}>{v.aim.total ? "Change the total" : "Set your total"}</Button>
      </p>
    {/if}
    <section class="flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4">
      <div class="flex gap-1.5 select-none" bind:this={bar}>
        {#each v.parts as p (p.block.id)}
          {@const was = saved?.parts.find((x) => x.part === p.part)?.weeks ?? p.weeks}
          {@const canMove = !preview && movable(p.part)}
          <!-- svelte-ignore a11y_no_static_element_interactions (the keyboard way is the Move handle) -->
          <div class="relative flex min-w-16 flex-col gap-1 rounded-lg px-3 py-2.5 transition-[flex-grow] duration-150 {p.status === 'done' ? 'bg-success/15 text-success' : p.status === 'now' ? 'border-2 border-foreground' : 'bg-muted'} {drag?.part === p.part ? 'ring-2 ring-primary' : ''} {canMove || drag?.whole && drag.part === p.part ? 'cursor-grab touch-none active:cursor-grabbing' : ''}" style="flex: {p.weeks}"
            onpointerdown={(e) => { if (canMove) grab(e, p.part, true); }} onpointermove={(e) => { if (drag?.whole) move(e); }} onpointerup={() => { if (drag?.whole) void drop(); }} onpointercancel={() => { if (drag?.whole) { drag = null; preview = null; } }}>
            <span class="text-[13px] font-semibold">{p.part === "meet" ? "Meet" : PART_LABEL[p.part]}{p.status === "done" ? " ✓" : ""} · {p.weeks} wk{#if preview && was !== p.weeks}<span class="font-normal text-muted-foreground">{` (was ${was})`}</span>{/if}</span>
            {#if drag?.whole && drag.part === p.part && drag.by !== 0}
              <span class="text-xs text-muted-foreground">Starts {short(p.from)} · {Math.abs(drag.by)} week{Math.abs(drag.by) === 1 ? "" : "s"} {drag.by > 0 ? "later" : "sooner"}</span>
            {:else if drag?.part === p.part && drag.by !== 0}
              <span class="text-xs text-muted-foreground">Ends {short(p.from + p.weeks * WEEK - 86_400_000)} · {drag.by > 0 ? "+" : "−"}{Math.abs(drag.by)} week{Math.abs(drag.by) === 1 ? "" : "s"}</span>
            {:else if p.status !== "done" && p.part !== "meet"}
              <span class="flex gap-1"><button type="button" class="size-7 rounded border border-border text-sm" aria-label="{PART_LABEL[p.part]} a week shorter" onclick={() => void resize(p.part, -1)}>−</button><button type="button" class="size-7 rounded border border-border text-sm" aria-label="{PART_LABEL[p.part]} a week longer" onclick={() => void resize(p.part, 1)}>+</button>{#if canMove}<span role="slider" tabindex="0" aria-label="Move {PART_LABEL[p.part]}: drag the block, or use the arrow keys" aria-valuenow={Math.round((p.from - v.parts[0]!.from) / WEEK) + 1} title="Drag the block to move it"
                class="ml-1 flex size-7 items-center justify-center rounded text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary"
                onkeydown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); void moveBy(p.part, e.key === "ArrowRight" ? 1 : -1); } }}><GripHorizontal class="size-4" /></span>{/if}</span>
            {/if}
            {#if p.status !== "done" && p.part !== "meet"}
              <!-- The edge: drag it, or focus it and use the arrow keys. -->
              <div role="slider" tabindex="0" aria-label="{PART_LABEL[p.part]} length in weeks" aria-valuenow={p.weeks} aria-valuemin={p.part === "peak" ? 2 : 1} aria-valuemax={v.of}
                class="absolute -right-2 top-0 z-10 flex h-full w-4 cursor-ew-resize touch-none items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-primary"
                onpointerdown={(e) => grab(e, p.part)} onpointermove={move} onpointerup={() => void drop()} onpointercancel={() => { drag = null; preview = null; note = null; }}
                onkeydown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); void resize(p.part, e.key === "ArrowRight" ? 1 : -1); } }}>
                <span class="h-6 w-1 rounded-full bg-foreground/30"></span>
              </div>
            {/if}
          </div>
        {/each}
      </div>
      {#if lift && ys}
        <div class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">{lift.name}, estimated max · about {formatWeight(lift.expected, unit)} by the day{#if expectedNow != null && expectedNow !== lift.expected} (was {formatWeight(expectedNow, unit)}){/if}</span>
          <svg viewBox="0 0 {W} {H}" class="h-36 w-full" role="img" aria-label="{lift.name} estimated max, heading for about {formatWeight(lift.expected, unit)}">
            <line x1={x(now)} x2={x(now)} y1="0" y2={H} stroke="currentColor" stroke-dasharray="3 4" class="text-muted-foreground"></line>
            <polyline points={lift.pts.map((p) => `${x(p.t)},${ys(p.kg)}`).join(" ")} fill="none" stroke="currentColor" stroke-width="2" class="text-foreground"></polyline>
            <line x1={x(lift.cur.t)} y1={ys(lift.cur.kg)} x2={W} y2={ys(lift.expected)} stroke="currentColor" stroke-width="2" stroke-dasharray="6 5" class="text-primary"></line>
          </svg>
        </div>
      {/if}
      {#if note}<p class="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-[13px]"><span class="rounded bg-warning/15 px-1.5 text-[11px] font-semibold text-warning">Check</span>{note} Peak keeps its heavy single and its taper.</p>{/if}
    </section>

    <table class="w-full text-[13px]">
      <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-2 font-medium">Block</th><th class="py-2 font-medium">Dates</th><th class="py-2 font-medium">Planner</th><th class="py-2 font-medium">Weeks</th><th></th></tr></thead>
      <tbody>
        {#each v.parts as p (p.block.id)}
          <tr class="border-t border-border">
            <td class="py-2.5 {p.status === 'now' ? 'font-semibold' : ''}">{p.part === "meet" ? "Meet week" : PART_LABEL[p.part]}</td>
            <td class="py-2.5">{short(p.from)} – {short(p.from + p.weeks * WEEK - 86_400_000)}</td>
            <td class="py-2.5">{p.part === "meet" ? "—" : p.part === "peak" ? "Peak" : templateLabel(p.block.planner.id)}</td>
            <td class="py-2.5">{p.block.weeks.map((t) => (t ? weekTypeLabel(t) : null)).filter(Boolean).join(", ") || `${p.weeks} normal`}</td>
            <td class="py-2.5 text-right">{#if p.status !== "next"}<span class="rounded-md border border-border px-1.5 text-[11px]">{p.status === "done" ? "Done" : "Now"}</span>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="text-xs text-muted-foreground">The expected max is today's estimate plus your recent weekly gain for each training week left; deloads and the taper don't count. Drag a block's edge (or use − and +) to change its length, or drag a middle block to move it; the others re-fit to the date. On the phone the season is there to follow.</p>
  </div>
{/if}

<Dialog.Root bind:open={shiftOpen}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header><Dialog.Title>Shift the season</Dialog.Title></Dialog.Header>
    {#if saved}
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium">Later by</span>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Fewer weeks" disabled={shiftBy <= 1} onclick={() => shiftBy--}>−</Button>
          <span class="w-20 text-center text-sm font-semibold tabular-nums" aria-live="polite">{shiftBy} {shiftBy === 1 ? "week" : "weeks"}</span>
          <Button variant="outline" size="icon" aria-label="More weeks" disabled={shiftBy >= saved.week - 1} onclick={() => shiftBy++}>+</Button>
        </div>
      </div>
      <span class="text-sm">{isMeet ? "Your meet is" : "Your season ends"} on {short(saved.dateMs)}. You're in week {saved.week} of {saved.of}.</span>
      <RadioGroup.Root value={shiftMode} onValueChange={(m) => (shiftMode = m as "keep" | "move")} class="flex flex-col gap-2" aria-label={isMeet ? "Meet" : "Season end"}>
        {#each [["keep", isMeet ? "Keep the meet date" : "Keep the end date"], ["move", isMeet ? "Move everything, meet too" : "Move everything"]] as [mode, title] (mode)}
          {@const r = shifted?.[mode as "keep" | "move"]}
          <label class="flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors {shiftMode === mode ? 'border-primary/60 bg-muted' : 'border-border hover:bg-muted/50'} {r ? '' : 'opacity-50'}">
            <RadioGroup.Item value={mode} class="mt-0.5" disabled={!r} />
            <span><span class="block text-sm font-medium">{title}</span><span class="block text-[13px] text-muted-foreground">{#if !r}No room: Peak keeps at least 2 weeks and the weeks you've done stay.{:else if mode === "keep"}Back to week {saved.week - shiftBy}. {r.flatMap((b) => { const was = saved.parts.find((p) => p.block.id === b.id)?.weeks ?? b.weeks.length; return was > b.weeks.length ? [`${PART_LABEL[b.season!.part]} is ${was - b.weeks.length} ${was - b.weeks.length === 1 ? "week" : "weeks"} shorter`] : []; }).join(", ")}; the date stays.{:else}Back to week {saved.week - shiftBy}. Season ends {short(r[r.length - 1]!.season!.dateMs)}.{/if}</span></span>
          </label>
        {/each}
      </RadioGroup.Root>
      <Button disabled={!shifted?.[shiftMode]} onclick={() => void doShift()}>Shift by {shiftBy} {shiftBy === 1 ? "week" : "weeks"}</Button>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={totalOpen}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header><Dialog.Title>Your total</Dialog.Title></Dialog.Header>
    <div class="grid grid-cols-3 gap-2">
      {#each LIFTS as [k, label] (k)}
        <div class="flex flex-col gap-1">
          <Label for="total-{k}" class="text-xs font-normal text-muted-foreground">{label}, {weightUnitLabel(unit)}</Label>
          <Input id="total-{k}" class="text-right tabular-nums" inputmode="decimal" bind:value={typed[k]} />
        </div>
      {/each}
    </div>
    <p class="flex justify-between text-[13px]"><span class="text-muted-foreground">Total</span><span class="tabular-nums">{#if typedTotal}<b>{formatWeight(totalKg(typedTotal), unit)}</b>{/if}{#if nowTotal} <span class="text-muted-foreground">· now about {formatWeight(nowTotal, unit)}</span>{/if}</span></p>
    <Button disabled={!typedTotal} onclick={() => void saveTotal()}>Save</Button>
  </Dialog.Content>
</Dialog.Root>
