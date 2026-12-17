<!-- Blocks (B15, B46): the block on now, past blocks with how each went, two of them compared side by side,
     and Start a block (on your split, or with no split: whatever you log). -->
<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { ChevronRight } from "lucide-svelte";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { profile } from "$lib/stores/profile.store";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { formatWeight, formatWeightChange } from "@logit/core/domain/units";
  import { loadBodyweightLookup } from "$lib/features/bodyweight/bodyweight";
  import BlockSetupSheet from "$lib/features/blocks/BlockSetupSheet.svelte";
  import SeasonSetupSheet from "$lib/features/blocks/SeasonSetupSheet.svelte";
  import MeetSheet from "$lib/features/blocks/MeetSheet.svelte";
  import { seasonIds, seasonView } from "@logit/core/domain/season";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { listSplits } from "$lib/usecases/Splits/listSplits";
  import { blockStatus, blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { blockHeadline, blockSoFar, hardSetsPerWeek } from "@logit/core/domain/blockReview";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  // Last visit's numbers straight away; loaded again behind them.
  const was = lastShown<{ sessions: WorkoutSession[]; splits: WorkoutSplit[] }>("logit:shown:blocks");
  let sessions = $state<WorkoutSession[]>(was?.sessions ?? []);
  let splits = $state<WorkoutSplit[]>(was?.splits ?? []);
  let starting = $state(false);
  let pair = $state<[string, string] | null>(null);

  onMount(async () => {
    await loadBlocks();
    [sessions, splits] = await Promise.all([listRecentSessions(500).catch(() => []), listSplits().catch(() => [])]);
    keepShown("logit:shown:blocks", { sessions, splits });
  });

  const unit = $derived($profile.weightUnit);
  const kg = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatWeight(Math.abs(n), unit)}`;
  const splitName = (b: Mesocycle) => (b.plan.kind === "split" ? splits.find((s) => s.id === (b.plan as { splitId: string }).splitId)?.name : undefined);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const started = $derived([...$blocks].filter((b) => b.startedAtMs).sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0)));
  const now = Date.now();
  const rows = $derived(started.map((b) => {
    const so = blockSoFar(b, sessions);
    const st = blockStatus(b, now);
    const end = b.endedAtMs ?? (b.startedAtMs! + b.weeks.length * 7 * 86_400_000 - 1);
    const planned = so.workouts.length && b.plan.kind === "split" ? (splits.find((s) => s.id === (b.plan as { splitId: string }).splitId)?.days.filter((d) => !d.rest).length ?? 0) * b.weeks.length : 0;
    return { b, so, st, end, planned, head: blockHeadline(so), sets: hardSetsPerWeek(b, sessions) };
  }));
  const past = $derived(rows.filter((r) => r.st === "ended" || r.st === "done"));
  // A season's blocks show under the season; a running block wins over a paused or upcoming one.
  const own = $derived(rows.filter((r) => !r.b.season));
  const current = $derived(own.find((r) => r.st === "running") ?? own.find((r) => r.st === "paused" || r.st === "upcoming") ?? null);
  const compare = $derived.by(() => {
    if (past.length < 2) return null;
    const [aId, bId] = pair ?? [past[0]!.b.id, past[1]!.b.id];
    const a = past.find((r) => r.b.id === aId), b = past.find((r) => r.b.id === bId);
    if (!a || !b) return null;
    const names = [...new Set([...a.so.lifts, ...b.so.lifts].map((l) => l.name))].slice(0, 5);
    return { a, b, lifts: names.map((n) => ({ n, a: a.so.lifts.find((l) => l.name === n)?.changeKg, b: b.so.lifts.find((l) => l.name === n)?.changeKg })) };
  });
  const name = (r: { b: Mesocycle }) => blockTitle(r.b, splitName(r.b));
  const pairs = $derived(past.flatMap((a, i) => past.slice(i + 1).map((b) => [a, b] as const)).slice(0, 8));
  let planningSeason = $state(false);
  let meet = $state(false);
  // B15: bodyweight from a block's start to its end (only with weigh-ins near both).
  let bw = $state<((at: number) => number | null) | null>(null);
  void loadBodyweightLookup().then((f) => (bw = f)).catch(() => {});
  const bwChange = (r: { b: Mesocycle; end: number }) => {
    const a = bw?.(r.b.startedAtMs!), z = bw?.(Math.min(r.end, Date.now()));
    return a != null && z != null ? Math.round((z - a) * 10) / 10 : null;
  };
</script>

<div class="flex min-h-dvh flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/progress")} />
    <h1 class="page-title">Blocks</h1>
  </PageHeader>

  <div class="flex flex-col gap-4 px-4 pt-2">
    {#if current}
      <button type="button" class="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left" onclick={() => goto(`/blocks/${current.b.id}`)}>
        <span class="flex min-w-0 flex-1 flex-col"><b class="text-[15px] font-semibold">{name(current)}</b><span class="text-[13px] text-muted-foreground">{current.st === "upcoming" ? `Starts ${fmt(current.b.startedAtMs!)}` : current.st === "paused" ? "Paused" : "On now"} · {current.b.weeks.length} {current.b.weeks.length === 1 ? "week" : "weeks"}</span></span>
        <ChevronRight class="size-4 text-muted-foreground" />
      </button>
    {:else}
      <div class="flex flex-col gap-2 rounded-xl border border-dashed border-input p-3">
        <b class="text-[15px] font-semibold">Start a block</b>
        <span class="text-[13px] text-muted-foreground">A few weeks with an easier one at the end{$activeSplit ? `, on ${$activeSplit.name}` : ". You don't need a split for it"}.</span>
        <button type="button" class="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => (starting = true)} data-testid="start-block">Start a block</button>
      </div>
    {/if}

    <!-- Seasons (B34, B35): blocks in a row to a date. -->
    {#each seasonIds($blocks) as id (id)}
      {@const sv = seasonView($blocks, id, Date.now())}
      {#if sv && sv.parts.some((p) => p.status !== "done")}
        <button type="button" class="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left" onclick={() => goto(`/blocks/season/${id}`)}>
          <span class="flex min-w-0 flex-1 flex-col"><b class="text-[15px] font-semibold">{sv.name}</b><span class="text-[13px] text-muted-foreground">{sv.week ? `Week ${sv.week} of ${sv.of}` : `Starts ${fmt(sv.parts[0]!.from)}`} · {sv.weeksToGo} {sv.weeksToGo === 1 ? "week" : "weeks"} to go</span></span>
          <ChevronRight class="size-4 text-muted-foreground" />
        </button>
      {/if}
    {/each}
    {#if !seasonIds($blocks).some((id) => seasonView($blocks, id, Date.now())?.parts.some((p) => p.status !== "done"))}
      <button type="button" class="flex items-center gap-3 rounded-xl border border-dashed border-input p-3 text-left" onclick={() => (meet = true)} data-testid="plan-meet">
        <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">Training for a meet</b><span class="text-[13px] text-muted-foreground">The meet day and your total</span></span>
        <ChevronRight class="size-4 text-muted-foreground" />
      </button>
      <button type="button" class="flex items-center gap-3 rounded-xl border border-dashed border-input p-3 text-left" onclick={() => (planningSeason = true)} data-testid="plan-season">
        <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">Plan a season</b><span class="text-[13px] text-muted-foreground">Blocks in a row to an event, a goal or a date</span></span>
        <ChevronRight class="size-4 text-muted-foreground" />
      </button>
    {/if}

    {#if past.length}
      <div class="flex flex-col">
        {#each past as r (r.b.id)}
          <button type="button" class="flex items-center gap-3 border-b border-border py-3 text-left" onclick={() => goto(`/blocks/${r.b.id}`)}>
            <span class="flex min-w-0 flex-1 flex-col"><b class="text-[15px] font-semibold">{name(r)}</b>
              <span class="text-[13px] text-muted-foreground">{splitName(r.b) ? `${splitName(r.b)} · ` : ""}{r.b.weeks.length} weeks · ended {fmt(r.end)} · {r.so.sessions}{r.planned ? ` of ${r.planned}` : ""} workouts</span></span>
            {#if r.head}<span class="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{r.head.changeKg ? `${kg(r.head.changeKg)} ${r.head.name.toLowerCase()}` : "Same"}</span>{/if}
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
          </button>
        {/each}
      </div>
    {:else if !current}
      <p class="text-[14px] text-muted-foreground">Finished blocks show here with how each went.</p>
    {/if}

    {#if compare}
      <section class="flex flex-col gap-2" aria-label="Compare">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-[15px] font-semibold">Compare</h2>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger class="h-10 rounded-[10px] border border-border px-3 text-[13px] font-medium">{name(compare.a)} against {name(compare.b)} ▾</DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              {#each pairs as [a, b] (a.b.id + b.b.id)}
                <DropdownMenu.Item onSelect={() => (pair = [a.b.id, b.b.id])}>{name(a)} against {name(b)}</DropdownMenu.Item>
              {/each}
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        </div>
        <table class="w-full text-[14px]">
          <thead><tr class="text-left text-[12px] text-muted-foreground"><th class="py-1.5 font-medium">Estimated max</th><th class="py-1.5 text-right font-medium">{name(compare.b)}</th><th class="py-1.5 text-right font-medium">{name(compare.a)}</th></tr></thead>
          <tbody>
            {#each compare.lifts as l (l.n)}
              <tr class="border-t border-border"><td class="py-2.5">{l.n}</td><td class="py-2.5 text-right tabular-nums">{l.b != null ? kg(l.b) : "–"}</td><td class="py-2.5 text-right font-semibold tabular-nums">{l.a != null ? kg(l.a) : "–"}</td></tr>
            {/each}
            <tr><td colspan="3" class="pt-3 text-[12px] text-muted-foreground">Training</td></tr>
            <tr class="border-t border-border"><td class="py-2.5">Workouts</td><td class="py-2.5 text-right tabular-nums">{compare.b.so.sessions}{compare.b.planned ? ` of ${compare.b.planned}` : ""}</td><td class="py-2.5 text-right font-semibold tabular-nums">{compare.a.so.sessions}{compare.a.planned ? ` of ${compare.a.planned}` : ""}</td></tr>
            <tr class="border-t border-border"><td class="py-2.5">Hard sets a week</td><td class="py-2.5 text-right tabular-nums">{compare.b.sets}</td><td class="py-2.5 text-right font-semibold tabular-nums">{compare.a.sets}</td></tr>
            {#if bw && bwChange(compare.b) != null && bwChange(compare.a) != null}
              <tr class="border-t border-border"><td class="py-2.5">Bodyweight</td><td class="py-2.5 text-right tabular-nums">{formatWeightChange(bwChange(compare.b)!, $profile.weightUnit)}</td><td class="py-2.5 text-right font-semibold tabular-nums">{formatWeightChange(bwChange(compare.a)!, $profile.weightUnit)}</td></tr>
            {/if}
          </tbody>
        </table>
        <p class="text-[13px] text-muted-foreground">Each block from its own start. Deload weeks left out.</p>
      </section>
    {/if}
  </div>
</div>

{#if planningSeason}<SeasonSetupSheet bind:open={planningSeason} />{/if}
{#if meet}<MeetSheet bind:open={meet} />{/if}
<BlockSetupSheet open={starting} onOpenChange={(v) => (starting = v)} plan={$activeSplit ? { kind: "split", splitId: $activeSplit.id } : { kind: "none" }} planName={$activeSplit?.name} />
