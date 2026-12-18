<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight, formatEstimate } from "@logit/core/domain/units";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import * as Card from "$lib/components/ui/card";
  import * as Tabs from "$lib/components/ui/tabs";
  import ExerciseProgressionPanel from "$lib/features/exercise/components/ExerciseProgressionPanel.svelte";
  import ProgressStatusChip from "$lib/features/exercise/components/ProgressStatusChip.svelte";
  import ReasoningDialog from "$lib/components/Dialogs/ReasoningDialog.svelte";
  import Sparkline from "$lib/features/exercise/components/Sparkline.svelte";
  import { goto } from "$app/navigation";
  import { ChartColumn, CalendarRange, ChevronRight, Lightbulb } from "lucide-svelte";
  import GoalsPanel from "$lib/features/goals/GoalsPanel.svelte";
  import ProgressSummary from "$lib/features/progress/ProgressSummary.svelte";
  import { getAllExerciseProgressStories } from "@logit/core/usecases/progression/getAllExerciseProgressStories";
  import type { ExerciseProgressStory } from "@logit/core/usecases/progression/getExerciseProgressStory";
  import { PROGRESS_STATUS_ATTENTION_ORDER, type ProgressStatus } from "@logit/core/domain/progression";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { reveal, popIn } from "$lib/transitions";
  import { fade } from "svelte/transition";

  // Last visit's list straight away (no "Loading…" every time); worked out again behind it.
  const was = lastShown<ExerciseProgressStory[]>("logit:shown:progress");
  const ui = $state({ loading: !was, error: null as string | null });

  let stories = $state<ExerciseProgressStory[]>(was ?? []);
  let selected = $state<string | null>(lastShown("logit:shown:progress-selected") ?? null);
  $effect(() => void keepShown("logit:shown:progress-selected", selected));
  // Muscles and food vs training moved to Insights; old links (?tab=muscles, ?tab=nutrition)
  // open those questions.
  const initialTab = page.url.searchParams.get("tab");
  if (initialTab === "muscles") void goto("/insights/balance", { replaceState: true });
  else if (initialTab === "nutrition") void goto("/insights/food-vs-lifts", { replaceState: true });
  // Goals first: it's the tab that works from day one (streak + goals need no history).
  // Summary (canvas W12): a week, month or block; "See it in Progress" on your coach's month card lands there.
  let tab = $state(initialTab === "exercises" ? "exercises" : initialTab === "summary" ? "summary" : (lastShown<string>("logit:shown:progress-tab") ?? "goals"));
  $effect(() => void keepShown("logit:shown:progress-tab", tab));

  const selectedStory = $derived(
    stories.find((s) => s.exerciseName === selected) ?? null,
  );

  const STATUS_RANK: Record<ProgressStatus, number> = Object.fromEntries(
    PROGRESS_STATUS_ATTENTION_ORDER.map((s, i) => [s, i]),
  ) as Record<ProgressStatus, number>;

  const rows = $derived.by<ExerciseProgressStory[]>(() =>
    [...stories].sort(
      (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.lastTrainedMs - a.lastTrainedMs,
    ),
  );

  function formatDate(ms: number): string {
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  async function load() {
    ui.error = null;
    try {
      stories = keepShown("logit:shown:progress", await getAllExerciseProgressStories(getProgressionDeps()));
      if (stories.length > 0 && !selected) selected = rows[0]?.exerciseName ?? stories[0].exerciseName;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to load progress";
    } finally {
      ui.loading = false;
    }
  }

  onMount(() => { void load(); });
</script>

<div class="p-3 flex flex-col gap-3 pb-32">
  <PageHeader>
    <h1 class="page-title">Progress</h1>
  </PageHeader>
  <a href="/insights" class="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
    <Lightbulb class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="flex min-w-0 flex-1 flex-col"><span class="text-sm font-semibold">Insights</span><span class="text-xs text-muted-foreground">Which lifts are moving, muscle balance, food and more</span></span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </a>
  <a href="/blocks" class="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5" data-testid="progress-blocks">
    <CalendarRange class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="flex min-w-0 flex-1 flex-col"><span class="text-sm font-semibold">Blocks</span><span class="text-xs text-muted-foreground">A few weeks with an easier one at the end, and how each went</span></span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </a>
  <a href="/progress/weekly-sets" class="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
    <ChartColumn class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="flex min-w-0 flex-1 flex-col"><span class="text-sm font-semibold">Sets this week</span><span class="text-xs text-muted-foreground">Hard sets per muscle against a target, and how your split adds up</span></span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </a>
    <div in:fade={{ duration: 160 }}>
    <Tabs.Root bind:value={tab} class="gap-3">
      <Tabs.List class="w-full">
        <Tabs.Trigger value="goals" class="flex-1">Goals</Tabs.Trigger>
        <Tabs.Trigger value="exercises" class="flex-1">Exercises</Tabs.Trigger>
        <Tabs.Trigger value="summary" class="flex-1">Summary</Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="summary">
        <!-- Only while open: it reads every session, and its tiles shouldn't sit hidden in the page. -->
        {#if tab === "summary"}<ProgressSummary />{/if}
      </Tabs.Content>

      <Tabs.Content value="goals">
        <GoalsPanel />
      </Tabs.Content>

      <Tabs.Content value="exercises">
        {#if ui.loading}
          <Card.Root><Card.Content class="pt-6"><p class="text-sm text-muted-foreground">Loading…</p></Card.Content></Card.Root>
        {:else if ui.error}
          <Card.Root><Card.Content class="pt-6"><p class="text-sm text-destructive">{ui.error}</p></Card.Content></Card.Root>
        {:else if stories.length === 0}
          <Card.Root>
            <Card.Header>
              <Card.Title>Progress</Card.Title>
              <Card.Description>
                Complete at least 2 sessions with the same exercise to see your progress here.
              </Card.Description>
            </Card.Header>
          </Card.Root>
        {:else}
        <div class="flex flex-col gap-3">
        {#if selectedStory}
          {#key selected}
          <Card.Root>
            <div in:reveal>
            <Card.Header class="pb-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <Card.Title class="text-base truncate">{selectedStory.exerciseName}</Card.Title>
                  <Card.Description>
                    Last trained {formatDate(selectedStory.lastTrainedMs)}
                  </Card.Description>
                </div>
                {#if selectedStory.exerciseId}
                  <a href="/exercises/{selectedStory.exerciseId}" class="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground shrink-0 pt-0.5">
                    View details
                  </a>
                {/if}
              </div>
            </Card.Header>
            <Card.Content>
              <ExerciseProgressionPanel exercise={{ id: selectedStory.exerciseId, name: selectedStory.exerciseName }} />
            </Card.Content>
            </div>
          </Card.Root>
          {/key}
        {/if}

        <Card.Root>
          <Card.Header class="pb-2"><Card.Title>Exercises</Card.Title></Card.Header>
          <Card.Content class="pt-0">
            {#each rows as ex, i (ex.exerciseName)}
              {@const isSelected = selected === ex.exerciseName}
              <div
                in:popIn={{ duration: 200, delay: Math.min(i * 30, 240) }}
                class="flex items-center gap-3 w-full py-3 border-b last:border-0 border-border transition-opacity {isSelected ? 'opacity-100' : 'opacity-70 hover:opacity-100'}"
              >
                <button
                  type="button"
                  class="min-w-0 flex-1 text-left"
                  onclick={() => (selected = ex.exerciseName)}
                >
                  <p class="text-sm font-medium truncate">{ex.exerciseName}</p>
                  <div class="flex items-center gap-2 mt-1">
                    <ProgressStatusChip status={ex.status} />
                    <span class="text-xs text-muted-foreground truncate">{ex.statusDetail}</span>
                  </div>
                </button>
                <!-- Sibling, not nested in the button above — ReasoningDialog renders
                     its own trigger button, and buttons can't nest. -->
                <ReasoningDialog reasoning={ex.trendReasoning} triggerLabel="Why?" />
                <Sparkline values={ex.spark} status={ex.status} class="shrink-0" />
                <span class="text-sm font-semibold tabular-nums shrink-0 w-14 text-right">{ex.headline.kg != null ? (/1RM/i.test(ex.headline.label) ? formatEstimate(ex.headline.kg, $profile.weightUnit, { about: false }) : formatWeight(ex.headline.kg, $profile.weightUnit, { space: false })) : ex.headline.value}</span>
              </div>
            {/each}
          </Card.Content>
        </Card.Root>
        </div>
        {/if}
      </Tabs.Content>

    </Tabs.Root>
    </div>
</div>
