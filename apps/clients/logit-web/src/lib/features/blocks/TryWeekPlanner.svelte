<!-- Try a week planner on a past block week (B53, decision 18): last week's sets against each muscle's aim, what
     planned that week, and what this planner would have changed. -->
<script lang="ts">
  import OptionSelect from "$lib/components/option-select.svelte";
  import { blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { addWeeks, weekIndex } from "@logit/core/domain/time";
  import { planWeek, setsInWeek, weekLifts, weekPlanFromPlugin, weekPlannerInput, type WeekChange } from "@logit/core/domain/weekPlanner";
  import { DEFAULT_SET_TARGETS } from "@logit/core/domain/weeklySets";
  import { isEasierWeek } from "@logit/core/domain/weekTypes";
  import type { MuscleGroup } from "@logit/core/domain/exercise";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  // shortcut: the phone's set-change limit and own aims aren't on the web, so this uses 2 and LogIt's aims; read them from synced prefs when the web has them.
  const MAX = 2;

  const { name, run, blocks, sessions, splits, musclesOf }: {
    name: string; run: ((input: unknown) => Promise<unknown>) | null;
    blocks: Mesocycle[]; sessions: WorkoutSession[]; splits: WorkoutSplit[]; musclesOf: (n: string) => MuscleGroup[] | undefined;
  } = $props();

  // Block weeks that have started (each is planned at its start), week 2 on (week 1 has no week before it).
  const weeks = $derived(blocks.filter((b) => b.plan.kind === "split" && b.startedAtMs && b.startedAtMs <= Date.now()).flatMap((b) => {
    const done = Math.min(b.weeks.length, weekIndex(b.startedAtMs!, Date.now()) + 1);
    return Array.from({ length: Math.max(0, done - 1) }, (_, i) => ({ b, n: done - i }));
  }));
  const splitOf = (b: Mesocycle) => splits.find((x) => x.id === (b.plan as { splitId: string }).splitId);
  let pick = $state("");
  $effect(() => { if (!pick && weeks[0]) pick = `${weeks[0].b.id}|${weeks[0].n}`; });
  const at = $derived(weeks.find((w) => `${w.b.id}|${w.n}` === pick) ?? null);
  const split = $derived(at ? splitOf(at.b) : undefined);
  // shortcut: a paused block's weeks are later than this; uses the start date plus whole weeks.
  const from = $derived(at ? addWeeks(at.b.startedAtMs!, at.n - 1) : 0);
  const last = $derived(at ? setsInWeek(sessions, addWeeks(from, -1), musclesOf) : new Map<MuscleGroup, number>());
  const easier = $derived(at ? isEasierWeek(at.b.weeks[at.n - 1] ?? null) : false);
  const logit = $derived(split && !easier ? planWeek(split, last, musclesOf, { maxPerMuscle: MAX }).changes : []);
  const ran = $derived(at?.b.weekPlans?.[at.n] ?? null);
  let mine = $state<WeekChange[] | null>(null);
  let failed = $state(false);
  $effect(() => {
    const s = split, a = at, l = last;
    mine = null; failed = false;
    if (!run || !s || !a || easier) return;
    const lifts = weekLifts(s, musclesOf);
    void run({ ...weekPlannerInput(lifts, l, () => undefined, MAX, { number: a.n, of: a.b.weeks.length }), preferences: {} })
      .then((out) => { const r = weekPlanFromPlugin(out, lifts, MAX); mine = r.changes; failed = r.changes.length === 0 && !(out && typeof out === "object" && Array.isArray((out as { changes?: unknown }).changes)); })
      .catch(() => (failed = true));
  });
  const muscles = $derived([...new Set(split ? weekLifts(split, musclesOf).flatMap((l) => l.muscles) : [])].sort((a, b) => (last.get(b) ?? 0) - (last.get(a) ?? 0)));
  const cap = (m: string) => m[0]!.toUpperCase() + m.slice(1);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
</script>

{#snippet changes(title: string, list: WeekChange[] | null, empty: string)}
  <section class="flex min-w-0 flex-[1_1_300px] flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <h2 class="text-sm font-semibold">{title}</h2>
    {#if list == null}<p class="text-[13px] text-muted-foreground">Planning…</p>
    {:else if !list.length}<p class="text-[13px] text-muted-foreground">{empty}</p>
    {:else}
      <ul class="flex flex-col gap-1.5 text-[13px]">
        {#each list as c, i (i)}<li><b class="font-semibold">{c.delta > 0 ? "+" : "−"}{Math.abs(c.delta)} {cap(c.muscle)}</b> · {c.at.map((a) => `${a.exercise} (${a.day})`).join(", ")}<span class="block text-xs text-muted-foreground">{c.why}</span></li>{/each}
      </ul>
    {/if}
  </section>
{/snippet}

{#if !at || !split}
  <p class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">Two weeks into a block on a split and you can try week planners on it here.</p>
{:else}
  <div class="w-72"><OptionSelect size="sm" bind:value={pick} aria-label="Week to try it on" options={weeks.map((w) => ({ value: `${w.b.id}|${w.n}`, label: `${blockTitle(w.b, splitOf(w.b)?.name)}, week ${w.n} (${fmt(addWeeks(w.b.startedAtMs!, w.n - 1))})` }))} /></div>
  {#if easier}
    <p class="text-[13px]">Week {at.n} was easier on purpose. Week planners leave those weeks alone, so there's nothing to compare.</p>
  {:else}
    <section class="flex flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
      <h2 class="text-sm font-semibold">The week before (from {fmt(addWeeks(from, -1))}): sets per muscle against the aim</h2>
      <div class="flex flex-wrap gap-2 text-[13px]">
        {#each muscles as m (m)}
          {@const a = DEFAULT_SET_TARGETS[m]}
          {@const n = last.get(m) ?? 0}
          <span class="rounded-md px-2 py-1 {a && n < a.lo ? 'bg-warning/12 text-warning' : a && n > a.hi + 1 ? 'bg-primary/10' : 'bg-muted'}">{cap(m)} {n}{a ? ` of ${a.lo}–${a.hi}` : ""}</span>
        {/each}
      </div>
    </section>
    <div class="flex flex-wrap items-start gap-4">
      {@render changes(`What ran week ${at.n}${ran?.by ? ` (${ran.by})` : ran ? " (LogIt)" : ""}${ran?.undone ? ", undone" : ""}`, ran?.changes ?? [], ran ? "No changes that week." : "No week plan ran: it was off, or the week wasn't opened on the phone.")}
      {@render changes(`What ${name} would have changed`, run ? (failed ? [] : mine) : logit, failed ? "It didn't give an answer LogIt could use, so LogIt's plan would have run." : "No changes: every muscle was inside its aim.")}
    </div>
    <p class="text-xs text-muted-foreground">Uses LogIt's aims per muscle and up to {MAX} sets a muscle; your phone uses your own. Week planners only change days you already train.</p>
  {/if}
{/if}
