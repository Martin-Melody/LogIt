<script lang="ts">
  import { formatRate, weightUnitLabel } from "@logit/core/domain/units";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { slide } from "svelte/transition";
  import { ChevronDown } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { Badge } from "$lib/components/ui/badge";
  import * as Select from "$lib/components/ui/select";
  import DateField from "$lib/components/ui/date-field";
  import {
    createWeightEntry,
    defaultNutritionGoal,
    localDateIso,
    resolveAlgorithmId,
    touchGoal,
    type ActivityLevel,
    type GoalType,
    type NutritionGoal,
    type Sex,
  } from "@logit/core/domain/nutrition";
  import { macroTargets } from "@logit/core/nutrition/targets";
  import { smoothWeightSeries } from "@logit/core/nutrition/trend";
  import type { AlgorithmPreferencesField, NutritionAlgorithmMeta } from "@logit/core/domain/nutritionAlgorithm";
  import {
    getNutritionAlgorithmConfig,
    getNutritionAlgorithmPreferences,
    setNutritionAlgorithm,
    setNutritionAlgorithmPreferences,
  } from "@logit/core/usecases/nutrition/getNutritionAlgorithmConfig";
  import { recentDailyIntake } from "@logit/core/usecases/nutrition/getNutritionTargets";
  import type { DailyIntakePoint } from "@logit/core/domain/nutritionAlgorithm";
  import type { WeightEntry } from "@logit/core/domain/nutrition";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { getNutritionDeps } from "$lib/features/nutrition/deps";
  import { pushNutritionGoal, pushWeightEntry, lastSyncedAt } from "$lib/sync/syncService";
  import { getAccountItem } from "$lib/data/accountStorage";
  import { GOAL_LABELS, type TrainingGoal } from "@logit/core/domain/starterPlan";
  import { profile } from "$lib/stores/profile.store";
  import AlgorithmPreferencesForm from "$lib/components/AlgorithmPreferencesForm.svelte";
  import {
    displayToKg,
    kgToDisplay,
    fmtKcal,
    fmtGrams,
    type WeightUnit,
  } from "$lib/features/nutrition/nutrition";

  const ACTIVITY: { value: ActivityLevel; label: string }[] = [
    { value: "sedentary", label: "Sedentary — desk job, little exercise" },
    { value: "light", label: "Light — 1–3 workouts/week" },
    { value: "moderate", label: "Moderate — 3–5 workouts/week" },
    { value: "very", label: "Very active — 6–7 workouts/week" },
    { value: "extra", label: "Extra — hard training or physical job" },
  ];

  const ui = $state({ loading: true, saved: false });
  // First set-up (decision 4, Martin 2026-11-30): the goal from onboarding is already picked, sex isn't
  // (nothing chosen for someone), today's weight is asked here, and the rest waits under Advanced.
  let firstSetup = $state(false);
  let sexPicked = $state(true);
  let advanced = $state(false);
  let fromPlan = $state<string | null>(null);
  let weightTodayDisplay = $state("");
  const GOALS: [GoalType, string][] = [["lose", "Lose fat"], ["maintain", "Maintain"], ["gain", "Gain"]];
  let goal = $state<NutritionGoal>(defaultNutritionGoal());
  let currentWeightKg = $state<number | null>(null);
  let weightEntries = $state<WeightEntry[]>([]);
  let dailyIntake = $state<DailyIntakePoint[]>([]);

  // Algorithm picker + its live preferences.
  let algorithms = $state<(NutritionAlgorithmMeta & { hasPreferences: boolean })[]>([]);
  let algoSchema = $state<AlgorithmPreferencesField[]>([]);
  let algoPrefs = $state<Record<string, unknown>>({});
  const selectedAlgoId = $derived(resolveAlgorithmId(goal));

  const weightUnit = $derived(($profile.weightUnit ?? "kg") as WeightUnit);
  const heightUnit = $derived(($profile.heightUnit ?? "cm") as "cm" | "in");

  // Rate is edited in display units; stored as kg/week.
  let rateDisplay = $state("0.5");
  let targetWeightDisplay = $state("");
  let heightDisplay = $state("");

  /** The goal as currently edited in the form (before Save). */
  function liveGoal(): NutritionGoal {
    return {
      ...goal,
      heightCm:
        heightUnit === "in"
          ? (Number(heightDisplay) || 0) * 2.54
          : Number(heightDisplay) || undefined,
      targetRateKgPerWeek:
        goal.goalType === "maintain" ? 0 : displayToKg(Number(rateDisplay) || 0, weightUnit),
      targetWeightKg: targetWeightDisplay
        ? displayToKg(Number(targetWeightDisplay), weightUnit)
        : undefined,
    };
  }

  // Their weight: the trend, else the one typed here today.
  const effectiveWeightKg = $derived(currentWeightKg ?? (Number(weightTodayDisplay) > 0 ? displayToKg(Number(weightTodayDisplay), weightUnit) : null));
  const paceLine = $derived(goal.goalType === "maintain" ? "" : `About ${formatRate(displayToKg(Number(rateDisplay) || 0, weightUnit), weightUnit)} a week.`);
  const missing = $derived([
    !sexPicked && "female or male",
    !goal.birthDateIso && "your birth date",
    !heightDisplay && "your height",
    effectiveWeightKg == null && "your weight",
  ].filter((x): x is string => !!x));

  let previewAlgo = $state<
    import("@logit/core/domain/nutritionAlgorithm").NutritionAlgorithm | null
  >(null);

  type Preview = {
    kcal: number;
    macros: import("@logit/core/domain/nutrition").MacroTotals;
    sourceLabel: string;
    maintenanceKcal: number | null;
  };
  let preview = $state<Preview | null>(null);

  // computeTargets() may be async (community algorithms run in the sandbox), so
  // the live preview is an effect, not a $derived. A run token drops stale
  // results if inputs change mid-compute.
  let previewRun = 0;
  $effect(() => {
    const algo = previewAlgo;
    const g = liveGoal();
    const w = effectiveWeightKg;
    const prefs = algoPrefs;
    const entries = weightEntries;
    const intake = dailyIntake;

    if (!algo) {
      preview = null;
      return;
    }
    const token = ++previewRun;
    void Promise.resolve(
      algo.computeTargets({
        goal: g,
        currentWeightKg: w ?? undefined,
        weightEntries: entries,
        dailyIntakeKcal: intake,
        userPreferences: prefs,
        now: Date.now(),
      }),
    )
      .then((out) => {
        if (token !== previewRun) return;
        if (!out.kcal || out.kcal <= 0) {
          preview = null;
          return;
        }
        preview = {
          kcal: out.kcal,
          macros:
            out.macros ??
            macroTargets({
              kcalTarget: out.kcal,
              weightKg: w ?? 0,
              proteinGPerKg: g.proteinGPerKg,
              fatPct: g.fatPct,
            }),
          sourceLabel: out.sourceLabel ?? "",
          maintenanceKcal: out.maintenanceKcal ?? null,
        };
      })
      .catch(() => {
        if (token === previewRun) preview = null;
      });
  });

  async function loadAlgorithm(id: string) {
    const deps = getNutritionDeps();
    const [prefs, algo] = await Promise.all([
      getNutritionAlgorithmPreferences(goal, id, deps),
      deps.nutritionAlgorithmRegistry.get(id),
    ]);
    algoSchema = prefs?.schema ?? [];
    algoPrefs = prefs?.values ?? {};
    previewAlgo = algo;
  }

  /** Onboarding's answers: its goal becomes the nutrition goal, its days the activity level. */
  function fromOnboarding(): { goalType: GoalType; rateKg: number; activity: ActivityLevel; label: string } | null {
    try {
      const a = JSON.parse(getAccountItem("logit:onboarding:answers") ?? "null") as { goal?: TrainingGoal | null; days?: number | null } | null;
      if (!a?.goal) return null;
      const goalType: GoalType = a.goal === "leaner" ? "lose" : a.goal === "muscle" ? "gain" : "maintain";
      const days = a.days ?? 3;
      const activity: ActivityLevel = days <= 2 ? "light" : days >= 6 ? "very" : "moderate";
      return { goalType, rateKg: goalType === "lose" ? 0.5 : goalType === "gain" ? 0.25 : 0, activity, label: GOAL_LABELS[a.goal].title };
    } catch {
      return null;
    }
  }

  async function load() {
    const repo = getNutritionRepo();
    const deps = getNutritionDeps();
    const [existing, weights, intake, config] = await Promise.all([
      repo.getGoal(),
      repo.listWeightEntries(),
      recentDailyIntake(repo, 35, Date.now()),
      getNutritionAlgorithmConfig(null, deps),
    ]);
    weightEntries = weights;
    dailyIntake = intake;
    algorithms = config.algorithms;

    const trend = smoothWeightSeries(weights);
    currentWeightKg =
      trend.currentKg ?? ($profile.weight != null && $profile.weightUnit === "kg" ? $profile.weight : null);

    if (existing) {
      goal = existing;
      // A goal made from a goal weight alone: nobody has picked sex yet.
      sexPicked = !existing.sexUnset;
      if (goal.goalType !== "maintain") rateDisplay = String(kgToDisplay(goal.targetRateKgPerWeek, weightUnit).toFixed(2));
      if (goal.targetWeightKg) targetWeightDisplay = String(kgToDisplay(goal.targetWeightKg, weightUnit).toFixed(1));
      if (goal.heightCm) heightDisplay = String(heightUnit === "in" ? (goal.heightCm / 2.54).toFixed(1) : Math.round(goal.heightCm));
    } else {
      firstSetup = true;
      sexPicked = false;
      const plan = fromOnboarding();
      if (plan) {
        goal = { ...goal, goalType: plan.goalType, activityLevel: plan.activity };
        rateDisplay = String(kgToDisplay(plan.rateKg, weightUnit).toFixed(2));
        fromPlan = plan.label;
      }
      if ($profile.height != null && $profile.heightUnit === heightUnit) heightDisplay = String($profile.height);
    }

    await loadAlgorithm(resolveAlgorithmId(goal));
    ui.loading = false;
  }

  /**
   * Re-pull just the weight history/trend — not the goal fields, which the user may be
   * mid-edit on this screen. Login's background sync can still be pulling weight entries
   * down when this page is first opened, which left the preview stuck on "add a recent
   * weight" until the next full reload; this refreshes that as soon as sync catches up.
   */
  async function refreshWeightHistory() {
    const repo = getNutritionRepo();
    const [weights, intake] = await Promise.all([
      repo.listWeightEntries(),
      recentDailyIntake(repo, 35, Date.now()),
    ]);
    weightEntries = weights;
    dailyIntake = intake;
    const trend = smoothWeightSeries(weights);
    currentWeightKg =
      trend.currentKg ?? ($profile.weight != null && $profile.weightUnit === "kg" ? $profile.weight : null);
  }

  let lastSyncSeen = $state<number | null>(null);
  $effect(() => {
    const t = $lastSyncedAt;
    if (lastSyncSeen === null) {
      lastSyncSeen = t;
      return;
    }
    if (t !== lastSyncSeen) {
      lastSyncSeen = t;
      if (!ui.loading) void refreshWeightHistory();
    }
  });

  async function selectAlgorithm(id: string) {
    goal = setNutritionAlgorithm(goal, id);
    await loadAlgorithm(id);
  }

  function setAlgoPref(key: string, value: unknown) {
    algoPrefs = { ...algoPrefs, [key]: value };
    goal = setNutritionAlgorithmPreferences(goal, selectedAlgoId, algoPrefs);
  }

  async function save() {
    const next = touchGoal({
      ...goal,
      sexUnset: undefined,
      heightCm: heightDisplay
        ? heightUnit === "in"
          ? Number(heightDisplay) * 2.54
          : Number(heightDisplay)
        : undefined,
      targetRateKgPerWeek:
        goal.goalType === "maintain" ? 0 : Math.abs(displayToKg(Number(rateDisplay) || 0, weightUnit)),
      targetWeightKg: targetWeightDisplay ? displayToKg(Number(targetWeightDisplay), weightUnit) : undefined,
      manualCalorieTarget: goal.manualCalorieTarget || undefined,
    });
    goal = next;
    // Today's weight typed here is today's weigh-in, so the trend starts now.
    if (currentWeightKg == null && Number(weightTodayDisplay) > 0) {
      const entry = createWeightEntry(localDateIso(), displayToKg(Number(weightTodayDisplay), weightUnit));
      await getNutritionRepo().saveWeightEntry(entry);
      pushWeightEntry(entry);
    }
    await getNutritionRepo().saveGoal(next);
    pushNutritionGoal(next);
    ui.saved = true;
    setTimeout(() => back("/nutrition"), 400);
  }

  onMount(() => void load());
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/nutrition")} />
    <h1 class="page-title">Nutrition goal</h1>
  </PageHeader>

  {#if ui.loading}
    <p class="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else}
    <div class="flex flex-col gap-5 px-4 py-4">
      <section class="flex flex-col gap-2" aria-labelledby="goal-h">
        <h2 id="goal-h" class="text-[15px] font-semibold">Your goal</h2>
        <div class={segmentTrack} role="group" aria-label="Goal">
          {#each GOALS as [t, label] (t)}
            <button type="button" class={segment(goal.goalType === t)} aria-pressed={goal.goalType === t}
              onclick={() => { goal.goalType = t; if (t !== "maintain" && !(Number(rateDisplay) > 0)) rateDisplay = String(kgToDisplay(t === "lose" ? 0.5 : 0.25, weightUnit).toFixed(2)); }}>{label}</button>
          {/each}
        </div>
        {#if fromPlan || paceLine}
          <p class="text-[13px] text-muted-foreground">{fromPlan ? `From your plan: “${fromPlan}”. ` : ""}{paceLine}</p>
        {/if}
      </section>

      <section class="flex flex-col gap-2.5" aria-labelledby="you-h">
        <h2 id="you-h" class="text-[15px] font-semibold">About you</h2>
        <div class={segmentTrack} role="group" aria-label="Sex, for the calorie formula">
          {#each [["female", "Female"], ["male", "Male"]] as [s, label] (s)}
            <button type="button" class={segment(sexPicked && goal.sex === s)} aria-pressed={sexPicked && goal.sex === s}
              onclick={() => { goal.sex = s as Sex; sexPicked = true; }}>{label}</button>
          {/each}
        </div>
        {#if !sexPicked}<p class="-mt-1 text-xs text-muted-foreground">For the calorie formula. Nothing is picked until you pick.</p>{/if}
        <div class="grid grid-cols-2 gap-2">
          <label class="flex flex-col gap-1">
            <span class="text-[13px] text-muted-foreground">Birth date</span>
            <DateField bind:value={goal.birthDateIso} maxIso={localDateIso()} aria-label="Birth date" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-[13px] text-muted-foreground">Height ({heightUnit})</span>
            <input class="bg-muted rounded-md px-2 h-11 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" bind:value={heightDisplay} />
          </label>
        </div>
        {#if currentWeightKg == null}
          <label class="flex flex-col gap-1">
            <span class="text-[13px] text-muted-foreground">Weight today ({weightUnitLabel(weightUnit)})</span>
            <input class="bg-muted rounded-md px-2 h-11 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" bind:value={weightTodayDisplay} />
          </label>
          <p class="-mt-1 text-xs text-muted-foreground">Saved as today’s weigh-in, so the trend starts now.</p>
        {/if}
      </section>

      <section aria-label="Your targets" class="flex flex-col gap-1 rounded-[14px] border border-border bg-muted/40 px-4 py-3.5">
        {#if goal.manualCalorieTarget}
          <span class="text-[13px] text-muted-foreground">Your own daily target</span>
          <span class="text-[26px] font-bold tabular-nums">{fmtKcal(Number(goal.manualCalorieTarget))} kcal</span>
        {:else if preview && sexPicked}
          <span class="text-[13px] text-muted-foreground">Your daily target</span>
          <span class="text-[26px] font-bold tabular-nums">{fmtKcal(preview.kcal)} kcal</span>
          <span class="text-[13px] tabular-nums">{fmtGrams(preview.macros.proteinG)} protein · {fmtGrams(preview.macros.fatG)} fat · the rest carbs</span>
          <span class="text-xs text-muted-foreground">Adjusts from your weigh-ins after a couple of weeks.</span>
        {:else}
          <span class="text-[13px] text-muted-foreground">Your daily target</span>
          <span class="text-sm">Add {missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : (missing[0] ?? "the details")} to see it.</span>
        {/if}
      </section>

      <button type="button" aria-expanded={advanced} onclick={() => (advanced = !advanced)}
        class="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2 text-left">
        <span class="flex flex-col gap-0.5"><span class="text-[15px] font-medium">Advanced</span>
          <span class="text-xs text-muted-foreground">Activity, pace, protein and fat, formula, your own calories</span></span>
        <ChevronDown class="h-4 w-4 shrink-0 text-muted-foreground transition-transform {advanced ? 'rotate-180' : ''}" />
      </button>

      {#if advanced}
        <div class="flex flex-col divide-y divide-border rounded-xl border border-border" transition:slide={{ duration: 180 }}>
          <div class="px-3 py-3 flex flex-col gap-2">
        <div class="flex flex-col gap-1">
          <span class="text-[11px] text-muted-foreground">Activity level</span>
          <Select.Root type="single" bind:value={goal.activityLevel}>
            <Select.Trigger class="w-full">
              {ACTIVITY.find((a) => a.value === goal.activityLevel)?.label ?? "Select"}
            </Select.Trigger>
            <Select.Content>
              {#each ACTIVITY as a (a.value)}
                <Select.Item value={a.value} label={a.label} />
              {/each}
            </Select.Content>
          </Select.Root>
        </div>
        {#if goal.goalType !== "maintain"}
          <div class="grid grid-cols-2 gap-2">
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted-foreground">Rate ({weightUnitLabel(weightUnit)}/week)</span>
              <input class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" bind:value={rateDisplay} />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[11px] text-muted-foreground">Target weight ({weightUnitLabel(weightUnit)}, optional)</span>
              <input class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" bind:value={targetWeightDisplay} />
            </label>
          </div>
        {/if}
          </div>
      <!-- Macros -->
      <div class="px-3 py-3 flex flex-col gap-2">
        <span class="text-xs font-semibold">Macro split</span>
        <div class="grid grid-cols-2 gap-2">
          <label class="flex flex-col gap-1">
            <span class="text-[11px] text-muted-foreground">Protein (g/kg body weight)</span>
            <input class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" bind:value={goal.proteinGPerKg} />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-[11px] text-muted-foreground">Fat (% of calories)</span>
            <input
              class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring"
              inputmode="numeric"
              value={Math.round(goal.fatPct * 100)}
              oninput={(e) => (goal.fatPct = (Number(e.currentTarget.value) || 0) / 100)}
            />
          </label>
        </div>
      </div>

      <!-- Algorithm -->
      <div class="px-3 py-3 flex flex-col gap-2">
        <span class="text-xs font-semibold">Algorithm</span>
        <p class="text-[11px] text-muted-foreground -mt-1">
          How your calorie target is worked out. Install more from the Plugins screen.
        </p>
        <div class="flex flex-col gap-1">
          {#each algorithms as a (a.id)}
            <button
              type="button"
              class="text-left rounded-md px-2.5 py-2 border {selectedAlgoId === a.id
                ? 'border-primary bg-primary/5'
                : 'border-border'}"
              onclick={() => void selectAlgorithm(a.id)}
            >
              <span class="text-sm font-medium">{a.name}</span>
              <span class="block text-[11px] text-muted-foreground">{a.description}</span>
            </button>
          {/each}
        </div>

        {#if algoSchema.length}
          <div class="mt-1 rounded-md border border-border px-3">
            <AlgorithmPreferencesForm schema={algoSchema} values={algoPrefs} onChange={setAlgoPref} />
          </div>
        {/if}

        <label class="flex flex-col gap-1 mt-1">
          <span class="text-[11px] text-muted-foreground">Manual calorie override (optional)</span>
          <input
            class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring"
            inputmode="numeric"
            bind:value={goal.manualCalorieTarget}
          />
        </label>
      </div>

        </div>
      {/if}
    </div>

    <div class="px-3 py-3">
      <Button class="w-full h-12" onclick={() => void save()} disabled={ui.saved || !sexPicked}>
        {ui.saved ? "Saved" : "Save goal"}
      </Button>
    </div>
  {/if}
</div>
