<script lang="ts">
  import { Checkbox } from "$lib/components/ui/checkbox/index.js";
  import { untrack } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import { chip } from "$lib/components/ui/choice";
  import { DateField } from "$lib/components/ui/date-field";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import { profile } from "$lib/stores/profile.store";
  import { fromDisplayWeight, toDisplayWeight, trimWeight, type WeightUnit, formatEstimate, weightUnitLabel } from "@logit/core/domain/units";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { liftGoalSeries, recentPoints, repsGoalSeries, robustTrend, type Goal, type GoalTarget } from "@logit/core/domain/goals";
  import { getExerciseHistory } from "@logit/core/usecases/progression/getExerciseHistory";
  import { getExerciseRepo, getNutritionRepo, getProgressionRepo, getWorkoutRepo } from "$lib/data/repoProvider";
  import { goto } from "$app/navigation";
  import type { NutritionGoal } from "@logit/core/domain/nutrition";
  import { BODYWEIGHT_GOAL_KEY } from "@logit/core/domain/goalView";
  import GoalWeightSheet from "$lib/features/bodyweight/GoalWeightSheet.svelte";
  import { currentBodyweightKg } from "$lib/features/bodyweight/bodyweight";

  /**
   * Set or change a goal. Bodyweight isn't stored here: it's the nutrition goal's target
   * weight, set in place with the weight page's own sheet (round 30, call D), then its goal page opens.
   */
  const {
    goal,
    saving = false,
    onsave,
  }: {
    goal?: Goal;
    saving?: boolean;
    onsave: (target: GoalTarget, deadlineIso: string | null) => void;
  } = $props();

  type Kind = "lift" | "reps" | "count" | "bodyweight";
  const KINDS: { id: Kind; label: string }[] = [
    { id: "lift", label: "Lift" },
    { id: "reps", label: "Reps" },
    // "Total" read as squat + bench + deadlift to a powerlifter (30.16): that's the meet's total now.
    { id: "count", label: "Count" },
    { id: "bodyweight", label: "Bodyweight" },
  ];

  const unit = $derived(($profile.weightUnit ?? "kg") as WeightUnit);
  const seed = untrack(() => goal);
  const seedUnit = untrack(() => ($profile.weightUnit ?? "kg") as WeightUnit);
  const t = seed?.target;
  const today = localDateIso();
  const year = today.slice(0, 4);

  let kind = $state<Kind>(t?.type ?? "lift");
  let exercise = $state<{ name: string; exerciseId?: string } | null>(
    t && t.type !== "count" ? { name: t.exerciseName, exerciseId: t.exerciseId } : null,
  );
  let weight = $state(t?.type === "lift" ? trimWeight(Math.round(toDisplayWeight(t.weightKg, seedUnit) * 4) / 4) : "");
  let reps = $state(t?.type === "lift" || t?.type === "reps" ? String(t.reps) : t ? "" : "1");
  let metric = $state<"sessions" | "volume">(t?.type === "count" ? t.metric : "sessions");
  let countTarget = $state(
    t?.type === "count"
      ? String(t.metric === "volume" ? Math.round(toDisplayWeight(t.target, seedUnit)) : t.target)
      : "",
  );
  let startIso = $state<string | undefined>(t?.type === "count" ? t.startIso : `${year}-01-01`);
  let hasDeadline = $state(!!seed?.deadlineIso);
  let deadlineIso = $state<string | undefined>(seed?.deadlineIso ?? (t ? undefined : `${year}-12-31`));

  // Reps default to 1 for a lift, and need typing for a reps goal.
  function pickKind(k: Kind) {
    if (k === kind) return;
    if (k === "reps" && reps === "1") reps = "";
    if (k === "lift" && reps === "") reps = "1";
    if (k === "count" && !seed) hasDeadline = true;
    kind = k;
  }

  // Where you're at now for the picked exercise, so the target can be realistic.
  let hint = $state<string | null>(null);
  // Where they are now for the goal's reps (kg), to say when a target is already about there (call 4: an
  // 80 × 5 goal for June was "reached" the evening it was set).
  let nowKg = $state<number | null>(null);
  const step = $derived(unit === "lbs" ? 5 : 2.5);
  const nowShown = $derived(nowKg == null ? null : Math.round(toDisplayWeight(nowKg, unit) / step) * step);
  const alreadyThere = $derived(kind === "lift" && !seed && nowShown != null && Number(weight) > 0 && Number(weight) <= nowShown);
  $effect(() => {
    const ex = exercise;
    const k = kind;
    const r = Number(reps);
    const u = unit;
    hint = null;
    nowKg = null;
    if (!ex || (k !== "lift" && k !== "reps")) return;
    const goalReps = k === "lift" && r >= 1 ? Math.round(r) : 1;
    void getExerciseHistory(
      { id: ex.exerciseId, name: ex.name },
      { workoutRepo: getWorkoutRepo(), exerciseRepo: getExerciseRepo(), progressionRepo: getProgressionRepo() },
      { includeExcluded: true, beforeLogIt: true },
    ).then(({ history }) => {
      if (history.length === 0) {
        hint = "No sessions with this exercise yet.";
        return;
      }
      if (k === "reps") {
        const best = Math.max(...repsGoalSeries(history, { reps: 1 }).points.map((p) => p.value));
        hint = `Best so far: ${best} reps in a set.`;
        return;
      }
      const series = liftGoalSeries(history, { weightKg: Infinity, reps: goalReps });
      const nowMs = Date.now();
      const recent = recentPoints(series.points, nowMs, 84, 4);
      const trend = recent.length >= 4 ? robustTrend(recent) : null;
      const now = trend?.valueAt(nowMs) ?? series.points.at(-1)?.value;
      if (now == null) return;
      hint = `You're at ${formatEstimate(now, u)} for ${goalReps === 1 ? "1 rep" : `${goalReps} reps`} now.`;
      nowKg = now;
    }).catch(() => {});
  });

  // Bodyweight: the goal weight sheet, in place. Leaving for another page came back to a reset "New goal" (30.159).
  let weightSheet = $state<{ goal: NutritionGoal | null; currentKg: number | null } | null>(null);
  async function openWeightSheet() {
    const repo = getNutritionRepo();
    const [g, entries] = await Promise.all([repo.getGoal().catch(() => null), repo.listWeightEntries().catch(() => [])]);
    weightSheet = { goal: g, currentKg: currentBodyweightKg(entries.filter((e) => !e.deletedAtMs)) };
  }

  const valid = $derived.by(() => {
    if (kind === "bodyweight") return false;
    if (hasDeadline && !deadlineIso) return false;
    if (kind === "count") return Number(countTarget) > 0 && !!startIso;
    if (!exercise) return false;
    if (kind === "lift") return Number(weight) > 0 && Number(reps) >= 1;
    return Number(reps) >= 1;
  });

  function build(): GoalTarget | null {
    if (kind === "count") {
      const n = Number(countTarget);
      return {
        type: "count",
        metric,
        target: metric === "volume" ? fromDisplayWeight(n, unit) : Math.round(n),
        startIso: startIso!,
      };
    }
    if (!exercise) return null;
    if (kind === "lift") {
      return {
        type: "lift",
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.name,
        weightKg: fromDisplayWeight(Number(weight), unit),
        reps: Math.round(Number(reps)),
      };
    }
    if (kind === "reps") {
      return { type: "reps", exerciseId: exercise.exerciseId, exerciseName: exercise.name, reps: Math.round(Number(reps)) };
    }
    return null;
  }

  function save() {
    const target = build();
    if (!target || !valid) return;
    onsave(target, hasDeadline ? (deadlineIso ?? null) : null);
  }

  const input = "h-10 bg-muted rounded-md px-2 text-sm outline-none focus:ring-1 focus:ring-ring";
