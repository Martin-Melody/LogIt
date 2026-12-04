<script lang="ts">
  import { loadBlocks } from "$lib/features/blocks/blocks";
  import { blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { curveMonotoneX } from "d3-shape";
  import { scaleUtc } from "d3-scale";
  import { AreaChart } from "layerchart";
  import * as Chart from "$lib/components/ui/chart";
  import { getExerciseAnalytics, type ExerciseAnalyticsResult } from "@logit/core/usecases/progression/getExerciseAnalytics";
  import { getExerciseProgressStory, type ExerciseProgressStory } from "@logit/core/usecases/progression/getExerciseProgressStory";
  import { dismissProgressionNudge } from "@logit/core/usecases/progression/dismissProgressionNudge";
  import { acceptRepRangeExperiment } from "@logit/core/usecases/progression/acceptRepRangeExperiment";
  import type { AnalyticsSeries } from "@logit/core/domain/analytics";
  import { getWebDeps } from "$lib/deps";
  import ExerciseStoryPanel from "./ExerciseStoryPanel.svelte";
  import { RANGE_OPTIONS, filterByRangeMonths, type RangeMonths } from "../rangeFilter";

  const { exercise, clientId }: { exercise: { id?: string; name: string }; clientId?: string } = $props();
  // Your blocks behind the chart (B51): their names, deload weeks shaded (left out of the trend).
  let myBlocks = $state<Mesocycle[]>([]);
  $effect(() => { void loadBlocks(clientId).then((b) => (myBlocks = b)).catch(() => {}); });
  const WEEK_MS = 7 * 86_400_000;
  const bands = $derived.by(() => {
    if (chartData.length < 2) return [];
    const lo = chartData[0]!.date.getTime(), hi = chartData.at(-1)!.date.getTime(), span = Math.max(1, hi - lo);
    const pct = (t: number) => Math.max(0, Math.min(100, ((t - lo) / span) * 100));
    return myBlocks.filter((b) => b.startedAtMs && b.startedAtMs < hi && (b.endedAtMs ?? b.startedAtMs + b.weeks.length * WEEK_MS) > lo).map((b) => ({
      id: b.id, name: blockTitle(b), from: pct(b.startedAtMs!), to: pct(b.endedAtMs ?? b.startedAtMs! + b.weeks.length * WEEK_MS),
      easy: b.weeks.flatMap((w, i) => (w?.progression === "pauses" && w.kind !== "find" ? [{ from: pct(b.startedAtMs! + i * WEEK_MS), to: pct(b.startedAtMs! + (i + 1) * WEEK_MS) }] : [])),
    }));
  });


  let loading = $state(true);
  let analyticsResult = $state<ExerciseAnalyticsResult | null>(null);
  let story = $state<ExerciseProgressStory | null>(null);
  let activeSeries = $state<string>("");
  let range = $state<RangeMonths>(null);

  const analytics = $derived(analyticsResult?.output ?? null);
  const metricDefs = $derived(analyticsResult?.metricDefinitions ?? []);

  const currentSeries = $derived<AnalyticsSeries | undefined>(
    analytics?.series.find((s) => s.metricId === activeSeries),
  );

  const currentDef = $derived(metricDefs.find((d) => d.id === activeSeries));
  // Weights in the reader's unit (the series are kg): the axis, the points and the tooltip (bug hunt 21.44).
  const isWeight = $derived(currentDef?.unit === "kg");
  const axisUnit = $derived(isWeight ? weightUnitLabel(weightUnit()) : currentDef?.unit);
  const chartData = $derived(
    filterByRangeMonths(
      currentSeries?.points.map((p) => ({
        date: new Date(p.date),
        value: isWeight ? Math.round(toDisplayWeight(p.value, weightUnit()) * 10) / 10 : p.value,
      })) ?? [],
      range,
    ),
  );
  const chartConfig = $derived({
    value: { label: `${currentSeries?.label ?? ""}${axisUnit ? ` (${axisUnit})` : ""}`, color: "var(--chart-1)" },
  } satisfies Chart.ChartConfig);

  async function refreshStory() {
    story = await getExerciseProgressStory(exercise, getWebDeps(clientId)).catch(() => null);
  }

  async function handleDismissNudge(nudgeId: string) {
    await dismissProgressionNudge(exercise, nudgeId, getWebDeps(clientId));
    await refreshStory();
  }

  async function handleAcceptNudge(nudgeId: string) {
    await acceptRepRangeExperiment(exercise, nudgeId, getWebDeps(clientId));
    await refreshStory();
  }

  $effect(() => {
    const key = `${clientId ?? ""}:${exercise.id ?? exercise.name}`;
    void key;
    loading = true;
    analyticsResult = null;
    story = null;
    activeSeries = "";
    const deps = getWebDeps(clientId);
    void getExerciseAnalytics(exercise, deps).then((result) => {
      analyticsResult = result;
      activeSeries = result?.output.series[0]?.metricId ?? "";
      loading = false;
    });
    void refreshStory();
  });
</script>

<div class="flex flex-col gap-4">
  {#if loading}
    <p class="text-sm text-muted-foreground py-6 text-center">Loading…</p>
  {:else if !analytics}
    <p class="text-sm text-muted-foreground py-6 text-center">No history yet — log a set to see progression.</p>
  {:else}
    {#if story}
      <ExerciseStoryPanel {story} onDismissNudge={handleDismissNudge} onAcceptNudge={handleAcceptNudge} />
    {/if}

    <!-- Metrics grid — rendered from whatever the algorithm returns -->
    <div class="grid gap-2" style="grid-template-columns: repeat({Math.min(analytics.metrics.length, 4)}, 1fr)">
      {#each analytics.metrics as metric (metric.id)}
        {@const def = metricDefs.find((d) => d.id === metric.id)}
        <div class="text-center">
          <p class="text-base font-semibold tabular-nums">{metric.formatted ?? metric.value}</p>
          <p class="text-xs text-muted-foreground mt-0.5">{def?.label ?? metric.id}</p>
        </div>
      {/each}
    </div>

    <!-- Series switcher — only shown when more than one series available -->
    {#if analytics.series.length > 1}
      <div class="flex rounded border overflow-hidden text-xs self-start">
        {#each analytics.series as s (s.metricId)}
          <button
            type="button"
            class="px-3 py-1.5 transition-colors {activeSeries === s.metricId ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'}"
            onclick={() => (activeSeries = s.metricId)}
          >
            {s.label}
          </button>
        {/each}
      </div>
    {/if}

    <!-- Chart -->
    {#if (currentSeries?.points.length ?? 0) >= 2}
      <div class="flex justify-end gap-1 text-xs">
        {#each RANGE_OPTIONS as opt (opt.label)}
          <button
            type="button"
            class="px-2 py-0.5 rounded {range === opt.value ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground'}"
            onclick={() => (range = opt.value)}
          >{opt.label}</button>
        {/each}
      </div>
    {/if}
    {#if chartData.length >= 2}
      <div class="relative">
      {#if bands.length}
        <div class="pointer-events-none absolute inset-0" style="padding: 8px 16px 24px 56px" aria-hidden="true"><div class="relative h-full w-full">
          {#each bands as b (b.id)}
            <span class="absolute top-0 truncate text-[10px] font-semibold text-muted-foreground" style="left: {b.from}%; max-width: {b.to - b.from}%">{b.name}</span>
            {#each b.easy as e, i (i)}<span class="absolute inset-y-0 bg-warning/12" style="left: {e.from}%; width: {Math.max(0.5, e.to - e.from)}%"></span>{/each}
            <span class="absolute inset-y-0 border-l border-dashed border-border" style="left: {b.from}%"></span>
          {/each}
        </div></div>
      {/if}
      <Chart.Container config={chartConfig} class="h-56 w-full">
        <AreaChart
          data={chartData}
          x="date"
          xScale={scaleUtc()}
          yNice={4}
          padding={{ top: 8, right: 16, bottom: 24, left: 56 }}
          series={[{ key: "value", label: currentSeries?.label ?? "", color: chartConfig.value.color }]}
          props={{
            area: {
              // Monotone: never overshoots the points it joins (curveNatural looped past them).
              curve: curveMonotoneX,
              fillOpacity: 0.3,
              line: { class: "stroke-1" },
              motion: "tween",
            },
            xAxis: {
              format: (v: Date) =>
                v.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
              ticks: 5,
            },
            // No rotated axis title (it overlapped the numbers); the unit rides on the ticks
            // and the switcher above names the metric.
            yAxis: {
              format: (v: number) => {
                const n = Number.isInteger(v) ? String(v) : v.toFixed(1);
                return axisUnit ? `${n} ${axisUnit}` : n;
              },
              ticks: 4,
            },
          }}
        >
          {#snippet tooltip()}
            <Chart.Tooltip
              labelFormatter={(v: Date) =>
                v.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
              indicator="line"
            />
          {/snippet}
        </AreaChart>
      </Chart.Container>
      </div>
    {:else}
      <p class="text-xs text-muted-foreground text-center py-4">Not enough data to chart yet.</p>
    {/if}

    <!-- Insights -->
    {#if analytics.insights && analytics.insights.length > 0}
      <div class="flex flex-wrap gap-1.5">
        {#each analytics.insights as insight (insight)}
          <span class="text-xs px-2 py-1 rounded-full bg-muted text-muted-foreground">{insight}</span>
        {/each}
      </div>
    {/if}
  {/if}
</div>
