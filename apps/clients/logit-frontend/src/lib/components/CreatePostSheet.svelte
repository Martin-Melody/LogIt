<script lang="ts">
  import { fromDisplayWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { get } from "svelte/store";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight } from "@logit/core/domain/units";
  import { fade } from "svelte/transition";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";
  import {
    X, Dumbbell, Trophy, MessageSquare, CalendarDays,
    Activity, Cpu, LayoutDashboard, Paperclip, Flame, Globe
  } from "lucide-svelte";
  import { openOverlay, closeOverlay } from "$lib/stores/overlay.store";
  import { socialApi, type ApiPost, type PostType } from "@logit/core/api/socialApi";
  import { ApiError } from "@logit/core/api/client";
  import { authStore } from "$lib/api/authStore.svelte";
  import { recentSessions } from "$lib/stores/recentSessions.store";
  import { splits } from "$lib/stores/splits.store";
  import { exercisesStore } from "$lib/stores/exercises.store";
  import { getPersonalRecords, type PersonalRecord } from "$lib/usecases/getPersonalRecords";
  import { getProgressionConfig } from "@logit/core/usecases/progression/getProgressionConfig";
  import { getAnalyticsConfig } from "@logit/core/usecases/progression/getAnalyticsConfig";
  import { getNutritionAlgorithmConfig } from "@logit/core/usecases/nutrition/getNutritionAlgorithmConfig";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { getNutritionDeps } from "$lib/features/nutrition/deps";
  import { getNutritionRepo, getSplitRepo, getExerciseRepo, getHabitRepo } from "$lib/data/repoProvider";
  import type { Exercise } from "@logit/core/domain/exercise";
  import type { Habit } from "@logit/core/domain/habit";
  import { localProfileWidgetRegistry } from "$lib/features/profileWidgets/localProfileWidgetRegistry";
  import { localWidgetRegistry } from "$lib/features/widgets/localWidgetRegistry";
  import { workoutWeek, type WorkoutSession } from "@logit/core/domain/workout";
  import { isEasierWeek } from "@logit/core/domain/weekTypes";
  import { blockTitle, currentBlock } from "@logit/core/domain/mesocycle";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { loadBlocks } from "$lib/features/blocks/blocksStore";
  import { loadReview } from "$lib/features/blocks/review";
  import { getExercises } from "@logit/core/domain/workout";
  import { formatDuration, durationMs as calcDuration } from "@logit/core/domain/time";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import type { ProgressionAlgorithmMeta } from "@logit/core/domain/progression";
  import type { AnalyticsPluginMeta } from "@logit/core/domain/analytics";
  import { isRecipeAlgorithmId, RECIPE_ID_PREFIX, toSharedRecipe } from "@logit/core/domain/progressionRecipe";
  import { getProgressionRecipe } from "@logit/core/usecases/progression/progressionRecipes";

  const { open, onclose, onposted, prefillSession, prefillAlgorithmId, prefillBlockId } = $props<{
    /** B16: share a finished block (from its page's "Share how it went"). */
    prefillBlockId?: string | null;
    open: boolean;
    onclose: () => void;
    onposted?: (post: ApiPost) => void;
    prefillSession?: WorkoutSession | null;
    /** Start with this progression algorithm attached (sharing from the builder). */
    prefillAlgorithmId?: string | null;
  }>();

  type AttachmentType = "none" | "workout" | "pr" | "split" | "exercise" | "algorithm" | "widget" | "habit" | "block";

  // ── Form state ───────────────────────────────────────────────────────────────

  let attachmentType = $state<AttachmentType>("none");
  let showAttach = $state(false);
  // The words survive a trip to Privacy settings from the note below (round 30, Liam lost his post there).
  const DRAFT = "logit:post-draft";
  let body = $state(typeof sessionStorage !== "undefined" ? (sessionStorage.getItem(DRAFT) ?? "") : "");
  function keepDraft() { if (body.trim()) sessionStorage.setItem(DRAFT, body); }
  let error = $state<string | null>(null);
  let submitting = $state(false);

  // Workout
  let selectedSession = $state<WorkoutSession | null>(null);
  let sessionsLoading = $state(false);

  // PR
  let prs = $state<PersonalRecord[]>([]);
  let prsLoading = $state(false);
  let prExercise = $state("");
  let prWeight = $state("");
  let prReps = $state("");

  // Split
  let selectedSplit = $state<WorkoutSplit | null>(null);
  let splitsLoading = $state(false);

  // Custom exercise
  let selectedExerciseId = $state<string | null>(null);
  let exercisesLoading = $state(false);

  // Algorithm
  type AlgoEntry = { id: string; name: string; description: string; family: "progression" | "analytics" | "nutrition"; author?: string };
  let algorithms = $state<AlgoEntry[]>([]);
  let algorithmsLoading = $state(false);
  let selectedAlgo = $state<AlgoEntry | null>(null);

  // Widget — all registries combined, deduplicated by id
  const widgets = [
    ...localProfileWidgetRegistry.list(),
    ...localWidgetRegistry.list(),
  ].filter((w, i, arr) => arr.findIndex((x) => x.id === w.id) === i);
  let selectedWidgetId = $state<string | null>(null);

  // Habit
  let habits = $state<Habit[]>([]);
  let habitsLoading = $state(false);
  let selectedHabitId = $state<string | null>(null);
  const selectedHabit = $derived(habits.find((h) => h.id === selectedHabitId) ?? null);

  // ── Reset and load on open ───────────────────────────────────────────────────

  $effect(() => {
    if (open) {
      openOverlay();
      return () => closeOverlay();
    }
  });

  $effect(() => {
    if (!open) return;

    // Reset form
    body = "";
    showAttach = false;
    error = null;
    submitting = false;
    prs = [];
    prExercise = "";
    prWeight = "";
    prReps = "";
    selectedSplit = null;
    selectedExerciseId = null;
    selectedAlgo = null;
    selectedWidgetId = null;
    selectedHabitId = null;
    if (prefillBlockId) {
      selectedSession = null;
      attachmentType = "block";
    } else if (prefillSession) {
      selectedSession = prefillSession;
      attachmentType = "workout";
    } else {
      selectedSession = null;
      attachmentType = "none";
    }

    // Load all data upfront — no loading flags read here to avoid re-entry loops
    if (!prefillSession) {
      sessionsLoading = true;
      recentSessions.refresh(10).then(() => { sessionsLoading = false; }).catch(() => { sessionsLoading = false; });
    }

    splitsLoading = true;
    splits.refresh().then(() => { splitsLoading = false; }).catch(() => { splitsLoading = false; });

    habitsLoading = true;
    getHabitRepo().listHabits().then((hs) => { habits = hs; habitsLoading = false; }).catch(() => { habitsLoading = false; });

    exercisesLoading = true;
    exercisesStore.refresh().then(() => { exercisesLoading = false; }).catch(() => { exercisesLoading = false; });

    prsLoading = true;
    getPersonalRecords(30).then((data) => { prs = data; prsLoading = false; }).catch(() => { prsLoading = false; });

    algorithmsLoading = true;
    const progressionDeps = getProgressionDeps();
    Promise.all([
      getProgressionConfig(progressionDeps),
      getAnalyticsConfig(progressionDeps),
      getNutritionRepo().getGoal().then((goal) => getNutritionAlgorithmConfig(goal, getNutritionDeps())),
    ]).then(([prog, analytics, nutrition]) => {
      algorithms = [
        ...prog.algorithms.map((a): AlgoEntry => ({ ...a, family: "progression" })),
        ...analytics.plugins.map((a): AlgoEntry => ({ ...a, family: "analytics" })),
        ...nutrition.algorithms.map((a): AlgoEntry => ({ ...a, family: "nutrition" })),
      ];
      algorithmsLoading = false;
      if (prefillAlgorithmId) {
        selectedAlgo = algorithms.find((a) => a.family === "progression" && a.id === prefillAlgorithmId) ?? null;
        if (selectedAlgo) {
          attachmentType = "algorithm";
          showAttach = true;
        }
      }
    }).catch(() => { algorithmsLoading = false; });
  });

  // ── Helpers ──────────────────────────────────────────────────────────────────

  function sessionSummary(s: WorkoutSession): string {
    const end = s.endedAtMs ?? s.startedAtMs;
    const date = new Date(end).toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" });
    const dur = s.endedAtMs ? ` · ${formatDuration(calcDuration(s.startedAtMs, s.endedAtMs))}` : "";
    const n = getExercises(s).length;
    return `${date}${dur} · ${n} exercise${n !== 1 ? "s" : ""}`;
  }

  const customExercises = $derived(($exercisesStore.items ?? []).filter((e) => !e.isCore));
  const selectedExercise = $derived(customExercises.find((e) => e.id === selectedExerciseId) ?? null);

  function selectPr(pr: PersonalRecord) {
    prExercise = pr.exerciseName;
    // In the poster's unit; stored in kg below.
    prWeight = String(Math.round(toDisplayWeight(pr.weight, get(profile).weightUnit) * 10) / 10);
    prReps = String(pr.reps);
  }

  // ── Payload builders ─────────────────────────────────────────────────────────

  async function buildPayload(): Promise<string | undefined> {
    switch (attachmentType) {
      case "workout": {
        if (!selectedSession) return undefined;
        const exs = getExercises(selectedSession);
        const dur = selectedSession.endedAtMs
          ? calcDuration(selectedSession.startedAtMs, selectedSession.endedAtMs)
          : 0;
        // B16: the block week it was in, and each lift's top set.
        const w = workoutWeek(selectedSession);
        const blk = w?.blockId ? (await loadBlocks()).find((b) => b.id === w.blockId) : null;
        const unit = get(profile).weightUnit;
        return JSON.stringify({
          duration: dur,
          exercises: exs.map((ex) => {
            const done = ex.sets.filter((x) => x.completed && x.setType !== "warmup");
            const top = done[0];
            return { name: ex.exerciseName, sets: ex.sets.length, ...(top ? { top: `${done.length} × ${top.reps}${top.weight > 0 ? ` · ${formatWeight(top.weight, unit)}` : ""}` } : {}) };
          }),
          ...(w && w.kind !== undefined ? { week: { number: w.number, ...(w.of ? { of: w.of } : {}), name: w.name, ...(isEasierWeek(w) ? { easy: true } : {}), ...(blk ? { block: blockTitle(blk, selectedSession.source?.parentName) } : {}) } } : {}),
        });
      }
      case "pr": {
        if (!prExercise.trim()) return undefined;
        return JSON.stringify({
          exerciseName: prExercise.trim(),
          weight: Number(prWeight) ? fromDisplayWeight(Number(prWeight), get(profile).weightUnit) : undefined,
          unit: "kg",
          reps: Number(prReps) || undefined,
        });
      }
      case "split": {
        if (!selectedSplit) return undefined;
        // selectedSplit comes from the splits picker, which lists via getListSplits() — a
        // lightweight index with every day's blocks hardcoded to [] (see splitRepo.sqlite.ts /
        // the comment on pushAllSplits() in syncService.ts). Re-fetch the real, fully-populated
        // split before building a "full fidelity" payload, or every field below is empty.
        const full = await getSplitRepo().getSplit(selectedSplit.id);
        if (!full) return undefined;

        // A block may reference an exercise the *copier* doesn't have — embed full definitions
        // of every non-core exercise this split uses so copyToMine.ts can recreate them
        // locally. Core/bundled exercises are seeded with the same id everywhere, so those
        // need no embedding — matched by id (or name, as a fallback) on the copying side.
        const exerciseRepo = getExerciseRepo();
        const customExercises = new Map<string, Exercise>();
        for (const day of full.days) {
          for (const block of day.blocks) {
            if (block.type !== "strength") continue;
            const ex = block.exerciseId
              ? await exerciseRepo.getById(block.exerciseId)
              : await exerciseRepo.getByName(block.exerciseName);
            if (ex && !ex.isCore) customExercises.set(ex.name, ex);
          }
        }

        return JSON.stringify({
          name: full.name,
          days: full.days.map((d) => ({
            name: d.name,
            orderIndex: d.orderIndex,
            blocks: d.blocks.map((b) =>
              b.type === "strength"
                ? { type: "strength", orderIndex: b.orderIndex, exerciseName: b.exerciseName, exerciseId: b.exerciseId, targets: b.targets, groupId: b.groupId }
                : b.type === "mobility"
                  ? { type: "mobility", orderIndex: b.orderIndex, drillName: b.drillName, drillId: b.drillId, metric: b.metric, perSide: b.perSide, targets: b.targets, groupId: b.groupId }
                  : { type: "cardio", orderIndex: b.orderIndex, activityName: b.activityName, groupId: b.groupId },
            ),
            groups: d.groups?.length ? d.groups : undefined,
            rest: d.rest || undefined,
            sameDayAsPrevious: d.sameDayAsPrevious || undefined,
            weekday: d.weekday,
          })),
          schedule: full.schedule,
          customExercises: [...customExercises.values()],
          // B17: the block it's run as, so a copy can bring its weeks too.
          ...(await (async () => {
            // The block it's on now (a season's later blocks start after it), else its latest.
            const mine = (await loadBlocks()).filter((x) => x.plan.kind === "split" && x.plan.splitId === full.id && x.startedAtMs && !x.deletedAtMs);
            const b = currentBlock(mine, Date.now()) ?? mine.sort((x, y) => (y.startedAtMs ?? 0) - (x.startedAtMs ?? 0))[0];
            return b ? { block: { ...(b.name ? { name: b.name } : {}), planner: b.planner.id, weeks: b.weeks, endsWith: b.endsWith } } : {};
          })()),
        });
      }
      case "exercise": {
        if (!selectedExercise) return undefined;
        return JSON.stringify({
          name: selectedExercise.name,
          notes: selectedExercise.notes ?? undefined,
          primaryMuscles: selectedExercise.primaryMuscles,
          secondaryMuscles: selectedExercise.secondaryMuscles,
          exerciseType: selectedExercise.exerciseType,
          machines: selectedExercise.machines,
          defaultMachineId: selectedExercise.defaultMachineId,
        });
      }
      case "algorithm": {
        if (!selectedAlgo) return undefined;
        // One you built from blocks only exists on your devices, so the blocks go with it and
        // the reader gets a copy of their own. Nothing about your lifts is included.
        const built = selectedAlgo.family === "progression" && isRecipeAlgorithmId(selectedAlgo.id)
          ? await getProgressionRecipe(selectedAlgo.id.slice(RECIPE_ID_PREFIX.length), getProgressionDeps())
          : null;
        return JSON.stringify({
          id: selectedAlgo.id,
          name: selectedAlgo.name,
          family: selectedAlgo.family,
          description: selectedAlgo.description,
          author: built ? undefined : selectedAlgo.author,
          ...(built ? { recipe: toSharedRecipe(built) } : {}),
        });
      }
      case "widget": {
        const w = widgets.find((x) => x.id === selectedWidgetId);
        if (!w) return undefined;
        return JSON.stringify({ id: w.id, name: w.label, description: w.description });
      }
      case "habit": {
        if (!selectedHabit) return undefined;
        return JSON.stringify({
          name: selectedHabit.name,
          cadence: selectedHabit.cadence,
          target: selectedHabit.target,
          icon: selectedHabit.icon,
          tone: selectedHabit.tone,
        });
      }
      case "block": {
        // B16: a finished block, how it went.
        if (!prefillBlockId) return undefined;
        const r = await loadReview(prefillBlockId);
        if (!r) return undefined;
        const so = blockSoFar(r.block, r.sessions, 4);
        return JSON.stringify({ title: blockTitle(r.block, r.split?.name), ...(r.split ? { splitName: r.split.name } : {}), weeks: r.block.weeks.length, workouts: so.sessions,
          ...(r.split ? { planned: r.split.days.filter((d) => !d.rest).length * r.block.weeks.length } : {}), lifts: so.lifts.map((l) => ({ name: l.name, changeKg: l.changeKg })) });
      }
      default:
        return undefined;
    }
  }

  function resolvePostType(): PostType {
    const map: Record<AttachmentType, PostType> = {
      none: "Text",
      workout: "WorkoutSession",
      pr: "PersonalRecord",
      split: "Split",
      exercise: "Exercise",
      algorithm: "Algorithm",
      widget: "Widget",
      habit: "Habit",
      block: "Block",
    };
    return map[attachmentType];
  }

  const canSubmit = $derived(
    !submitting &&
    (body.trim().length > 0 || attachmentType !== "none") &&
    (attachmentType !== "workout" || selectedSession !== null) &&
    (attachmentType !== "pr" || prExercise.trim().length > 0) &&
    (attachmentType !== "split" || selectedSplit !== null) &&
    (attachmentType !== "exercise" || selectedExercise !== null) &&
    (attachmentType !== "algorithm" || selectedAlgo !== null) &&
    (attachmentType !== "widget" || selectedWidgetId !== null) &&
    (attachmentType !== "habit" || selectedHabit !== null),
  );

  // Public means public everywhere (canvas W5): your first few posts on a public account say so.
  const WEB_NOTE = "logit:public-post-notes";
  let publicNote = $state(false);
  // Off the web: "here and on the web" was still said after turning it off (round 30, Liam).
  let onWeb = $state(true);
  $effect(() => {
    // Only when it's opened by someone signed in: the sheet is mounted inside every workout.
    if (!open || !authStore.isAuthenticated || Number(localStorage.getItem(WEB_NOTE) ?? 0) >= 3) return;
    socialApi.getSettings().then((s) => { publicNote = !s.isPrivate; onWeb = s.showOnWeb !== false; }).catch(() => {});
  });

  async function submit() {
    if (!canSubmit) return;
    submitting = true;
    error = null;
    try {
      const post = await socialApi.createPost(
        resolvePostType(),
        body.trim() || undefined,
        await buildPayload(),
      );
      if (publicNote) localStorage.setItem(WEB_NOTE, String(Number(localStorage.getItem(WEB_NOTE) ?? 0) + 1));
      sessionStorage.removeItem(DRAFT);
      onposted?.(post);
      onclose();
    } catch (e) {
      error = e instanceof ApiError ? e.message : "Failed to post. Try again.";
    } finally {
      submitting = false;
    }
  }

  // ── Attachment type definitions ───────────────────────────────────────────────

  const ATTACHMENT_TYPES: { type: AttachmentType; label: string; icon: typeof MessageSquare }[] = [
    { type: "none",      label: "Text",      icon: MessageSquare },
    { type: "workout",   label: "Workout",   icon: Dumbbell },
    { type: "pr",        label: "PR",        icon: Trophy },
    { type: "split",     label: "Split",     icon: CalendarDays },
    { type: "exercise",  label: "Exercise",  icon: Activity },
    { type: "algorithm", label: "Algorithm", icon: Cpu },
    { type: "widget",    label: "Widget",    icon: LayoutDashboard },
    { type: "habit",     label: "Habit",     icon: Flame },
  ];
