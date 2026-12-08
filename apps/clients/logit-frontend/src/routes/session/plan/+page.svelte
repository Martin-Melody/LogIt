<script lang="ts">
  import type { SessionWeek } from "@logit/core/domain/weekTypes";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { getWorkoutRepo } from "$lib/data/repoProvider";
  import { profile } from "$lib/stores/profile.store";
  import { getSplit } from "$lib/usecases/Splits/getSplit";
  import { sourceFromSplitDay } from "@logit/core/domain/sessionHistory";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
  import { advanceRotation } from "$lib/usecases/Splits/splitRotation";
  import { clearDayOverride } from "$lib/stores/todaysPlan.store";
  import { formatPrescription, changeTagClass } from "$lib/features/session/planFormat";
  import type { SessionPlan } from "@logit/core/usecases/progression/planSession";
  import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
  import type { CardioBlockData, MobilityBlockData, SessionBlock, StrengthBlockData } from "@logit/core/domain/workout";
  import { blockGroup, groupLabel, mobilitySetGroups, supersetMembers } from "@logit/core/domain/workout";

  // "Today's plan": shown before a split day starts. Nothing is saved (and the
  // split rotation doesn't move) until Start is pressed.
  const splitId = $derived(page.url.searchParams.get("split"));
  const dayId = $derived(page.url.searchParams.get("day"));
  // Set by the home widget, which records the rotation (by the scheduled day in
  // "original" mode). Starting from the split page never touched the rotation.
  const recordDayId = $derived(page.url.searchParams.get("record"));

  // From "Replace your current workout?": the running draft is discarded on Start.
  const replacing = $derived(page.url.searchParams.get("replace") === "1");
  // From a Start button that showed the day already (21.14): plan it and start, no second look.
  const going = $derived(page.url.searchParams.get("go") === "1");

  let day = $state<SplitDay | null>(null);
  let split: WorkoutSplit | null = null;
  let plan = $state<(SessionPlan & { week?: SessionWeek }) | null>(null);
  let error = $state<string | null>(null);
  let starting = $state(false);

  type Row =
    | { kind: "strength"; id: string; name: string; prescription: string | null; tag?: { text: string; cls: string }; detail?: string; last?: string; grouped: boolean }
    | { kind: "cardio"; id: string; name: string; grouped: boolean }
    | { kind: "mobility"; id: string; name: string; prescription: string; grouped: boolean }
    | { kind: "group"; id: string; name: string; detail: string };

  /** "3 × 30 s hold · each side", "3 × 12 reps". */
  function drillPrescription(d: MobilityBlockData): string {
    const rounds = mobilitySetGroups(d).length;
    const first = [...d.sets].sort((a, b) => a.orderIndex - b.orderIndex)[0];
    const each =
      d.metric === "hold"
        ? first?.targetSec ? `${first.targetSec} s hold` : "hold"
        : first?.reps ? `${first.reps} reps` : "reps";
    return `${rounds} × ${each}${d.perSide ? " · each side" : ""}`;
  }

  function fatigueNote(pct: number | undefined): string | undefined {
    const p = Math.round(pct ?? 0);
    return p > 0 ? `${p}% lighter: earlier exercises work the same muscles.` : undefined;
  }

  const rows = $derived.by((): Row[] => {
    if (!plan) return [];
    let lastGroup: string | undefined;
    return [...plan.session.blocks]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .flatMap((b): Row[] => {
        const group = blockGroup(b);
        const grouped = !!group;
        const header: Row[] = [];
        if (group && group.id !== lastGroup) {
          const members = supersetMembers(plan!.session, group.id);
          header.push({
            kind: "group",
            id: group.id,
            name: groupLabel(members.length, group.label, group.kind),
            detail: `${members.length} exercise${members.length === 1 ? "" : "s"}`,
          });
        }
        lastGroup = group?.id;
        return [...header, ...blockRows(b, grouped)];
      });
  });

  function blockRows(b: SessionBlock, grouped: boolean): Row[] {
    const unit = $profile.weightUnit;
    if (b.type === "strength") {
      const d = b.data as StrengthBlockData;
      const s = plan!.suggestions[b.id];
      // The sets as planned: a block's set change (the week plan, next block's sets) adds or takes sets after the
      // suggestion, so the line follows the planned count, repeating the suggestion's last set.
      const n = d.sets.filter((x) => x.setType !== "warmup").length;
      const sets = s && n && n !== s.sets.length ? (n > s.sets.length ? [...s.sets, ...Array.from({ length: n - s.sets.length }, () => s.sets.at(-1)!)] : s.sets.slice(0, n)) : s?.sets;
      return [{
        kind: "strength",
        id: b.id,
        name: d.exerciseName,
        // A grouped exercise has its rounds as sets even with no plan behind them.
        prescription: s && sets ? formatPrescription(sets, unit, !!s.bodyweightLoad) : grouped && d.sets.length ? `${d.sets.length} sets` : null,
        tag: s?.change ? { text: s.change.text, cls: changeTagClass(s.change.kind) } : undefined,
        detail: [s?.change?.detail, fatigueNote(s?.reasoning?.computed?.fatigueDiscountPct), d.weekPlan ? `Week plan: ${d.weekPlan.delta > 0 ? "+" : "−"}${Math.abs(d.weekPlan.delta)} set (${d.weekPlan.why}).` : null].filter(Boolean).join(" "),
        grouped,
      }];
    }
    if (b.type === "cardio") return [{ kind: "cardio", id: b.id, name: (b.data as CardioBlockData).activityName, grouped }];
    if (b.type === "mobility") {
      const d = b.data as MobilityBlockData;
      return [{ kind: "mobility", id: b.id, name: d.drillName, prescription: drillPrescription(d), grouped }];
    }
    return [];
  }

  const exerciseCount = $derived(rows.filter((r) => r.kind !== "group").length);

  const workingSetCount = $derived(
    plan
      ? plan.session.blocks
          .filter((b) => b.type === "strength")
          .reduce((n, b) => n + (b.data as StrengthBlockData).sets.filter((s) => s.setType === "normal").length, 0)
      : 0,
  );

  onMount(async () => {
    if ($currentSession && !replacing) {
      // A workout is already running — that's where this should go.
      await goto("/session/current", { replaceState: true });
      return;
    }
    try {
      if (!splitId || !dayId) throw new Error("No split day picked.");
      split = await getSplit(splitId);
      day = split?.days.find((d) => d.id === dayId) ?? null;
      if (!day) throw new Error("That split day no longer exists.");
      plan = await planSplitDay(day, { splitId: splitId ?? undefined });
      // No progression algorithm picked: nothing to preview, just start.
      if (going || Object.keys(plan.suggestions).length === 0) await start();
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't plan this workout";
    }
  });

  async function start() {
    if (!plan || starting) return;
    starting = true;
    try {
      if (splitId && recordDayId) {
        advanceRotation(splitId, recordDayId);
        clearDayOverride();
      }
      const previous = replacing ? $currentSession : null;
      if (previous) {
        const repo = getWorkoutRepo();
        await repo.clearDraftSession();
        await repo.deleteSession(previous.id);
      }
      // Keeps where it came from and the plan as shown, for the history.
      const source = split && day ? sourceFromSplitDay(split, day, plan.session, plan.week) : null;
      await currentSession.startPlanned(source ? { ...plan.session, source } : plan.session);
      await goto("/session/current", { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't start the workout";
      starting = false;
    }
  }
</script>

<div class="flex min-h-dvh flex-col">
  <PageHeader>
    <BackButton onclick={() => back("/")} />
    <h1 class="page-title">{going && !error ? "Starting" : "Today's plan"}</h1>
  </PageHeader>

  {#if error}
    <p class="border-b border-border px-3 py-2 text-sm text-destructive">{error}</p>
  {/if}

  {#if going && !error}
    <p class="px-6 py-10 text-center text-sm text-muted-foreground" role="status">Starting {day?.name ?? "your workout"}…</p>
  {:else if day}
    <div class="border-b border-border px-3 pb-3 pt-4">
      <h2 class="text-xl font-bold">{day.name ?? "Workout"}</h2>
      {#if plan}
        <p class="mt-0.5 text-xs text-muted-foreground">
          {exerciseCount} exercise{exerciseCount === 1 ? "" : "s"} · {workingSetCount} working set{workingSetCount === 1 ? "" : "s"}
        </p>
      {/if}
    </div>
  {/if}

  <!-- Straight in from a Start button: only "Starting…", not the plan flashing up for a second (Martin, 2026-12-08). -->
  {#if !going || error}
  <div class="flex-1 pb-32">
    {#if !plan && !error}
      <p class="px-3 py-6 text-sm text-muted-foreground">Working out today's numbers…</p>
    {/if}
    {#each rows as row (row.id)}
      {#if row.kind === "group"}
        <div class="border-b border-primary/30 bg-primary/[0.03] px-3 pb-1.5 pt-3" data-testid="plan-group">
          <p class="text-xs font-medium uppercase tracking-wide text-primary">{row.name}</p>
          <p class="text-xs text-muted-foreground">{row.detail}</p>
        </div>
      {:else}
      <div class="flex flex-col gap-0.5 border-b border-border px-3 py-3 {row.grouped ? 'ml-3 border-l-2 border-l-primary/30' : ''}" data-testid="plan-row">
        <div class="flex items-center gap-2">
          <span class="flex-1 text-sm">{row.name}</span>
          {#if row.kind === "strength" && row.tag}
            <span class={row.tag.cls}>{row.tag.text}</span>
          {/if}
        </div>
        {#if row.kind === "strength"}
          {#if row.prescription}
            <p class="text-[15px] font-semibold tabular-nums">{row.prescription}</p>
          {:else}
            <p class="text-sm text-muted-foreground">No plan yet. Log it and the next one will have one.</p>
          {/if}
          {#if row.detail}
            <p class="text-xs text-muted-foreground">{row.detail}</p>
          {/if}
        {:else if row.kind === "mobility"}
          <p class="text-[15px] font-semibold tabular-nums">{row.prescription}</p>
        {:else}
          <p class="text-sm text-muted-foreground">Cardio</p>
        {/if}
      </div>
      {/if}
    {/each}
  </div>

  <div class="fixed bottom-0 left-0 right-0 border-t border-border bg-background px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
    <Button class="h-12 w-full text-[15px]" disabled={!plan || starting} onclick={start}>
      {starting ? "Starting…" : "Start workout"}
    </Button>
  </div>
  {/if}
</div>
