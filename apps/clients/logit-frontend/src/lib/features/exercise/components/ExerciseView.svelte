<!-- One exercise in three tabs (design canvas E1–E3): Progress · How to · Settings. Read first,
     change second, danger last. The same view opens as a sheet from a workout (tap the name)
     and as a page from the Exercises list. Machines aren't kept here: "Where you do it" shows
     the machine used at each place (they live in places, Martin 2026-11-18). -->
<script lang="ts" module>
  export type ExerciseTab = "progress" | "howto" | "settings";
</script>

<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import HowToCard from "$lib/features/howto/HowToCard.svelte";
  import { howToFor, type CoachHowTo } from "@logit/core/domain/howTo";
  import * as Tabs from "$lib/components/ui/tabs/index.js";
  import * as Select from "$lib/components/ui/select/index.js";
  import VideoEmbed from "./VideoEmbed.svelte";
  import { Copy, Package, RotateCcw, Trash2, ChevronRight } from "lucide-svelte";
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import ExerciseProgressionPanel from "./ExerciseProgressionPanel.svelte";
  import ExerciseProgressionSettingsPanel from "./ExerciseProgressionSettingsPanel.svelte";
  import CuesEditor from "$lib/features/library/CuesEditor.svelte";
  import MusclePicker from "$lib/features/library/MusclePicker.svelte";
  import { placesStore } from "$lib/features/places/places.svelte";
  import { getExerciseRepo, getLibraryRepo } from "$lib/data/repoProvider";
  import { updateExercise } from "$lib/usecases/updateExercise";
  import { pushDeletedExercise, pushExercise } from "$lib/sync/syncService";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { exportExercisesAsPack, isUserExercise } from "$lib/plugins";
  import { profile } from "$lib/stores/profile.store";
  import { reveal, popIn } from "$lib/transitions";
  import { EQUIPMENT, usesBodyweightLoad, type Equipment, type Exercise, type ExercisePatch, type ExerciseType, type MuscleGroup } from "@logit/core/domain/exercise";
  import { EQUIPMENT_LABEL, cleanCues, copyLibraryItem, type CoachRef } from "@logit/core/domain/library";
  import { barbellFor, chosenMachine, dumbbellWeightsKg, machinesFor, usesMachine, type Place, type PlaceMachine } from "@logit/core/domain/place";
  import { formatLoad, formatWeight, formatEstimate, fromDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { Badge } from "$lib/components/ui/badge";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import { saveStartingLift } from "$lib/features/onboarding/startingLifts";
  import type { ExerciseHistoryEntry } from "@logit/core/domain/progression";
  import { getExerciseHistory } from "@logit/core/usecases/progression/getExerciseHistory";
  import { getExerciseStats, type ExerciseStats } from "@logit/core/usecases/progression/getExerciseStats";
  import { resetExerciseProgression } from "@logit/core/usecases/progression/resetExerciseProgression";

  let {
    exerciseId,
    tab = $bindable("auto"),
    today,
    excludeSessionId,
    onExercise = () => {},
    onDeleted = () => {},
    onMachine,
    coach = null,
  }: {
    exerciseId: string;
    /** "auto": How to the first time (no history), else Progress. */
    tab?: ExerciseTab | "auto";
    /** From a workout: today's target, shown at the top of Progress. */
    today?: Snippet;
    /** The workout being logged, so it doesn't count as history. */
    excludeSessionId?: string;
    /** Reports the loaded exercise (or null) so the host can show its name. */
    onExercise?: (ex: Exercise | null) => void;
    /** Called after the exercise is deleted: the host closes or goes back. */
    onDeleted?: () => void;
    /** A "Where you do it" row: open that machine (or add one, machineId null). Default: Settings. */
    onMachine?: (place: Place | null, machineId: string | null) => void;
    /** A coach's program: their name and their how-to for this exercise (6.12). */
    coach?: { name: string; howTo: CoachHowTo | null } | null;
  } = $props();

  let exercise = $state<Exercise | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let stats = $state<ExerciseStats | null>(null);
  let history = $state<ExerciseHistoryEntry[]>([]);
  let fromCoach = $state<CoachRef | null>(null);

  let draftName = $state("");
  let draftNotes = $state("");
  let draftCues = $state<string[]>([]);

  const editable = $derived(!!exercise && !exercise.isCore && !fromCoach && !exercise.id.startsWith("pack:"));
  const shown = $derived<ExerciseTab>(tab === "auto" ? (loading || history.length ? "progress" : "howto") : tab);
  const unit = $derived($profile.weightUnit);
  const bodyweight = $derived(usesBodyweightLoad(exercise?.exerciseType, []));

  type Shown = { exercise: Exercise; fromCoach: CoachRef | null; stats: ExerciseStats | null; history: ExerciseHistoryEntry[] };
  async function load(id: string) {
    // Last visit's page for this exercise straight away; loaded again behind it.
    const k = `logit:shown:exercise:${id}:${excludeSessionId ?? ""}`;
    const was = lastShown<Shown>(k);
    if (was) ({ exercise, fromCoach, stats, history } = was);
    loading = true;
    error = null;
    try {
      const ex = await getExerciseRepo().getById(id);
      exercise = ex;
      fromCoach = null;
      if (ex) {
        draftName = ex.name;
        draftNotes = ex.notes ?? "";
        draftCues = [...(ex.cues ?? [])];
        if (!ex.isCore) {
          const own = await getExerciseRepo().list({ filter: "mine", limit: 5000 });
          if (!own.some((e) => e.id === ex.id)) {
            const shared = (await getLibraryRepo().listFromCoaches()).find((i) => i.kind === "strength" && i.item.id === ex.id);
            fromCoach = shared?.coach ?? null;
          }
        }
        const deps = getProgressionDeps();
        const [s, h] = await Promise.all([
          getExerciseStats({ id: ex.id, name: ex.name }, deps).catch(() => null),
          getExerciseHistory({ id: ex.id, name: ex.name }, deps, { excludeSessionId }).then((r) => r.history).catch(() => []),
        ]);
        stats = s;
        history = h;
        keepShown<Shown>(k, { exercise: ex, fromCoach, stats: s, history: h });
      }
      onExercise(ex);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load the exercise";
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void load(exerciseId);
  });

  async function saveField(patch: ExercisePatch) {
    if (!exercise) return;
    await updateExercise(exercise.id, patch);
    exercise = { ...exercise, ...patch };
    onExercise(exercise);
  }

  function commitName() {
    const trimmed = draftName.trim();
    if (!exercise || !trimmed) { draftName = exercise?.name ?? ""; return; }
    if (trimmed !== exercise.name) void saveField({ name: trimmed });
  }

  let draftVideo = $state("");
  $effect(() => { draftVideo = exercise?.videoUrl ?? ""; });
  function commitVideo() {
    const v = draftVideo.trim() || undefined;
    if (exercise && v !== exercise.videoUrl) void saveField({ videoUrl: v });
  }

  function commitNotes() {
    const trimmed = draftNotes.trim() || null;
    if (exercise && trimmed !== (exercise.notes ?? null)) void saveField({ notes: trimmed });
  }

  let cuesTimer: ReturnType<typeof setTimeout> | null = null;
  function onCuesChange(next: string[]) {
    draftCues = next;
    if (cuesTimer) clearTimeout(cuesTimer);
    cuesTimer = setTimeout(() => void saveField({ cues: cleanCues(draftCues) }), 600);
  }

  async function makeOwnCopy() {
    if (!exercise) return;
    const repo = getExerciseRepo();
    let name = exercise.name;
    for (let n = 2; await repo.getByName(name); n++) name = `${exercise.name} (${n})`;
    const copy = copyLibraryItem({ kind: "strength", item: exercise }, name);
    if (copy.kind !== "strength") return;
    await repo.saveExercise(copy.item);
    pushExercise(copy.item);
    void goto(`/exercises/${encodeURIComponent(copy.item.id)}`);
  }

  let deleting = $state(false);
  async function doDelete() {
    if (!exercise) return;
    deleting = true;
    try {
      await getExerciseRepo().remove(exercise.id);
      pushDeletedExercise(exercise.id);
      onDeleted();
    } finally {
      deleting = false;
    }
  }

  let resetting = $state(false);
  let resetDone = $state(false);
  async function doReset() {
    if (!exercise) return;
    resetting = true;
    try {
      await resetExerciseProgression({ id: exercise.id, name: exercise.name }, getProgressionDeps());
      resetDone = true;
    } finally {
      resetting = false;
    }
  }

  let exportOpen = $state(false);
  let exportName = $state("");
  let exporting = $state(false);
  let exportError = $state<string | null>(null);
  async function doExport() {
    if (!exercise || !exportName.trim() || exporting) return;
    exporting = true;
    exportError = null;
    try {
      await exportExercisesAsPack(exportName, [exercise]);
      exportOpen = false;
    } catch (e) {
      exportError = e instanceof Error ? e.message : "Couldn't build the pack.";
    } finally {
      exporting = false;
    }
  }

  // ── Progress ──────────────────────────────────────────────────────────────
  const machineById = $derived(
    new Map(placesStore.all.flatMap((p) => p.machines.map((m) => [m.id, { place: p, machine: m }] as const))),
  );
  const recent = $derived(
    [...history].reverse().slice(0, 12).map((h) => {
      const working = h.sets.filter((s) => s.setType !== "warmup" && s.reps > 0);
      const sets = working.length ? working : h.sets;
      const same = sets.every((s) => Math.abs(s.weight - sets[0]!.weight) < 0.01);
      const text = same && sets.length
        ? `${formatLoad(sets[0]!.weight, unit, bodyweight, { withUnit: false })} × ${sets.map((s) => s.reps).join(", ")}`
        : sets.map((s) => `${formatLoad(s.weight, unit, bodyweight, { withUnit: false })} × ${s.reps}`).join(" · ");
      const mId = sets.find((s) => s.machineId)?.machineId;
      const at = mId ? machineById.get(mId) : undefined;
      // Sets a plugin block logged (Phase 6.1) say which block: "Weight finder".
      return { id: h.sessionId, when: h.performedAtMs, text, where: at ? `${at.place.name} · ${at.machine.name}` : h.from ?? "" };
    }),
  );
  // "Change" on a best lift typed in at setup: the same row onboarding saved, so the planner reads it too.
  let typedEdit = $state<{ weight: string; reps: string } | null>(null);
  const typedValid = $derived(!!typedEdit && Number(typedEdit.weight) > 0 && Number.isInteger(Number(typedEdit.reps)) && Number(typedEdit.reps) >= 1);
  function openTyped(b: { weight: number; reps: number }) {
    typedEdit = { weight: formatWeight(b.weight, unit, { withUnit: false }), reps: String(b.reps) };
  }
  async function saveTyped(remove = false) {
    if (!exercise || !typedEdit || (!remove && !typedValid)) return;
    const lift = remove ? null : { weightKg: fromDisplayWeight(Number(typedEdit.weight), unit), reps: Number(typedEdit.reps) };
    typedEdit = null;
    await saveStartingLift({ id: exercise.id, name: exercise.name }, lift);
    stats = await getExerciseStats({ id: exercise.id, name: exercise.name }, getProgressionDeps()).catch(() => stats);
  }

  const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  // ── How to ────────────────────────────────────────────────────────────────
  const label = (m: MuscleGroup | string) => m.charAt(0).toUpperCase() + m.slice(1).replace(/_/g, " ");
  const places = $derived(placesStore.active);

  function machineLine(m: PlaceMachine): string {
    const u = m.unit === "lbs" ? "lb" : "kg";
    if (m.weights?.kind === "stack" && m.weights.values.length) return `${m.name} · stack ${m.weights.values[0]}–${m.weights.values.at(-1)} ${u}`;
    if (m.weights?.kind === "linear") return `${m.name} · stack ${m.weights.min}–${m.weights.max ?? "?"} ${u}`;
    return m.loading === "plates" ? `${m.name} · plates` : m.name;
  }

  /** For free weights: what the weight comes from at that place (no machine to pick). */
  function freeWeightLine(p: Place, e: Exercise): string | null {
    const range = (xs: number[]) => (xs.length ? `${formatWeight(xs[0]!, $profile.weightUnit, { withUnit: false })}–${formatWeight(xs.at(-1)!, $profile.weightUnit)}` : "");
    switch (e.equipment) {
      case "barbell": {
        const bar = barbellFor(p, e.name);
        return bar ? `${formatWeight(bar.barKg, $profile.weightUnit)} bar and plates` : "No barbell here";
      }
      case "dumbbell": {
        const d = dumbbellWeightsKg(p.dumbbells);
        return d.length ? `Dumbbells ${range(d)}` : "No dumbbells here";
      }
      case "kettlebell":
        return p.kettlebellsKg?.length ? `Kettlebells ${range([...p.kettlebellsKg].sort((a, b) => a - b))}` : "No kettlebells here";
      default:
        return null;
    }
  }
  const showWhere = $derived(!!exercise && (usesMachine(exercise.equipment) || ["barbell", "dumbbell", "kettlebell"].includes(exercise.equipment ?? "")));

  function openMachine(p: Place, machineId: string | null) {
    if (onMachine) onMachine(p, machineId);
    else void goto(`/settings/places/${p.id}/machine/${machineId ?? "new"}`);
  }

  const TYPES: [ExerciseType, string, string][] = [
    ["normal", "What you lift", ""],
    ["assisted", "The help", "assisted"],
    ["bodyweight", "Added to", "bodyweight"],
  ];
</script>

{#snippet beforeTag()}<Badge variant="outline" class="font-medium">Before LogIt</Badge>{/snippet}

{#snippet equipmentField(ex: Exercise)}
  <div class="flex flex-col gap-1 text-sm font-medium">
    <label for="ex-equipment">Equipment</label>
    <Select.Root type="single" value={ex.equipment ?? "none"} onValueChange={(v) => void saveField({ equipment: (v === "none" ? undefined : v) as Equipment | undefined })}>
      <Select.Trigger id="ex-equipment" class="w-full font-normal">{ex.equipment ? label(EQUIPMENT_LABEL[ex.equipment]) : "Not set"}</Select.Trigger>
      <Select.Content>
        <Select.Item value="none" label="Not set" />
        {#each EQUIPMENT as eq (eq)}<Select.Item value={eq} label={label(EQUIPMENT_LABEL[eq])} />{/each}
      </Select.Content>
    </Select.Root>
  </div>
{/snippet}

{#if error}
  <p class="px-4 py-2 text-sm text-destructive">{error}</p>
{/if}

{#if loading && !exercise}
  <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
{:else if !exercise}
  <p class="px-4 py-6 text-sm text-muted-foreground">Exercise not found.</p>
{:else}
  {@const ex = exercise}
  <!-- sticky sits on the Root: it's the list's parent, and sticky can't leave its parent -->
  <Tabs.Root value={shown} onValueChange={(v) => (tab = v as ExerciseTab)} class="sticky top-0 z-10 bg-background">
    <Tabs.List variant="line" aria-label={ex.name} class="px-4">
      {#each [["progress", "Progress"], ["howto", "How to"], ["settings", "Settings"]] as [id, name] (id)}
        <Tabs.Trigger value={id} data-testid="exercise-tab-{id}">{name}</Tabs.Trigger>
      {/each}
    </Tabs.List>
  </Tabs.Root>

  {#key shown}
  <div class="flex flex-col gap-5 px-4 py-4" role="tabpanel" in:popIn={{ duration: 180, y: 6 }}>
    {#if shown === "progress"}
      {@render today?.()}
      <ExerciseProgressionPanel exercise={{ id: ex.id, name: ex.name }} showMetrics={false} />
      {#if stats && (stats.totalSessions > 0 || stats.beforeLogIt)}
        <dl class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          {#if stats.strongestSet}<dt class="text-muted-foreground">Best set</dt><dd class="flex flex-wrap items-center gap-x-1.5 font-semibold tabular-nums">{formatLoad(stats.strongestSet.weight, unit, bodyweight)} × {stats.strongestSet.reps}{#if stats.strongestSetBeforeLogIt}{@render beforeTag()}{:else if !bodyweight}<span class="text-xs font-normal text-muted-foreground">· your strongest</span>{/if}</dd>{/if}
          {#if stats.bestSet && !bodyweight && (stats.bestSet.weight !== stats.strongestSet?.weight || stats.bestSet.reps !== stats.strongestSet?.reps)}<dt class="text-muted-foreground">Heaviest</dt><dd class="flex flex-wrap items-center gap-x-1.5 font-semibold tabular-nums">{formatLoad(stats.bestSet.weight, unit, bodyweight)} × {stats.bestSet.reps}{#if stats.bestSetBeforeLogIt}{@render beforeTag()}{/if}</dd>{/if}
          {#if stats.strongestSetBeforeLogIt && stats.strongestInLogIt}<dt class="text-muted-foreground">Best set in LogIt</dt><dd class="tabular-nums">{formatLoad(stats.strongestInLogIt.weight, unit, bodyweight)} × {stats.strongestInLogIt.reps} <span class="text-muted-foreground">· {date(stats.strongestInLogIt.performedAtMs)}</span></dd>{/if}
          <!-- One estimate, the one every plan comes from (concept audit #2). -->
          {#if stats.currentEstimateKg && !bodyweight}<dt class="text-muted-foreground">Strength estimate</dt><dd class="font-semibold tabular-nums">{formatEstimate(stats.currentEstimateKg, unit)} for one rep</dd>{/if}
          {#if stats.totalSessions > 0}<dt class="text-muted-foreground">Done</dt><dd class="font-semibold">{stats.totalSessions} {stats.totalSessions === 1 ? "workout" : "workouts"}</dd>{/if}
        </dl>
        {#if stats.beforeLogIt}
          {@const b = stats.beforeLogIt}
          <!-- Call C (round 30): a best lift typed in at setup counts for records, the estimate and goals. -->
          <div class="-mt-2 flex items-start justify-between gap-3">
            <p class="text-xs text-muted-foreground">
              You told us {formatLoad(b.weight, unit, bodyweight)} × {b.reps} when you joined.{#if stats.estimateBeforeLogIt && !bodyweight}{" "}The estimate is from it until your sets here take over.{/if}
            </p>
            <Button variant="outline" size="sm" class="shrink-0" onclick={() => openTyped(b)}>Change</Button>
          </div>
        {/if}
      {/if}
      {#if recent.length}
        <section class="flex flex-col" aria-label="History">
          <h3 class="pb-1 text-[15px] font-semibold">History</h3>
          {#each recent as r (r.id)}
            <!-- The chevron says it opens (agent testers tapped rows that looked like these and did nothing). -->
            <a href="/sessions/{r.id}" class="flex items-center gap-2 border-t border-border/60 py-2.5">
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="flex justify-between gap-2 text-[13px] text-muted-foreground"><span>{date(r.when)}</span><span class="truncate">{r.where}</span></span>
                <span class="text-[15px] font-medium tabular-nums">{r.text}</span>
              </span>
              <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
            </a>
          {/each}
        </section>
      {:else}
        <p class="text-sm text-muted-foreground">Nothing logged yet. Your sets show here after the first workout with it.</p>
      {/if}

    {:else if shown === "howto"}
      <!-- First on the tab: in a workout this is where you add the machine (Martin 2026-11-23). -->
      {#if showWhere && (places.length || usesMachine(ex.equipment))}
        <section class="flex flex-col" aria-label="Where you do it">
          <h3 class="pb-1 text-[15px] font-semibold">Where you do it</h3>
          {#if !places.length}
            <!-- No place yet: the first machine makes "My gym", like the card's chip. -->
            <button type="button" class="flex min-h-14 items-center justify-between gap-2 border-t border-border/60 py-2 text-left"
              onclick={() => (onMachine ? onMachine(null, null) : void goto("/settings/places"))}>
              <span class="text-[15px] font-medium">Add the machine you use</span>
              <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          {/if}
          {#each places as p (p.id)}
            {#if usesMachine(ex.equipment)}
              {@const here = machinesFor(p, ex.id)}
              {@const m = chosenMachine(p, ex.id) ?? here[0] ?? null}
              <button type="button" class="flex min-h-14 items-center justify-between gap-2 border-t border-border/60 py-2 text-left"
                onclick={() => openMachine(p, m?.id ?? null)}>
                <span class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-[15px] font-medium">{p.name}</span>
                  <span class="text-[13px] text-muted-foreground">{m ? machineLine(m) : "No machine for this yet. Add one"}</span>
                </span>
                <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            {:else if onMachine}
              <!-- In a workout: shown, not opened (the place's settings are a page). -->
              <div class="flex min-h-14 flex-col justify-center gap-0.5 border-t border-border/60 py-2">
                <span class="text-[15px] font-medium">{p.name}</span>
                <span class="text-[13px] text-muted-foreground">{freeWeightLine(p, ex)}</span>
              </div>
            {:else}
              <a href="/settings/places/{p.id}" class="flex min-h-14 items-center justify-between gap-2 border-t border-border/60 py-2">
                <span class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-[15px] font-medium">{p.name}</span>
                  <span class="text-[13px] text-muted-foreground">{freeWeightLine(p, ex)}</span>
                </span>
                <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            {/if}
          {/each}
        </section>
      {/if}

      {#if ex.primaryMuscles.length || ex.secondaryMuscles.length}
        <section class="flex flex-col gap-2" aria-label="Works">
          <h3 class="text-[15px] font-semibold">Works</h3>
          <div class="flex flex-wrap gap-1.5">
            {#each ex.primaryMuscles as m (m)}<span class="rounded-full bg-primary px-2.5 py-1 text-[13px] font-medium text-primary-foreground">{label(m)}</span>{/each}
            {#each ex.secondaryMuscles as m (m)}<span class="rounded-full bg-muted px-2.5 py-1 text-[13px]">{label(m)}</span>{/each}
          </div>
        </section>
      {/if}

      {#if editable}
        {#if ex.videoUrl}
          <VideoEmbed url={ex.videoUrl} title="{ex.name}, how it's done" />
        {/if}
        <section class="flex flex-col gap-2" aria-label="How to do it">
          <h3 class="text-[15px] font-semibold">How to do it</h3>
          <CuesEditor cues={draftCues} onChange={onCuesChange} idPrefix="ex-cue" />
        </section>
      {:else}
        <!-- Canvas HT1/HT2: the coach's how-to where they wrote one, LogIt's for the rest. -->
        <HowToCard howTo={howToFor(ex.name, ex, coach?.howTo ? [coach.howTo] : null)} coachName={coach?.name ?? null} />
      {/if}

      {#if editable}
        <section class="flex flex-col gap-2">
          <label for="ex-video" class="text-[15px] font-semibold">Video</label>
          <input id="ex-video" type="url" inputmode="url" bind:value={draftVideo} onblur={commitVideo} placeholder="A YouTube link"
            class="h-11 w-full rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </section>
      {/if}

      <section class="flex flex-col gap-2">
        <label for="ex-notes" class="text-[15px] font-semibold">Your notes</label>
        <textarea id="ex-notes" rows="2" bind:value={draftNotes} onblur={commitNotes} placeholder="Seat height, grip, anything to remember"
          class="w-full resize-none rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"></textarea>
      </section>

    {:else}
      <!-- How it goes up: the panel carries its own heading. -->
      {#key ex.id}<ExerciseProgressionSettingsPanel exercise={ex} />{/key}

      <section class="flex flex-col gap-2">
        <h3 class="text-[13px] font-semibold text-muted-foreground">The weight you log is</h3>
        <div role="group" aria-label="The weight you log is" class="grid grid-cols-3 gap-1.5">
          {#each TYPES as [type, line1, line2] (type)}
            {@const on = (ex.exerciseType ?? "normal") === type}
            <button type="button" aria-pressed={on} onclick={() => { if (!on) void saveField({ exerciseType: type }); }}
              class="flex min-h-[52px] flex-col items-center justify-center rounded-lg border px-1 text-[13px] leading-tight {on ? 'border-2 border-foreground font-semibold' : 'border-border'}">
              <span>{line1}</span>{#if line2}<span class={on ? "" : "text-muted-foreground"}>{line2 === "assisted" ? "(assisted)" : "bodyweight"}</span>{/if}
            </button>
          {/each}
        </div>
        {#if (ex.exerciseType ?? "normal") === "assisted"}
          <p class="text-xs text-muted-foreground" transition:reveal>Log how much the machine helps. Less help is progress.</p>
        {:else if ex.exerciseType === "bodyweight"}
          <p class="text-xs text-muted-foreground" transition:reveal>0 is bodyweight alone; 10 is a 10 {unit === "lbs" ? "lb" : "kg"} vest or belt on top.</p>
        {/if}
      </section>

      <section class="flex flex-col gap-3">
        <h3 class="text-[13px] font-semibold text-muted-foreground">Details</h3>
        {#if editable}
          <label class="flex flex-col gap-1 text-sm font-medium">Name
            <input bind:value={draftName} onblur={commitName} class="h-10 rounded-md border bg-background px-3 text-sm font-normal focus:outline-none focus:ring-1 focus:ring-ring" />
          </label>
          {@render equipmentField(ex)}
          <div class="flex flex-col gap-1 text-sm font-medium">Muscles
            <MusclePicker primary={ex.primaryMuscles} secondary={ex.secondaryMuscles} onChange={(m: { primary: MuscleGroup[]; secondary: MuscleGroup[] }) => void saveField({ primaryMuscles: m.primary, secondaryMuscles: m.secondary })} />
          </div>
        {:else}
          <p class="rounded-lg bg-muted/60 px-3 py-2.5 text-[13px] leading-snug">
            {fromCoach ? `From ${fromCoach.coachName}, who keeps it up to date.` : "Built into LogIt, so the name, muscles and how-to stay as they are."}
            Make your own copy to change them.
          </p>
          <Button variant="outline" class="h-11 self-start" onclick={() => void makeOwnCopy()}><Copy class="h-4 w-4" /> Make my own copy</Button>
          <!-- What your gym has (a T-bar row on a plate-loaded machine, Martin 24 Nov) is yours to set, and keeps the history. -->
          {#if !fromCoach}{@render equipmentField(ex)}{/if}
        {/if}
      </section>

      <section class="flex flex-col gap-2">
        {#if isUserExercise(ex)}
          {#if exportOpen}
            <div class="flex flex-col gap-2 rounded-lg border border-border p-3" transition:reveal>
              <p class="text-xs text-muted-foreground">Saves it as a <code>.logit-pack.json</code> file. Anyone can install it from Plugins › Add › File.</p>
              <input bind:value={exportName} placeholder="Pack name" aria-label="Pack name" class="h-10 rounded-md border bg-background px-3 text-sm" />
              {#if exportError}<p class="text-xs text-destructive">{exportError}</p>{/if}
              <div class="flex gap-2">
                <Button size="sm" disabled={!exportName.trim() || exporting} onclick={() => void doExport()}>{exporting ? "Saving…" : "Download"}</Button>
                <Button size="sm" variant="outline" onclick={() => (exportOpen = false)}>Cancel</Button>
              </div>
            </div>
          {:else}
            <Button variant="outline" class="h-11 w-full justify-start" onclick={() => { exportName = `${ex.name} pack`; exportOpen = true; }}>
              <Package class="h-4 w-4" /> Share as a pack
            </Button>
          {/if}
        {/if}
        <ConfirmDialog
          title="Start progression over?"
          description="LogIt forgets where this exercise's plan had got to and works it out again next time. Your history stays."
          confirmLabel="Start over"
          saving={resetting}
          onConfirm={doReset}
        >
          {#snippet child({ props })}
            <Button {...props} variant="outline" class="h-auto min-h-12 w-full flex-col items-start gap-0.5 py-2 text-left">
              <span class="flex items-center gap-2"><RotateCcw class="h-4 w-4" /> Start progression over</span>
              <span class="pl-6 text-xs font-normal text-muted-foreground">{resetDone ? "Done. The next workout plans it afresh." : "Your history stays. Asks first."}</span>
            </Button>
          {/snippet}
        </ConfirmDialog>
        {#if editable}
          <ConfirmDialog
            title={`Delete "${ex.name}"?`}
            description="Removes the exercise. Workouts you've logged with it keep their sets."
            confirmLabel="Delete"
            saving={deleting}
            onConfirm={doDelete}
          >
            {#snippet child({ props })}
              <Button {...props} variant="outline" aria-label="Delete exercise" class="h-11 w-full justify-start border-destructive/50 text-destructive">
                <Trash2 class="h-4 w-4" /> Delete exercise
              </Button>
            {/snippet}
          </ConfirmDialog>
        {/if}
      </section>
    {/if}
  </div>
  {/key}
{/if}

{#if typedEdit && exercise}
  <BottomSheet label="Your best before LogIt" onclose={() => (typedEdit = null)}>
    <div class="flex flex-col gap-3.5 px-4 pb-3">
      <div class="flex flex-col gap-0.5">
        <h2 class="text-[15px] font-semibold">Your best before LogIt</h2>
        <span class="text-xs text-muted-foreground">{exercise.name}. A recent heavy set is enough. Records and your estimate count it.</span>
      </div>
      <div class="grid grid-cols-[minmax(0,1fr)_12px_minmax(0,1fr)] items-end gap-1.5">
        <label class="flex flex-col gap-1 text-[13px] text-muted-foreground">
          Weight ({weightUnitLabel(unit)})
          <input type="text" inputmode="decimal" bind:value={typedEdit.weight}
            class="h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums text-foreground" />
        </label>
        <span class="pb-3 text-center text-sm text-muted-foreground" aria-hidden="true">×</span>
        <label class="flex flex-col gap-1 text-[13px] text-muted-foreground">
          Reps
          <input type="text" inputmode="numeric" bind:value={typedEdit.reps}
            class="h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums text-foreground" />
        </label>
      </div>
      <Button class="h-11" disabled={!typedValid} onclick={() => void saveTyped()}>Save</Button>
      <Button variant="outline" class="h-11 text-destructive" onclick={() => void saveTyped(true)}>Remove it</Button>
    </div>
  </BottomSheet>
{/if}
