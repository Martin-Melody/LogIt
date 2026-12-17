<script lang="ts">
  import { blockLine, canRunBlock, PROGRAM_BLOCKS_THIS_APP_RUNS, UPDATE_LINE } from "@logit/core/domain/CoachProgram";
  import { getBlockDeclaration } from "$lib/plugins/blockPluginStore";
  import { coachFor } from "$lib/features/coaching/coachCache.svelte";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { Dumbbell, Activity, Info, Check } from "lucide-svelte";

  import { Button } from "$lib/components/ui/button";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { setsLine } from "$lib/features/session/planFormat";
  import { profile } from "$lib/stores/profile.store";
  import { Badge } from "$lib/components/ui/badge";
  import { popIn } from "$lib/transitions";

  import type { CoachProgram, ProgramDay, ProgramStrength } from "@logit/core/domain/CoachProgram";
  import { dayForWeek, getCurrentWeek, getProgramProgress, programDaysDone, strengthSummary, supersetLabels } from "@logit/core/domain/CoachProgram";
  import { weekSets, weekTypeOf, type WeekType } from "@logit/core/domain/weekTypes";
  import { stretchesOf, stretchTitle, stretchWhatText } from "@logit/core/domain/stretches";
  import { startAssignedProgram } from "$lib/usecases/coach/startAssignedProgram";
  import StartPlanSheet from "$lib/features/plans/StartPlanSheet.svelte";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { getCoachProgramRepo, getWorkoutRepo } from "$lib/data/repoProvider";
  import { pullAndMergeCoachPrograms } from "$lib/sync/syncService";
  import { currentSession } from "$lib/stores/currentSession.store";
  import CoachPluginCard from "$lib/features/coaching/CoachPluginCard.svelte";
  import { programPlugins, syncProgramPlugins, type ProgramPlugin } from "$lib/features/coaching/programPlugins";

  const props = $props<{ params: { id: string } }>();
  const programId = $derived(props.params.id);

  const ui = $state({ loading: true, starting: false, error: null as string | null });
  let program = $state<CoachProgram | null>(null);
  let openWeekId = $state<string | null>(null);

  const currentWeek = $derived(program ? getCurrentWeek(program) : null);
  const progress = $derived(program ? getProgramProgress(program) : null);
  const canStart = $derived(progress?.status === "not-started" && program?.startMode !== "fixed-date");

  function formatDate(ms: number): string {
    return new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  }

  // The first day is picked (call A, board A4): today, next Monday or a date.
  let picking = $state(false);
  async function startProgram(startMs: number) {
    if (ui.starting) return;
    ui.starting = true;
    ui.error = null;
    try {
      program = await startAssignedProgram(programId, startMs);
      openWeekId = currentWeek?.id ?? openWeekId;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Couldn't start the program";
    } finally {
      ui.starting = false;
    }
  }
  const weeks = $derived([...(program?.weeks ?? [])].sort((a, b) => a.weekNumber - b.weekNumber));
  // What each week does (Find your weights, a deload, the coach's own stretch), as the builder names it.
  const stretches = $derived(program ? stretchesOf(program) : []);
  function stretchOf(n: number): { title: string; what: string } | null {
    const st = stretches.find((x) => n >= x.from && n <= x.to);
    return st && !st.plain ? { title: stretchTitle(st), what: stretchWhatText(st, program?.rule) } : null;
  }

  function sortByOrder<T extends { orderIndex: number }>(a: T[]): T[] {
    return [...a].sort((x, y) => x.orderIndex - y.orderIndex);
  }

  // Mock-up F16 (round 27): the coach's weekday when they set one ("Mon · Lower"), and never "Day 1 — Day 1".
  const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function dayLabel(day: ProgramDay, i: number): string {
    const name = day.name?.trim() && day.name.trim() !== `Day ${i + 1}` ? day.name.trim() : null;
    if (day.weekday != null) return `${WEEKDAY[day.weekday]} · ${name ?? `Day ${i + 1}`}`;
    return name ? `Day ${i + 1} — ${name}` : `Day ${i + 1}`;
  }

  /** The preview's line for a lift: "60 kg × 5 / 5 / 5" when the coach gave weights, else "3 × 5". */
  function plannedLine(block: ProgramStrength): string {
    const work = sortByOrder(block.sets).filter((x) => x.setType !== "warmup");
    if (block.measure && block.measure !== "weight") return strengthSummary(block);
    if (!work.length || work.some((x) => x.weight == null)) return strengthSummary(block) || setSummary(block);
    return setsLine(work.map((x) => ({ weight: x.weight!, reps: x.reps ?? x.repsMin ?? 0 })), $profile.weightUnit);
  }

  let preview = $state<{ day: ProgramDay; label: string; canStart: boolean } | null>(null);

  /** "3 × 5" / "3 × 8-10" / "" — a compact prescription summary for a strength block, with the week's
   * own change to the set count (a deload's half: round 29 listed 3 × 5 under "Half the sets"). */
  // The shared summary (a hold says "3 × 0:30", not "3 × 1": round 30, Sam's plank), with this week's set count.
  function setSummary(block: ProgramStrength, week?: { type?: WeekType; lighter?: boolean }): string {
    const work = block.sets.filter((x) => x.setType !== "warmup");
    if (!work.length) return "";
    const base = strengthSummary(block);
    const count = week ? weekSets(weekTypeOf(week), work.length) : work.length;
    return base.replace(/^\d+(?= ×| sets?)/, String(count)).replace(/^1 sets$/, "1 set");
  }

  // Days done, ticked like the coach's web shows them (round 30, Sam's Day A never said done).
  let daysDone = $state<Set<string>>(new Set());
  $effect(() => {
    const p = program;
    if (p) void getWorkoutRepo().listAllSessions().then((all) => (daysDone = programDaysDone(p, all))).catch(() => {});
  });

  async function load(quiet = false) {
    if (!quiet) ui.loading = true;
    ui.error = null;
    try {
      program = await getCoachProgramRepo().getAssignedProgram(programId);
      if (!quiet || !openWeekId) openWeekId = currentWeek?.id ?? program?.weeks[0]?.id ?? null;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to load program";
      program = null;
    } finally {
      ui.loading = false;
    }
  }

  async function startDay(day: ProgramDay) {
    if (ui.starting) return;
    ui.starting = true;
    try {
      // Matches Quick Start: an in-progress workout takes precedence over starting a new one.
      if ($currentSession !== null) {
        await goto("/session/current");
        return;
      }
      await getCoachProgramRepo().setActiveProgramId(programId);
      const coachId = program?.coachId ?? coachFor(undefined)?.coachId;
      await currentSession.startFromProgramDay(day, program ? { id: program.id, name: program.name, coachId } : undefined);
      await goto("/session/current");
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to start workout";
    } finally {
      ui.starting = false;
    }
  }

  // Canvas PG8: plugins the program uses that this phone doesn't run yet.
  let plugins = $state<ProgramPlugin[]>([]);
  const coach = $derived(program ? coachFor(program.coachId) : undefined);
  async function loadPlugins() {
    if (!program) return;
    plugins = await programPlugins(program).catch(() => []);
    void syncProgramPlugins(plugins, coach?.relationshipId ?? null);
  }
  $effect(() => {
    if (program) void loadPlugins();
  });

  // What's here first, then again with the coach's latest: Jack's program opened as one empty day because the phone
  // had only the copy from when Fiona pressed Create (round 27, J9).
  onMount(() => void load().then(() => pullAndMergeCoachPrograms().catch(() => false)).then((ok) => { if (ok) void load(true); }));
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/splits")} />
    <div class="min-w-0 flex-1">
      <p class="text-base font-semibold truncate">{program?.name ?? "Program"}</p>
      <p class="text-xs text-muted-foreground">From {(program && coachFor(program.coachId)?.name) || "your coach"} · read-only</p>
    </div>
  </PageHeader>

  {#if ui.error}
    <p class="px-3 py-2 text-sm text-destructive">{ui.error}</p>
  {/if}

  {#if ui.loading}
    <p class="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else if !program}
    <p class="px-3 py-4 text-sm text-muted-foreground">Program not found.</p>
  {:else}
    {#if program.description}
      <p class="px-3 py-2 text-sm text-muted-foreground border-b border-border">{program.description}</p>
    {/if}

    {#each plugins.filter((p) => !p.ready) as p (p.pluginId)}
      <CoachPluginCard plugin={p} coachName={coach?.name ?? "Your coach"} relationshipId={coach?.relationshipId ?? null} onchange={() => void loadPlugins()} />
    {/each}

    {#if progress}
      <div class="flex items-center gap-3 px-3 py-2.5 border-b border-border">
        <p class="min-w-0 flex-1 text-sm text-muted-foreground">
          {#if progress.status === "running"}
            Week {progress.weekNumber} of {weeks.length}
          {:else if progress.status === "scheduled"}
            Starts {formatDate(progress.startsAtMs)}
          {:else if progress.status === "finished"}
            Finished
          {:else if canStart}
            Not started. Pick its first day: today or a later date.
          {:else}
            Your coach hasn't set a start date yet.
          {/if}
        </p>
        {#if canStart}
          <Button size="sm" class="shrink-0" disabled={ui.starting} onclick={() => (picking = true)}>
            Start program
          </Button>
        {/if}
      </div>
    {/if}

    {#each weeks as w (w.id)}
      <div class="border-b border-border">
        <button
          type="button"
          class="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-muted/40"
          onclick={() => (openWeekId = openWeekId === w.id ? null : w.id)}
        >
          <span class="min-w-0">
            <span class="block text-sm font-medium">Week {w.weekNumber}{w.name ? ` — ${w.name}` : ""}</span>
            {#if stretchOf(w.weekNumber)}<span class="block truncate text-xs text-muted-foreground">{stretchOf(w.weekNumber)?.title} · {stretchOf(w.weekNumber)?.what}</span>{/if}
          </span>
          <span class="flex items-center gap-2">
            {#if currentWeek?.id === w.id}
              <Badge variant="secondary" class="text-xs px-1.5 py-0">This week</Badge>
            {/if}
            <span class="text-muted-foreground text-sm">{openWeekId === w.id ? "▾" : "▸"}</span>
          </span>
        </button>

        {#if openWeekId === w.id}
          {#if w.days.length === 0}
            <p class="px-3 pb-3 text-xs text-muted-foreground">No days in this week.</p>
          {:else}
            <ul class="divide-y divide-border border-t border-border">
              {#each sortByOrder(w.days).map((d) => dayForWeek(d, w.weekNumber)) as day, i (day.id)}
                {@const labels = supersetLabels(day)}
                {@const canStart = currentWeek ? currentWeek.id === w.id : w.weekNumber === 1}
                <li class="flex items-center gap-3 px-3 py-2.5">
                  <button type="button" class="min-w-0 flex-1 text-left" aria-label="Look at {dayLabel(day, i)}"
                    onclick={() => (preview = { day, label: dayLabel(day, i), canStart: canStart && day.blocks.length > 0 })}>
                    <p class="flex items-center gap-1.5 text-sm font-medium">{dayLabel(day, i)}{#if daysDone.has(`${w.weekNumber}:${day.id}`)}<span class="inline-flex items-center gap-0.5 text-xs font-medium text-success" in:popIn><Check class="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />Done</span>{/if}</p>
                    <div class="mt-1 flex flex-col gap-0.5">
                      {#each sortByOrder(day.blocks) as block (block.id)}
                        <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {#if !canRunBlock(block, PROGRAM_BLOCKS_THIS_APP_RUNS) || (block.type === "plugin" && !getBlockDeclaration(block.pluginId))}
                            <!-- Program data v2: a part this app can't run; the rest of the day works. -->
                            <Info class="h-3 w-3 shrink-0" />
                            <span class="truncate">{block.type === "plugin" && canRunBlock(block, PROGRAM_BLOCKS_THIS_APP_RUNS) ? `${block.name} · a note until the plugin is allowed` : UPDATE_LINE}</span>
                          {:else if block.type === "strength"}
                            <Dumbbell class="h-3 w-3 shrink-0" />
                            <span class="truncate">
                              {labels.get(block.id) ? `${labels.get(block.id)} ` : ""}{block.exerciseName}{block.sets.length ? ` · ${setSummary(block, w)}` : ""}
                            </span>
                          {:else}
                            <Activity class="h-3 w-3 shrink-0" />
                            <span class="truncate">{blockLine(block)}</span>
                          {/if}
                        </p>
                      {/each}
                    </div>
                  </button>
                  <!-- A workout always runs this week's version, so only this week's days start one. -->
                  {#if canStart}
                    <Button
                      size="sm"
                      variant="outline"
                      class="shrink-0"
                      disabled={ui.starting || day.blocks.length === 0}
                      onclick={() => void startDay(day)}
                    >
                      Start
                    </Button>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </div>
    {/each}
  {/if}
</div>

<!-- Mock-up F16: look at a session without starting it (Jamie could only see Niamh's weights by starting). -->
<Dialog.Root open={!!preview} onOpenChange={(o) => { if (!o) preview = null; }}>
  <Dialog.Content sheet class="flex flex-col gap-3 bg-card">
    {#if preview}
      <div class="flex flex-col gap-0.5 pr-8">
        <Dialog.Title class="text-[19px] font-bold">{preview.label}</Dialog.Title>
        <Dialog.Description class="text-[13px] text-muted-foreground">What {(program && coachFor(program.coachId)?.name?.split(" ")[0]) || "your coach"} planned. Nothing starts until you tap Start.</Dialog.Description>
      </div>
      <ul class="flex flex-col gap-2">
        {#each sortByOrder(preview.day.blocks) as block (block.id)}
          <li class="flex flex-col gap-1 rounded-[10px] bg-muted px-3 py-2.5">
            {#if block.type === "strength"}
              <span class="flex items-baseline justify-between gap-3 text-[15px] font-semibold"><span>{block.exerciseName}</span><span class="shrink-0 text-sm font-medium tabular-nums">{plannedLine(block)}</span></span>
              {#if block.note}<span class="text-[13px] text-muted-foreground">“{block.note}”</span>{/if}
            {:else}
              <span class="text-[15px] font-semibold">{blockLine(block)}</span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if preview.canStart}
        <Button class="h-12" disabled={ui.starting} onclick={() => { const d = preview!.day; preview = null; void startDay(d); }}>Start this session</Button>
      {/if}
    {/if}
  </Dialog.Content>
</Dialog.Root>

{#if program}
  {@const w1 = [...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber)[0]}
  <StartPlanSheet open={picking} onOpenChange={(v) => (picking = v)} name={program.name} weekdays={(w1?.days ?? []).filter((d) => !d.rest && d.weekday != null).map((d) => d.weekday!)}
    keepsSplit={!!$activeSplit} onstart={(ms) => void startProgram(ms)} />
{/if}
