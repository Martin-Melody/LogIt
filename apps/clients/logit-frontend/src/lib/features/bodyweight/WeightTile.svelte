<!-- Body weight at a glance (round 30, call D1): on Progress' Summary and on your Profile, opening the weight page.
     No weigh-ins yet: "Add your weight", to the same page. -->
<script lang="ts">
  import { ChevronRight } from "lucide-svelte";
  import { formatBodyweight, formatWeightChange, type WeightUnit } from "@logit/core/domain/units";
  import { localDateIso, type NutritionGoal, type WeightEntry } from "@logit/core/domain/nutrition";
  import { smoothWeightSeries } from "@logit/core/nutrition/trend";
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { profile } from "$lib/stores/profile.store";
  import Sparkline from "$lib/features/exercise/components/Sparkline.svelte";

  const { class: klass = "" }: { class?: string } = $props();

  type Shown = { entries: WeightEntry[]; goal: NutritionGoal | null };
  const KEY = "logit:shown:weight-tile";
  let data = $state<Shown | null>(lastShown<Shown>(KEY) ?? null);
  $effect(() => {
    const repo = getNutritionRepo();
    void Promise.all([repo.listWeightEntries().catch(() => []), repo.getGoal().catch(() => null)])
      .then(([entries, goal]) => (data = keepShown<Shown>(KEY, { entries: entries.filter((e) => !e.deletedAtMs), goal })));
  });

  const unit = $derived(($profile.weightUnit ?? "kg") as WeightUnit);
  const trend = $derived(smoothWeightSeries(data?.entries ?? []));
  const monthStart = localDateIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  // From the trend where the month started, else from the month's first weigh-in.
  const before = $derived(smoothWeightSeries((data?.entries ?? []).filter((e) => e.dateIso < monthStart)).currentKg ?? trend.points.find((p) => p.dateIso >= monthStart)?.smoothedKg ?? null);
  // Measured from 5 kg under the lowest: the sparkline's 10%-of-value floor then spans about a kilo, not 9 kg.
  const spark = $derived.by(() => {
    const kg = trend.points.slice(-30).map((p) => p.smoothedKg);
    const floor = Math.min(...kg) - 5;
    return kg.map((v) => v - floor);
  });
  const goalKg = $derived(data?.goal?.targetWeightKg ?? null);
  const line = $derived(
    [
      trend.currentKg != null && before != null ? `${formatWeightChange(trend.currentKg - before, unit)} this month` : "",
      goalKg != null ? `goal ${formatBodyweight(goalKg, unit)}` : "",
    ].filter(Boolean).join(" · "),
  );
</script>

<a href="/nutrition/weight" class="flex flex-col gap-1 rounded-xl border border-border bg-card px-3.5 py-3 {klass}"
  aria-label={trend.currentKg != null ? `Body weight ${formatBodyweight(trend.currentKg, unit)}. Open your weight` : "Add your weight"}>
  <span class="flex items-center justify-between gap-2">
    <span class="text-xs font-medium text-muted-foreground">Body weight</span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </span>
  {#if trend.currentKg != null}
    <span class="flex items-end justify-between gap-3">
      <span class="text-2xl font-bold tracking-tight tabular-nums">{formatBodyweight(trend.currentKg, unit)}</span>
      {#if spark.length >= 2}<Sparkline values={spark} status="new" width={96} height={26} class="shrink-0" /><!-- "new": a neutral line; down isn't bad for a weight -->{/if}
    </span>
    {#if line}<span class="text-xs text-muted-foreground tabular-nums">{line}</span>{/if}
  {:else}
    <span class="text-[15px] font-semibold">Add your weight</span>
    <span class="text-xs text-muted-foreground">Weigh in on a few mornings and your trend shows here.</span>
  {/if}
</a>