</script>

{#if open}
  <!-- Backdrop -->
  <button
    type="button"
    aria-label="Close"
    class="fixed inset-0 z-50 bg-black/40"
    onclick={onclose}
    transition:fade={{ duration: 150 }}
  ></button>

  <!-- Sheet -->
  <div
    class="fixed bottom-0 left-0 right-0 z-50 flex flex-col bg-background rounded-t-xl max-h-[85dvh] pb-[env(safe-area-inset-bottom)]"
    use:sheetDrag={{ onDismiss: onclose }} use:backDismiss={onclose}
    transition:sheetUp
  >

    <!-- Header -->
    <div class="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-border shrink-0">
      <button type="button" class="p-1 -ml-1 text-muted-foreground" onclick={onclose}>
        <X class="h-5 w-5" />
      </button>
      <span class="text-sm font-semibold flex-1">New post</span>
      <button
        type="button"
        class="px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
        disabled={!canSubmit}
        onclick={() => void submit()}
      >
        {submitting ? "Posting…" : "Post"}
      </button>
    </div>

    <!-- Scrollable content -->
    <div class="flex flex-col gap-4 px-4 pt-4 overflow-y-auto flex-1">

      <!-- Text body -->
      <textarea
        rows={3}
        placeholder="What's on your mind?"
        class="w-full bg-transparent text-sm resize-none focus:outline-none placeholder:text-muted-foreground"
        bind:value={body}
      ></textarea>
      {#if publicNote}
        <p class="flex items-start gap-2 rounded-xl border border-border px-3 py-2 text-[12px] leading-snug text-muted-foreground">
          <Globe class="mt-0.5 size-3.5 shrink-0" /><span>Your account is public, so anyone {onWeb ? "can see this, here and on the web" : "on LogIt can see this"}. <a href="/settings/privacy" class="font-medium text-foreground underline" onclick={() => { keepDraft(); onclose(); }}>Change</a></span>
        </p>
      {/if}

      {#if attachmentType === "block"}
        <!-- B16: a finished block goes with the post as a card. -->
        <p class="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-[13px]"><Paperclip class="size-3.5 shrink-0" />Your block, how it went: weeks, workouts and your main lifts</p>
      {/if}
      <!-- Attachment: collapsed by default so a plain post is the norm -->
      {#if !prefillSession && !prefillBlockId && !showAttach && attachmentType === "none"}
        <button
          type="button"
          class="self-start flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground rounded-full border border-border px-3 py-1.5 shrink-0"
          onclick={() => (showAttach = true)}
        >
          <Paperclip class="h-3 w-3" /> Attach a workout, PR, split…
        </button>
      {/if}

      <!-- Attachment type pills (hidden if prefill locks to workout) -->
      {#if !prefillSession && !prefillBlockId && (showAttach || attachmentType !== "none")}
        <div class="flex gap-1.5 overflow-x-auto pb-1 shrink-0 -mx-4 px-4">
          {#each ATTACHMENT_TYPES as { type, label, icon: Icon } (type)}
            <button
              type="button"
              class="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs whitespace-nowrap transition-colors shrink-0
                {attachmentType === type
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
              onclick={() => {
                attachmentType = type;
                selectedSession = null;
                selectedSplit = null;
                selectedExerciseId = null;
                selectedAlgo = null;
                selectedWidgetId = null;
                error = null;
              }}
            >
              <Icon class="h-3 w-3" />
              {label}
            </button>
          {/each}
        </div>
      {/if}

      <!-- ── Workout picker ─────────────────────────────────────────────── -->
      {#if attachmentType === "workout"}
        {#if prefillSession}
          <div class="rounded-md border border-border bg-muted/30 px-3 py-2.5 flex items-center gap-3 shrink-0">
            <Dumbbell class="h-4 w-4 text-muted-foreground shrink-0" />
            <p class="text-xs text-muted-foreground">{sessionSummary(prefillSession)}</p>
          </div>
        {:else}
          <div class="flex flex-col gap-1.5 shrink-0">
            <p class="text-xs font-medium text-muted-foreground">Pick a workout</p>
            {#if sessionsLoading}
              <p class="text-xs text-muted-foreground py-2">Loading…</p>
            {:else if ($recentSessions ?? []).length === 0}
              <p class="text-xs text-muted-foreground py-2">No sessions recorded yet.</p>
            {:else}
              <ul class="flex flex-col gap-1 max-h-44 overflow-y-auto">
                {#each ($recentSessions ?? []) as s (s.id)}
                  <li>
                    <button type="button"
                      class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                        {selectedSession?.id === s.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                      onclick={() => (selectedSession = s)}
                    >{sessionSummary(s)}</button>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      {/if}

      <!-- ── PR picker ──────────────────────────────────────────────────── -->
      {#if attachmentType === "pr"}
        <div class="flex flex-col gap-2 shrink-0">
          {#if prsLoading}
            <p class="text-xs text-muted-foreground py-2">Loading personal records…</p>
          {:else if prs.length > 0}
            <p class="text-xs font-medium text-muted-foreground">Pick a PR to share</p>
            <ul class="flex flex-col gap-1 max-h-36 overflow-y-auto">
              {#each prs as pr (pr.exerciseName)}
                <li>
                  <button type="button"
                    class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                      {prExercise === pr.exerciseName
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                    onclick={() => selectPr(pr)}
                  >
                    <span class="font-medium">{pr.exerciseName}</span>
                    <span class="ml-2">{formatWeight(pr.weight, $profile.weightUnit)} × {pr.reps}</span>
                  </button>
                </li>
              {/each}
            </ul>
            <p class="text-xs text-muted-foreground">Edit before posting if needed.</p>
          {/if}

          <!-- Always show editable fields (pre-filled if PR was selected) -->
          <input type="text" placeholder="Exercise name"
            class="h-10 w-full rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            bind:value={prExercise} />
          <div class="grid grid-cols-2 gap-2">
            <div class="flex items-center rounded-md border bg-background overflow-hidden">
              <input type="number" min="0" inputmode="decimal" placeholder="Weight"
                class="h-10 flex-1 min-w-0 px-3 text-sm bg-transparent focus:outline-none"
                bind:value={prWeight} />
              <span class="pr-3 text-xs text-muted-foreground">{weightUnitLabel($profile.weightUnit)}</span>
            </div>
            <div class="flex items-center rounded-md border bg-background overflow-hidden">
              <input type="number" min="0" inputmode="numeric" placeholder="Reps"
                class="h-10 flex-1 min-w-0 px-3 text-sm bg-transparent focus:outline-none"
                bind:value={prReps} />
              <span class="pr-3 text-xs text-muted-foreground">reps</span>
            </div>
          </div>
        </div>
      {/if}

      <!-- ── Split picker ───────────────────────────────────────────────── -->
      {#if attachmentType === "split"}
        <div class="flex flex-col gap-1.5 shrink-0">
          <p class="text-xs font-medium text-muted-foreground">Pick a split</p>
          {#if splitsLoading}
            <p class="text-xs text-muted-foreground py-2">Loading…</p>
          {:else if ($splits ?? []).length === 0}
            <p class="text-xs text-muted-foreground py-2">No splits found. Create one in the app first.</p>
          {:else}
            <ul class="flex flex-col gap-1 max-h-44 overflow-y-auto">
              {#each ($splits ?? []) as split (split.id)}
                <li>
                  <button type="button"
                    class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                      {selectedSplit?.id === split.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                    onclick={() => (selectedSplit = split)}
                  >
                    <span class="font-medium">{split.name}</span>
                    <span class="ml-2">{split.days.length} day{split.days.length !== 1 ? "s" : ""}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- ── Custom exercise picker ─────────────────────────────────────── -->
      {#if attachmentType === "exercise"}
        <div class="flex flex-col gap-1.5 shrink-0">
          <p class="text-xs font-medium text-muted-foreground">Pick a custom exercise</p>
          {#if exercisesLoading}
            <p class="text-xs text-muted-foreground py-2">Loading…</p>
          {:else if customExercises.length === 0}
            <p class="text-xs text-muted-foreground py-2">No custom exercises yet. Add one in the exercise library.</p>
          {:else}
            <ul class="flex flex-col gap-1 max-h-44 overflow-y-auto">
              {#each customExercises as ex (ex.id)}
                <li>
                  <button type="button"
                    class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                      {selectedExerciseId === ex.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                    onclick={() => (selectedExerciseId = ex.id)}
                  >
                    <span class="font-medium">{ex.name}</span>
                    {#if ex.notes}<span class="ml-2 text-muted-foreground">{ex.notes}</span>{/if}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- ── Habit picker ───────────────────────────────────────────────── -->
      {#if attachmentType === "habit"}
        <div class="flex flex-col gap-1.5 shrink-0">
          <p class="text-xs font-medium text-muted-foreground">Pick a habit</p>
          {#if habitsLoading}
            <p class="text-xs text-muted-foreground py-2">Loading…</p>
          {:else if habits.length === 0}
            <p class="text-xs text-muted-foreground py-2">No habits yet. Add one first.</p>
          {:else}
            <ul class="flex flex-col gap-1 max-h-44 overflow-y-auto">
              {#each habits as habit (habit.id)}
                <li>
                  <button type="button"
                    class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                      {selectedHabitId === habit.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                    onclick={() => (selectedHabitId = habit.id)}
                  >
                    <span class="font-medium">{habit.name}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- ── Algorithm picker ───────────────────────────────────────────── -->
      {#if attachmentType === "algorithm"}
        <div class="flex flex-col gap-1.5 shrink-0">
          <p class="text-xs font-medium text-muted-foreground">Pick an algorithm</p>
          {#if algorithmsLoading}
            <p class="text-xs text-muted-foreground py-2">Loading…</p>
          {:else if algorithms.length === 0}
            <p class="text-xs text-muted-foreground py-2">No algorithms installed.</p>
          {:else}
            <ul class="flex flex-col gap-1 max-h-44 overflow-y-auto">
              {#each algorithms as algo (algo.id + algo.family)}
                <li>
                  <button type="button"
                    class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                      {selectedAlgo?.id === algo.id && selectedAlgo?.family === algo.family
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                    onclick={() => (selectedAlgo = algo)}
                  >
                    <span class="font-medium">{algo.name}</span>
                    <span class="ml-2 capitalize text-muted-foreground">{algo.family}</span>
                    {#if algo.author}<span class="ml-1 text-muted-foreground">· {algo.author}</span>{/if}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <!-- ── Widget picker ──────────────────────────────────────────────── -->
      {#if attachmentType === "widget"}
        <div class="flex flex-col gap-1.5 shrink-0">
          <p class="text-xs font-medium text-muted-foreground">Pick a widget</p>
          <ul class="flex flex-col gap-1">
            {#each widgets as w (w.id)}
              <li>
                <button type="button"
                  class="w-full text-left px-3 py-2 rounded-md border text-xs transition-colors
                    {selectedWidgetId === w.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:border-muted-foreground/50'}"
                  onclick={() => (selectedWidgetId = w.id)}
                >
                  <span class="font-medium">{w.label}</span>
                  <span class="ml-2">{w.description}</span>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}

      {#if error}
        <p class="text-xs text-destructive shrink-0">{error}</p>
      {/if}

      <div class="h-2 shrink-0"></div>
    </div>
  </div>
{/if}