</script>

<div class="flex flex-col gap-5 px-3 py-4">
  {#if !seed}
    <div class="flex flex-col gap-1.5">
      <span class="text-[11px] text-muted-foreground">Kind of goal</span>
      <div class="flex flex-wrap gap-2">
        {#each KINDS as k (k.id)}
          <button type="button" class={chip(kind === k.id)} aria-pressed={kind === k.id} onclick={() => pickKind(k.id)}>{k.label}</button>
        {/each}
      </div>
      <p class="text-xs text-muted-foreground">
        {#if kind === "lift"}A weight for a number of reps, e.g. bench 100 {weightUnitLabel(unit)} × 1 or squat 140 {weightUnitLabel(unit)} × 5.
        {:else if kind === "reps"}Reps in one set, e.g. 20 pull-ups.
        {:else if kind === "count"}A running total, e.g. 200 workouts this year.
        {:else}Your target weight.{/if}
      </p>
    </div>
  {/if}

  {#if kind === "bodyweight"}
    <div class="flex flex-col gap-3 rounded-lg border border-border p-3">
      <p class="text-sm">
        A weight to aim for. It shows here with a projection and on your weight page, and nutrition targets follow it.
      </p>
      <Button variant="outline" onclick={() => void openWeightSheet()}>Set goal weight</Button>
    </div>
  {:else if kind === "count"}
    <div class="flex flex-col gap-1.5">
      <span class="text-[11px] text-muted-foreground">Count</span>
      <div class="flex gap-2">
        <button type="button" class={chip(metric === "sessions")} aria-pressed={metric === "sessions"} onclick={() => (metric = "sessions")}>Workouts</button>
        <button type="button" class={chip(metric === "volume")} aria-pressed={metric === "volume"} onclick={() => (metric = "volume")}>Weight lifted</button>
      </div>
    </div>
    <label class="flex flex-col gap-1">
      <span class="text-[11px] text-muted-foreground">Target</span>
      <div class="flex items-center gap-2">
        <input class="{input} w-32" inputmode="numeric" placeholder={metric === "sessions" ? "200" : "1000000"} bind:value={countTarget} />
        <span class="text-sm text-muted-foreground">{metric === "sessions" ? "workouts" : unit}</span>
      </div>
    </label>
    <div class="flex flex-col gap-1">
      <span class="text-[11px] text-muted-foreground">Counting from</span>
      <div class="flex items-center gap-2">
        <DateField bind:value={startIso} aria-label="Counting from" class="w-[9.5rem]" />
        <button type="button" class={chip(startIso === `${year}-01-01`)} onclick={() => (startIso = `${year}-01-01`)}>1 Jan</button>
        <button type="button" class={chip(startIso === today)} onclick={() => (startIso = today)}>Today</button>
      </div>
    </div>
  {:else}
    <div class="flex flex-col gap-1">
      <span class="text-[11px] text-muted-foreground">Exercise</span>
      {#if exercise}
        <div class="flex h-10 items-center justify-between gap-2 rounded-md bg-muted px-2">
          <span class="truncate text-sm">{exercise.name}</span>
          {#if !seed}
            <button type="button" class="h-10 shrink-0 text-xs text-primary" onclick={() => (exercise = null)}>Change</button>
          {/if}
        </div>
      {:else}
        <ExerciseSearchInput placeholder="e.g. Bench Press" onConfirm={(sel) => (exercise = sel)} />
      {/if}
      {#if hint}<p class="text-xs text-muted-foreground">{hint}</p>{/if}

    </div>

    <div class="flex items-end gap-3">
      {#if kind === "lift"}
        <label class="flex flex-col gap-1">
          <span class="text-[11px] text-muted-foreground">Weight ({weightUnitLabel(unit)})</span>
          <input class="{input} w-24" inputmode="decimal" placeholder="100" bind:value={weight} />
        </label>
        <span class="pb-2.5 text-sm text-muted-foreground">×</span>
      {/if}
      <label class="flex flex-col gap-1">
        <span class="text-[11px] text-muted-foreground">Reps{kind === "reps" ? " in one set" : ""}</span>
        <input class="{input} w-20" inputmode="numeric" placeholder={kind === "reps" ? "20" : "1"} bind:value={reps} />
      </label>
    </div>
    <!-- Under the fields, not between them: it appeared mid-typing and moved Reps from under the finger (round 29). -->
    {#if alreadyThere && nowShown != null}
        <div class="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
          <span>That's about where you are now.</span>
          <button type="button" class="h-9 shrink-0 rounded-md border border-border bg-background px-3 font-medium" onclick={() => (weight = trimWeight(nowShown + step))}>Aim for {trimWeight(nowShown + step)} {weightUnitLabel(unit)}</button>
        </div>
      {/if}
  {/if}

  {#if kind !== "bodyweight"}
    <div class="flex flex-col gap-1.5">
      <label class="flex items-center gap-2 text-sm">
        <Checkbox bind:checked={hasDeadline} />
        By a date
      </label>
      {#if hasDeadline}
        <DateField bind:value={deadlineIso} minIso={today} aria-label="Deadline" class="w-[9.5rem]" />
        <p class="text-xs text-muted-foreground">The chart shows whether you're on track for it.</p>
      {/if}
    </div>

    <Button class="w-full" disabled={!valid || saving} onclick={save}>{seed ? "Save" : "Set goal"}</Button>
  {/if}
</div>

{#if weightSheet}
  <GoalWeightSheet goal={weightSheet.goal} currentKg={weightSheet.currentKg} {unit} onclose={() => (weightSheet = null)}
    onsaved={(g) => { weightSheet = null; if (g.targetWeightKg != null) void goto(`/progress/goals/${BODYWEIGHT_GOAL_KEY}`, { replaceState: true }); }} />
{/if}
