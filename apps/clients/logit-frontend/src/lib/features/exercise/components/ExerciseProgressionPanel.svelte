<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { cn } from "$lib/utils.js";
  import { curveMonotoneX } from "d3-shape";
  import { scaleUtc } from "d3-scale";
  import { AreaChart } from "layerchart";
  import * as Chart from "$lib/components/ui/chart";
  import { getExerciseAnalytics, type ExerciseAnalyticsResult } from "@logit/core/usecases/progression/getExerciseAnalytics";
  import { getExerciseProgressStory, type ExerciseProgressStory } from "@logit/core/usecases/progression/getExerciseProgressStory";
  import { dismissProgressionNudge } from "@logit/core/usecases/progression/dismissProgressionNudge";
  import { acceptRepRangeExperiment } from "@logit/core/usecases/progression/acceptRepRangeExperiment";
  import type { AnalyticsSeries } from "@logit/core/domain/analytics";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight, formatEstimate, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import ProgressStatusChip from "./ProgressStatusChip.svelte";
  import ReasoningDialog from "$lib/components/Dialogs/ReasoningDialog.svelte";
  import TrainingBlockTagDialog from "./TrainingBlockTagDialog.svelte";

  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { blockTitle } from "@logit/core/domain/mesocycle";
  const WEEK_MS = 7 * 86_400_000;
  const { exercise, showMetrics = true }: {
    exercise: { id?: string; name: string };
    /** Off where the host shows its own best set / estimated max (the exercise's Progress tab). */
    showMetrics?: boolean;
  } = $props();


  let loading = $state(true);
  let analyticsResult = $state<ExerciseAnalyticsResult | null>(null);
  let story = $state<ExerciseProgressStory | null>(null);
  let activeSeries = $state<string>("");

  const analytics = $derived(analyticsResult?.output ?? null);
  const metricDefs = $derived(analyticsResult?.metricDefinitions ?? []);

  const currentSeries = $derived<AnalyticsSeries | undefined>(
    analytics?.series.find((s) => s.metricId === activeSeries),
  );

  const currentDef = $derived(metricDefs.find((d) => d.id === activeSeries));
  // Weights in the lifter's unit (the series are kg): the axis, the points and the tooltip (bug hunt 21.44).
  const isWeight = $derived(currentDef?.unit === "kg");
  const axisUnit = $derived(isWeight ? weightUnitLabel($profile.weightUnit) : currentDef?.unit);
  const chartData = $derived(
    (currentSeries?.points ?? [])
      .map((p) => ({ date: new Date(p.date), value: isWeight ? Math.round(toDisplayWeight(p.value, $profile.weightUnit) * 10) / 10 : p.value }))
      .sort((a, b) => a.date.getTime() - b.date.getTime()),
  );
  // B18: your blocks behind the chart (their names), deload weeks shaded; deload points are left out of the trend.
  void loadBlocks();
  const bands = $derived.by(() => {
    if (chartData.length < 2) return [];
    const lo = chartData[0]!.date.getTime(), hi = chartData.at(-1)!.date.getTime();
    const span = Math.max(1, hi - lo);
    const pct = (t: number) => Math.max(0, Math.min(100, ((t - lo) / span) * 100));
    return $blocks.filter((b) => b.startedAtMs && b.startedAtMs < hi).flatMap((b) => {
      const start = b.startedAtMs!, end = b.endedAtMs ?? start + b.weeks.length * WEEK_MS;
      if (end < lo) return [];
      const easy = b.weeks.flatMap((w, i) => (w?.progression === "pauses" && w.kind !== "find" ? [{ from: pct(start + i * WEEK_MS), to: pct(start + (i + 1) * WEEK_MS) }] : []));
      return [{ id: b.id, name: blockTitle(b), from: pct(start), to: pct(end), easy }];
    });
  });

  // The tooltip names the metric shown ("Max weight (kg)"), not "Value".
  const chartConfig = $derived({
    value: { label: `${currentSeries?.label ?? ""}${axisUnit ? ` (${axisUnit})` : ""}`, color: "var(--chart-1)" },
  } satisfies Chart.ChartConfig);

  // Last visit's chart and story for this lift straight away; worked out again behind them.
  type Shown = { analytics: ExerciseAnalyticsResult | null; story: ExerciseProgressStory | null };
  const shownKey = () => `logit:shown:exercise-progress:${exercise.id ?? exercise.name}`;
  const remember = () => keepShown<Shown>(shownKey(), { analytics: analyticsResult, story });

  async function refreshStory() {
    story = await getExerciseProgressStory(exercise, getProgressionDeps()).catch(() => null);
    remember();
  }

  async function handleDismissNudge(nudgeId: string) {
    await dismissProgressionNudge(exercise, nudgeId, getProgressionDeps());
    await refreshStory();
  }

  async function handleAcceptNudge(nudgeId: string) {
    await acceptRepRangeExperiment(exercise, nudgeId, getProgressionDeps());
    await refreshStory();
  }

  $effect(() => {
    const key = exercise.id ?? exercise.name;
    void key;
    const was = lastShown<Shown>(shownKey());
    loading = !was;
    analyticsResult = was?.analytics ?? null;
    story = was?.story ?? null;
    activeSeries = was?.analytics?.output.series[0]?.metricId ?? "";
    const deps = getProgressionDeps();
    void getExerciseAnalytics(exercise, deps).then((result) => {
      analyticsResult = result;
      // Keep the metric picked meanwhile when it's still there.
      if (!result?.output.series.some((s) => s.metricId === activeSeries)) activeSeries = result?.output.series[0]?.metricId ?? "";
      loading = false;
      remember();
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
    <!-- Progress story — status + the actual next-session decision -->
    {#if story}
      <div class="flex flex-col gap-2 rounded-lg border border-border px-3 py-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <ProgressStatusChip status={story.status} />
            <ReasoningDialog reasoning={story.trendReasoning} />
          </div>
          <span class="text-xs text-muted-foreground">{story.statusDetail}</span>
        </div>
        {#if story.nextTarget}
          <div class="flex items-center gap-2 flex-wrap">
            <p class="text-sm">
              <span class="text-muted-foreground">Next session:</span>
              <span class="font-medium">{story.nextTarget}</span>
            </p>
            {#if story.suggestionReasoning}
              <ReasoningDialog reasoning={story.suggestionReasoning} />
            {/if}
          </div>
        {/if}
        {#if story.nextNote}
          <p class="text-xs text-warning">{story.nextNote}</p>
        {/if}
        {#if story.nudge}
          <div class="flex items-start gap-2 rounded-md border border-info/30 bg-info/10 px-2 py-1.5">
            <p class="flex-1 text-xs text-info">{story.nudge.message}</p>
            <div class="flex shrink-0 items-center gap-2">
              {#if story.nudge.actionLabel}
                <button
                  type="button"
                  class="text-xs font-medium text-info underline underline-offset-2"
                  onclick={() => handleAcceptNudge(story!.nudge!.id)}
                >
                  {story.nudge.actionLabel}
                </button>
              {/if}
              <button
                type="button"
                class="text-xs text-info underline underline-offset-2"
                onclick={() => handleDismissNudge(story!.nudge!.id)}
              >
                {story.nudge.actionLabel ? "Not now" : "Got it"}
              </button>
            </div>
          </div>
        {/if}
        {#if story.lastPr}
          <p class="text-xs text-muted-foreground">
            {story.lastPr.label} {story.lastPr.kg != null ? (story.lastPr.estimate ? formatEstimate(story.lastPr.kg, $profile.weightUnit, { about: false }) : formatWeight(story.lastPr.kg, $profile.weightUnit)) : story.lastPr.value} ·
            {story.lastPr.beforeLogIt ? "before LogIt" : new Date(story.lastPr.whenMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
          </p>
        {/if}
        {#if story.plateauNextSteps}
          <!-- §10.3.2 — the rep-range ladder ran out of rungs with no real
               difference. Presents the remaining hypotheses as options, not
               a decision made for the user (Martin's call). -->
          <div class="rounded-md border border-border px-2 py-1.5">
            <p class="text-xs text-muted-foreground mb-1">
              Rep-range experiments didn't find a difference here. Worth checking next:
            </p>
            <div class="flex flex-wrap gap-3">
              {#if story.plateauNextSteps.muscleGroup}
                <a href="/insights/balance" class="text-xs font-medium text-info underline underline-offset-2">
                  {story.plateauNextSteps.muscleGroup} volume/frequency
                </a>
              {/if}
              <a href="/insights/food-vs-lifts" class="text-xs font-medium text-info underline underline-offset-2">
                Nutrition timing
              </a>
            </div>
          </div>
        {/if}
        <div class="flex justify-end">
          <TrainingBlockTagDialog {exercise} triggerVariant="ghost" onSaved={refreshStory} />
        </div>
      </div>
    {/if}

    <!-- Metrics grid — rendered from whatever the algorithm returns -->
    {#if showMetrics}<div class="grid gap-2" style="grid-template-columns: repeat({Math.min(analytics.metrics.length, 4)}, 1fr)">
      {#each analytics.metrics as metric (metric.id)}
        {@const def = metricDefs.find((d) => d.id === metric.id)}
        <div class="text-center">
          <p class="text-base font-semibold tabular-nums">{metric.formatted ?? metric.value}</p>
          <p class="text-xs text-muted-foreground mt-0.5">{def?.label ?? metric.id}</p>
        </div>
      {/each}
    </div>{/if}

    <!-- Series switcher — only shown when more than one series available -->
    {#if analytics.series.length > 1}
      <div class={cn(segmentTrack, "w-full")}>
        {#each analytics.series as s (s.metricId)}
          <button
            type="button"
            class={segment(activeSeries === s.metricId)} aria-pressed={activeSeries === s.metricId}
            onclick={() => (activeSeries = s.metricId)}
          >
            {s.label}
          </button>
        {/each}
      </div>
    {/if}

    <!-- Chart -->
    {#if chartData.length >= 2}
      <div class="relative">
      {#if bands.length}
        <div class="pointer-events-none absolute inset-0" style="padding: 8px 16px 24px 52px" aria-hidden="true">
          <div class="relative h-full w-full">
            {#each bands as b (b.id)}
              <span class="absolute top-0 truncate text-[10px] font-semibold text-muted-foreground" style="left: {b.from}%; max-width: {b.to - b.from}%">{b.name}</span>
              {#each b.easy as e, i (i)}<span class="absolute inset-y-0 bg-warning/12" style="left: {e.from}%; width: {Math.max(0.5, e.to - e.from)}%"></span>{/each}
              <span class="absolute inset-y-0 border-l border-dashed border-border" style="left: {b.from}%"></span>
            {/each}
          </div>
        </div>
      {/if}
      <Chart.Container config={chartConfig} class="max-h-48 w-full">
        <AreaChart
          data={chartData}
          x="date"
          xScale={scaleUtc()}
          yNice={4}
          padding={{ top: 8, right: 16, bottom: 24, left: 52 }}
          series={[{ key: "value", label: currentSeries?.label ?? "", color: chartConfig.value.color }]}
          props={{
            area: {
              // Monotone: smooth, but never above / below the points it joins or
              // backwards in time. curveNatural overshot on unevenly spaced sessions,
              // looping past the first / last point and out of the plot.
              curve: curveMonotoneX,
              fillOpacity: 0.3,
              line: { class: "stroke-1" },
              motion: "tween",
            },
            // Room for the "120 kg" labels on the left and the last date on the right (both
            // were cut off), and few enough dates on a phone that they don't run together.
            xAxis: {
              format: (v: Date) =>
                v.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
              // A few workouts over a few days: their own dates, or 4 evenly spaced ticks named "8 Dec" twice.
              ticks: chartData.length <= 4 ? chartData.map((d) => d.date) : 4,
            },
            // No rotated axis title: on a phone it overlapped the tick numbers, and the
            // toggle above already names the metric. The unit rides on the ticks.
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
      <!-- Only when one is shaded: with none, the chart's own fill read as "all left out" (round 30, Marcus). -->
      {#if bands.some((b) => b.easy.length)}<p class="text-[11px] text-muted-foreground">Shaded: deload weeks, left out of the trend.</p>{/if}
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
