<!-- A season on the web (B41): its blocks on a timeline to the date, each block's length changed with − and +
     (the others re-fit, Peak never under 2 weeks), Undo, the main lift's estimated max with where it's heading,
     and a table of the blocks. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { toast } from "$lib/components/ui/sonner";
  import { getWebDeps } from "$lib/deps";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { loadBlocks, saveBlock } from "$lib/features/blocks/blocks";
  import { estimatesFrom } from "@logit/core/domain/programPlan";
  import { templateLabel, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import { PART_LABEL, expectedOnDay, refitSeason, resizePart, seasonView, trainingWeeksLeft, type SeasonPart } from "@logit/core/domain/season";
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

  const v = $derived(seasonView(blocks, id, now));
  const parts = $derived(v ? (Object.fromEntries((["build", "strength", "peak", "meet"] as SeasonPart[]).map((p) => [p, v.parts.find((x) => x.part === p)?.weeks ?? 0])) as Record<SeasonPart, number>) : null);
  const unit = $derived(weightUnit());
  const short = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  async function apply(next: Mesocycle[]) {
    const before = v!.parts.map((p) => p.block);
    for (const b of next) await saveBlock(b);
    blocks = blocks.map((b) => next.find((x) => x.id === b.id) ?? b);
    undo = [...undo, before];
  }
  async function resize(part: SeasonPart, by: number) {
    if (!v || !parts) return;
    const r = resizePart(parts, part, parts[part] + by);
    const next = r ? refitSeason(v, r.parts, now) : null;
    if (!r || !next) { toast.error("That doesn't fit: a block that's done stays as it was, and Peak keeps at least 2 weeks"); return; }
    note = r.note ?? null;
    await apply(next);
  }
  async function undoLast() {
    const last = undo.at(-1);
    if (!last) return;
    for (const b of last) await saveBlock(b);
    blocks = blocks.map((b) => last.find((x) => x.id === b.id) ?? b);
    undo = undo.slice(0, -1); note = null;
  }

  // The lift: the goal's, else the squat (or the first lift with an estimate).
  const lift = $derived.by(() => {
    if (!v) return null;
    const pts: { t: number; kg: number }[] = [];
    const name = v.aim.kind === "goal" && v.aim.exercise ? v.aim.exercise : (() => {
      const e = estimatesFrom(sessions, now);
      return [...e.keys()].find((n) => /\bsquat\b/.test(n)) ?? [...e.keys()][0];
    })();
    if (!name) return null;
    for (let t = v.parts[0]!.from; t <= now; t += WEEK) { const e = estimatesFrom(sessions.filter((s) => s.startedAtMs <= t), t).get(name.toLowerCase()); if (e) pts.push({ t, kg: e }); }
    const cur = pts.at(-1), then = pts.at(-5);
    if (!cur) return null;
    const perWeek = then ? Math.max(0, (cur.kg - then.kg) / 4) : 0;
    return { name, pts, expected: expectedOnDay(cur.kg, perWeek, trainingWeeksLeft(v, now)), cur };
  });
  const W = 960, H = 140;
  const span = $derived(v ? { from: v.parts[0]!.from, to: v.dateMs } : { from: 0, to: 1 });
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
      <div class="flex flex-col"><h1 class="text-[26px] font-bold tracking-tight">{v.name}</h1><span class="text-[13px] text-muted-foreground">{short(v.dateMs)}{v.aim.kind === "event" && v.aim.group ? ` · ${v.aim.group}` : ""} · {v.weeksToGo} weeks to go · planned back from the date</span></div>
      <div class="flex gap-2">{#if undo.length}<Button variant="outline" onclick={() => void undoLast()}>Undo</Button>{/if}<Button variant="outline" onclick={() => goto("/plan")}>Plan</Button></div>
    </header>

    <section class="flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4">
      <div class="flex gap-1.5">
        {#each v.parts as p (p.block.id)}
          <div class="flex min-w-16 flex-col gap-1 rounded-lg px-3 py-2.5 {p.status === 'done' ? 'bg-success/15 text-success' : p.status === 'now' ? 'border-2 border-foreground' : 'bg-muted'}" style="flex: {p.weeks}">
            <span class="text-[13px] font-semibold">{p.part === "meet" ? "Meet" : PART_LABEL[p.part]}{p.status === "done" ? " ✓" : ""} · {p.weeks} wk</span>
            {#if p.status !== "done" && p.part !== "meet"}
              <span class="flex gap-1"><button type="button" class="size-7 rounded border border-border text-sm" aria-label="{PART_LABEL[p.part]} a week shorter" onclick={() => void resize(p.part, -1)}>−</button><button type="button" class="size-7 rounded border border-border text-sm" aria-label="{PART_LABEL[p.part]} a week longer" onclick={() => void resize(p.part, 1)}>+</button></span>
            {/if}
          </div>
        {/each}
      </div>
      {#if lift && ys}
        <div class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">{lift.name}, estimated max · about {formatWeight(lift.expected, unit)} by the day</span>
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
    <p class="text-xs text-muted-foreground">The expected max is today's estimate plus your recent weekly gain for each training week left; deloads and the taper don't count. Change a block's length with − and +; the others re-fit to the date. On the phone the season is there to follow.</p>
  </div>
{/if}
