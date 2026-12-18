<!-- A block's review on the web (B52): how it went, what worked against the block before, and next block's sets
     you can change and use (they go on the next block, so your split stays as it is). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { toast } from "$lib/components/ui/sonner";
  import { getWebDeps, loadStartingLifts } from "$lib/deps";
  import { loadSessionVolume } from "$lib/features/sessionVolume";
  import type { StartingLift } from "@logit/core/domain/startingLift";
  import { loadSplits } from "$lib/features/plan/splits";
  import { loadExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { loadBlocks, saveBlock } from "$lib/features/blocks/blocks";
  import { blockRecords, blockSoFar, nextBlockSets, placeSetChanges, whatWorked, type NextSetsRow, type WorkedRow } from "@logit/core/domain/blockReview";
  import { blockTitle, newMesocycle, nextMonday, type Mesocycle } from "@logit/core/domain/mesocycle";
  import type { MuscleGroup } from "@logit/core/domain/exercise";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  let loading = $state(true);
  let block = $state<Mesocycle | null>(null);
  let all = $state<Mesocycle[]>([]);
  let split = $state<WorkoutSplit | null>(null);
  let sessions = $state<WorkoutSession[]>([]);
  let before = $state<StartingLift[]>([]);
  let assistedOf = $state<(id: string | undefined) => boolean>(() => false);
  let worked = $state<WorkedRow[]>([]);
  let next = $state<NextSetsRow[]>([]);
  let musclesOf: (n: string) => MuscleGroup[] | undefined = () => undefined;

  onMount(async () => {
    const [b, s, sp, typed] = await Promise.all([loadBlocks().catch(() => []), getWebDeps().workoutRepo.listAllSessions().catch(() => []), loadSplits().catch(() => []), loadStartingLifts()]);
    before = typed;
    assistedOf = (await loadSessionVolume().catch(() => null))?.assistedOf ?? assistedOf;
    all = b; sessions = s.filter((x) => x.endedAtMs != null);
    block = b.find((x) => x.id === page.params.id) ?? null;
    if (block?.plan.kind === "split") { const id = block.plan.splitId; split = sp.find((x) => x.id === id) ?? null; }
    const index = await loadExerciseIndex(s);
    musclesOf = (n) => index.get(n)?.primaryMuscles;
    if (block) {
      const earlier = b.filter((x) => x.id !== block!.id && x.startedAtMs && block!.startedAtMs && x.startedAtMs < block!.startedAtMs).sort((x, y) => (y.startedAtMs ?? 0) - (x.startedAtMs ?? 0));
      worked = whatWorked(block, earlier[0] ?? null, sessions, musclesOf, earlier);
      next = nextBlockSets(worked);
    }
    loading = false;
  });

  const so = $derived(block ? blockSoFar(block, sessions, 6) : null);
  const records = $derived(block ? blockRecords(block, sessions, before, assistedOf) : []);
  const unit = $derived(weightUnit());
  const kg = (n: number | null) => (n == null ? "–" : n > 0 ? `+${formatWeight(n, unit)}` : n < 0 ? `−${formatWeight(-n, unit)}` : "same");
  const cap = (m: string) => m[0]!.toUpperCase() + m.slice(1);
  const verdict: Record<WorkedRow["verdict"], string> = { "more-helped": "More helped", "more-didnt": "More didn't", "fewer-than-worked": "Under what works", "no-pattern": "No clear pattern", same: "About the same" };
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  async function use(withSets: boolean) {
    if (!block) return;
    const changes = withSets && split ? placeSetChanges(split, next.filter((n) => n.to !== n.from).map((n) => ({ muscle: n.muscle, delta: n.to - n.from })), musclesOf) : undefined;
    // Onto the next block's draft if there is one, else a new draft starting the Monday after this block.
    const draft = all.find((b) => !b.startedAtMs && b.plannedStartMs && b.plan.kind === block!.plan.kind && JSON.stringify(b.plan) === JSON.stringify(block!.plan));
    const base: Mesocycle = draft ?? { ...newMesocycle({ plan: block.plan, template: block.planner.id, length: block.weeks.length, deload: block.planner.prefs?.deload, endsWith: block.endsWith, startAtMs: null, nowMs: Date.now() }), plannedStartMs: block.startedAtMs ? block.startedAtMs + block.weeks.length * 7 * 86_400_000 : nextMonday(Date.now()) };
    await saveBlock({ ...base, setChanges: changes, setsNote: changes ? { rows: next.filter((n) => n.to !== n.from).map((n) => ({ ...n })), blocks: 2 } : undefined });
    toast.success(withSets ? "These sets are on your next block's draft" : "The next block keeps this one's sets");
    if (split) void goto(`/plan?id=${split.id}&tab=next`);
  }
</script>

{#if loading}
  <Skeleton class="h-96" />
{:else if !block || !so}
  <p class="text-sm text-muted-foreground">This block isn't here any more.</p>
{:else}
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex flex-col"><span class="text-xs text-muted-foreground"><a href="/progress?view=blocks" class="hover:text-foreground">Progress › Blocks</a></span>
        <h1 class="text-[26px] font-bold tracking-tight">{blockTitle(block, split?.name)} {block.endedAtMs || (block.startedAtMs ?? 0) + block.weeks.length * 7 * 86_400_000 <= Date.now() ? "is done" : "so far"}</h1>
        <span class="text-[13px] text-muted-foreground">{split?.name ? `${split.name} · ` : ""}{block.startedAtMs ? `${fmt(block.startedAtMs)} to ${fmt(block.startedAtMs + block.weeks.length * 7 * 86_400_000 - 86_400_000)}` : ""} · {so.sessions} workouts{records.length ? ` · ${records.length} ${records.length === 1 ? "record" : "records"}` : ""}</span></div>
      <div class="flex gap-2"><Button variant="outline" onclick={() => goto(`/social?shareBlock=${block!.id}`)}>Share how it went</Button>{#if split}<Button variant="outline" onclick={() => goto(`/plan?id=${split!.id}&tab=next&next=1`)}>What next</Button>{/if}</div>
    </div>

    <div class="flex flex-wrap items-start gap-4">
      <section class="flex flex-[1_1_320px] flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
        <h2 class="text-sm font-semibold">How it went</h2>
        <table class="w-full text-[13px]"><thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-medium">Lift</th><th class="py-1.5 text-right font-medium">Start</th><th class="py-1.5 text-right font-medium">Now</th><th></th></tr></thead>
          <tbody>{#each so.lifts as l (l.name)}<tr class="border-t border-border"><td class="py-2">{l.name}</td><td class="py-2 text-right text-muted-foreground tabular-nums">{formatWeight(l.startKg, unit, { withUnit: false })}</td><td class="py-2 text-right font-semibold tabular-nums">{formatWeight(l.nowKg, unit, { withUnit: false })}</td><td class="py-2 pl-2 text-right"><span class="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{kg(l.changeKg)}</span></td></tr>{/each}</tbody></table>
        <span class="text-xs text-muted-foreground">Estimated max, first two weeks against the last two. Deload weeks left out.</span>
      </section>

      <section class="flex flex-[1_1_380px] flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
        <h2 class="text-sm font-semibold">What worked</h2>
        <table class="w-full text-[13px]"><thead><tr class="text-left text-xs text-muted-foreground"><th class="py-1.5 font-medium">Muscle</th><th class="py-1.5 text-right font-medium">Last block</th><th class="py-1.5 text-right font-medium">This block</th><th></th></tr></thead>
          <tbody>{#each worked as w (w.muscle)}<tr class="border-t border-border"><td class="py-2">{cap(w.muscle)}</td><td class="py-2 text-right tabular-nums">{w.prev ? `${w.prev.sets} · ${kg(w.prev.changeKg)}` : "–"}</td><td class="py-2 text-right font-semibold tabular-nums">{w.now.sets} · {kg(w.now.changeKg)}</td><td class="py-2 pl-2"><span class="rounded-md border border-border px-1.5 py-0.5 text-[11px]">{verdict[w.verdict]}</span></td></tr>{/each}</tbody></table>
        <span class="text-xs text-muted-foreground">Sets a week · change in the main lift's estimated max. These two blocks only; all of them are in Progress › Blocks.</span>
      </section>

      <section class="flex flex-[1_1_300px] flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
        <div class="flex flex-col"><h2 class="text-sm font-semibold">Next block's sets</h2><span class="text-xs text-muted-foreground">Sets: from what worked</span></div>
        {#each next as n, i (n.muscle)}
          <div class="flex items-center gap-2 border-t border-border py-1.5 text-[13px]">
            <span class="flex-1">{cap(n.muscle)}<br /><span class="text-xs text-muted-foreground">{n.why}</span></span>
            {#if n.to !== n.from}<span class="text-xs text-muted-foreground line-through">{n.from}</span>{/if}
            <div class="flex h-8 items-center rounded-md border border-input">
              <button type="button" class="h-full w-7" aria-label="Fewer {n.muscle} sets" onclick={() => (next[i] = { ...n, to: Math.max(1, n.to - 1) })}>−</button>
              <b class="w-7 text-center tabular-nums">{n.to}</b>
              <button type="button" class="h-full w-7" aria-label="More {n.muscle} sets" onclick={() => (next[i] = { ...n, to: Math.min(n.from + 2, n.to + 1) })}>+</button>
            </div>
          </div>
        {/each}
        <div class="flex gap-2 pt-1"><Button onclick={() => void use(true)}>Use these sets</Button><Button variant="outline" onclick={() => void use(false)}>Keep last block's</Button></div>
      </section>
    </div>
  </div>
{/if}
