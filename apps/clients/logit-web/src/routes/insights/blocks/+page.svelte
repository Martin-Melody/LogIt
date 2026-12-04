<!-- Insights about your blocks (B54): which block worked best for a lift (kg per training week, deloads left
     out), what your deloads did, and where more sets paid off. Honest about how sure it is. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { toast } from "$lib/components/ui/sonner";
  import { getWebDeps } from "$lib/deps";
  import { loadSplits } from "$lib/features/plan/splits";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { loadBlocks, saveBlock } from "$lib/features/blocks/blocks";
  import { liftByBlock } from "@logit/core/domain/blockCompare";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { blockTitle, newMesocycle, nextMonday, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { estimated1RM } from "@logit/core/domain/oneRepMax";
  import { loggedExercises } from "@logit/core/domain/loggedSets";
  import { bestWorkingSet } from "@logit/core/domain/sessionHistory";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  const WEEK = 7 * 86_400_000;
  let loading = $state(true);
  let blocks = $state<Mesocycle[]>([]);
  let sessions = $state<WorkoutSession[]>([]);
  let splits = $state<WorkoutSplit[]>([]);
  let q = $state(page.url.searchParams.get("q") ?? "best");
  let lift = $state(page.url.searchParams.get("lift") ?? "");

  onMount(async () => {
    const [b, s, sp] = await Promise.all([loadBlocks().catch(() => []), getWebDeps().workoutRepo.listAllSessions().catch(() => []), loadSplits().catch(() => [])]);
    blocks = b.filter((x) => x.startedAtMs); sessions = s.filter((x) => x.endedAtMs != null); splits = sp;
    if (!lift) lift = blocks.flatMap((x) => blockSoFar(x, sessions, 3).lifts.map((l) => l.name)).find((n) => /bench/i.test(n)) ?? blocks.flatMap((x) => blockSoFar(x, sessions, 1).lifts.map((l) => l.name))[0] ?? "";
    loading = false;
  });

  const unit = $derived(weightUnit());
  const label = (b: Mesocycle) => blockTitle(b, b.plan.kind === "split" ? splits.find((x) => x.id === (b.plan as { splitId: string }).splitId)?.name : undefined).replace(/ block(,|$)/, "$1");
  const lifts = $derived([...new Set(blocks.flatMap((b) => blockSoFar(b, sessions, 6).lifts.map((l) => l.name)))]);
  const rows = $derived(lift ? liftByBlock(blocks, sessions, lift, Date.now(), label) : []);
  const known = $derived(rows.filter((r) => r.perWeek != null));
  const best = $derived(known.length ? known.reduce((a, b) => (b.perWeek! > a.perWeek! ? b : a)) : null);
  const max = $derived(Math.max(0.1, ...known.map((r) => r.perWeek!)));
  const sure = $derived(known.length >= 5 ? "Fair" : known.length >= 3 ? "Rough" : "Too early to say");
  const fmt = (n: number) => `${n > 0 ? "+" : ""}${formatWeight(n, unit, { withUnit: false })}`;

  // What did my deloads do? A lift's estimate the week before each deload against the two weeks after it.
  const deloads = $derived.by(() => {
    const out: { block: string; before: number; after: number }[] = [];
    if (!lift) return out;
    const key = lift.toLowerCase();
    const est = (from: number, to: number) => Math.max(0, ...sessions.filter((s) => s.startedAtMs >= from && s.startedAtMs < to)
      .flatMap((s) => loggedExercises(s).filter((e) => e.exerciseName.toLowerCase() === key).map((e) => { const t = bestWorkingSet(e.sets); return t ? estimated1RM(t.weight, t.reps) : 0; })));
    for (const b of blocks) b.weeks.forEach((w, i) => {
      if (!(w?.progression === "pauses" && w.kind !== "find")) return;
      const at = b.startedAtMs! + i * WEEK;
      const before = est(at - WEEK, at), after = est(at + WEEK, at + 3 * WEEK);
      if (before && after) out.push({ block: label(b), before: Math.round(before * 2) / 2, after: Math.round(after * 2) / 2 });
    });
    return out;
  });

  async function planLike(b: Mesocycle) {
    const d = { ...newMesocycle({ plan: b.plan, template: b.planner.id, length: b.weeks.length, deload: b.planner.prefs?.deload, startAtMs: null, nowMs: Date.now() }), weeks: b.weeks, plannedStartMs: nextMonday(Date.now()) };
    await saveBlock(d);
    toast.success(`Your next block is drafted like ${label(b)}`);
    if (b.plan.kind === "split") void goto(`/plan?id=${b.plan.splitId}&tab=next`);
  }
</script>

<div class="flex flex-col gap-4">
  <a href="/insights" class="w-fit text-[13px] text-muted-foreground hover:text-foreground">‹ Insights</a>
  {#if loading}
    <Skeleton class="h-72" />
  {:else if !blocks.length}
    <p class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">These answer questions about your blocks. Run your split as a block in Plan and they fill in as each one ends.</p>
  {:else}
    <div class="flex flex-wrap items-center gap-2">
      <div class="w-72"><OptionSelect bind:value={q} aria-label="Question" options={[{ value: "best", label: "Which block worked best for my…" }, { value: "deloads", label: "What did my deloads do?" }]} /></div>
      <div class="w-56"><OptionSelect bind:value={lift} aria-label="Lift" options={lifts.map((l) => ({ value: l, label: l }))} /></div>
    </div>
    {#if q === "best"}
      <section class="flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4">
        <h1 class="text-xl font-bold">Which block worked best for my {lift.toLowerCase()}?</h1>
        {#if best}
          <p class="text-[16px] leading-snug">Your <b>{best.name}</b>: {lift.toLowerCase()} went up {formatWeight(best.changeKg ?? 0, unit)} in {best.weeks} training weeks (deloads left out), {fmt(best.perWeek!)} a week, the fastest of your {known.length} blocks.</p>
          <div class="flex items-end gap-3 overflow-x-auto pb-1" role="img" aria-label="{lift}, kg gained per training week in each block">
            {#each known as r (r.block.id)}
              <div class="flex w-28 shrink-0 flex-col items-center gap-1">
                <span class="text-[12px] tabular-nums {r === best ? 'font-semibold' : 'text-muted-foreground'}">{fmt(r.perWeek!)} · {r.weeks} wk</span>
                <span class="w-full rounded-t {r === best ? 'bg-foreground' : 'bg-foreground/30'}" style="height: {Math.max(4, (Math.max(0, r.perWeek!) / max) * 90)}px"></span>
                <span class="truncate text-[11px] text-muted-foreground">{r.name}</span>
              </div>
            {/each}
          </div>
          <div class="rounded-lg bg-muted/60 px-3 py-2 text-[13px]"><b>How sure is this?</b> {sure}. {known.length} blocks, one {lift.toLowerCase()} each, and the blocks weren't all the same length, so it compares kg per training week. Deload weeks and marked periods are left out.</div>
          <div class="flex gap-2"><Button onclick={() => void planLike(best!.block)}>Plan the next block like it</Button><Button variant="outline" onclick={() => goto(`/progress/blocks/${best!.block.id}`)}>Open the block</Button></div>
        {:else}
          <p class="text-[14px] text-muted-foreground">No finished block has {lift.toLowerCase()} in it yet.</p>
        {/if}
      </section>
    {:else}
      <section class="flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4">
        <h1 class="text-xl font-bold">What did my deloads do?</h1>
        {#if deloads.length}
          <table class="w-full text-[13px]"><thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-medium">Deload in</th><th class="py-1.5 text-right font-medium">{lift}, week before</th><th class="py-1.5 text-right font-medium">Two weeks after</th></tr></thead>
            <tbody>{#each deloads as d, i (i)}<tr class="border-t border-border"><td class="py-2">{d.block}</td><td class="py-2 text-right tabular-nums">{formatWeight(d.before, unit)}</td><td class="py-2 text-right font-semibold tabular-nums">{formatWeight(d.after, unit)} <span class="text-xs font-normal text-muted-foreground">{fmt(d.after - d.before)}</span></td></tr>{/each}</tbody></table>
          <p class="text-[13px] text-muted-foreground">Estimated max from your best set. A deload is meant to leave you fresh, so the weeks after it matter more than the week itself.</p>
        {:else}
          <p class="text-[14px] text-muted-foreground">No deload with {lift.toLowerCase()} on both sides yet.</p>
        {/if}
      </section>
    {/if}
    <section class="flex flex-col gap-2">
      <h2 class="text-sm font-semibold">More questions about your blocks</h2>
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onclick={() => (q = q === "best" ? "deloads" : "best")}>{q === "best" ? "What did my deloads do?" : "Which block worked best?"}</Button>
        <Button variant="outline" size="sm" onclick={() => goto("/progress?view=blocks")}>Where did more sets pay off?</Button>
      </div>
    </section>
  {/if}
</div>
