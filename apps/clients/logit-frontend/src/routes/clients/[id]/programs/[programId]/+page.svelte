<!-- A client's program on the coach's phone, read-only (canvas row 2, "Their program"): any week,
     its stretch, each day with the plan beside what they did. Every change is made on the web
     (it replaces the old phone editor, which only knew strength blocks). -->
<script lang="ts">
  import { profile } from "$lib/stores/profile.store";
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ExternalLink } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { createRemoteCoachProgramRepo } from "@logit/core/data/remote/remoteCoachProgramRepo";
  import { createRemoteWorkoutRepo } from "@logit/core/data/remote/remoteWorkoutRepo";
  import { blockLine, dayForWeek, getProgramProgress, getProgramStartMs, inWeek, ruleLabel, supersetLabels, weekRangeText, type CoachProgram } from "@logit/core/domain/CoachProgram";
  import { stretchesOf, stretchTitle, stretchWhatText } from "@logit/core/domain/stretches";
  import { weekTargets } from "@logit/core/domain/programTargets";
  import { workoutLedger } from "@logit/core/domain/clientWeek";
  import { cardioPlanned } from "@logit/core/domain/programDaySession";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const clientId = $derived(page.params.id ?? "");
  const programId = $derived(page.params.programId ?? "");
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WEEK_MS = 7 * 86_400_000;

  let loading = $state(true);
  let error = $state<string | null>(null);
  let program = $state<CoachProgram | null>(null);
  let sessions = $state<WorkoutSession[]>([]);
  let shown = $state(1);

  const progress = $derived(program ? getProgramProgress(program) : null);
  const current = $derived(progress?.status === "running" ? progress.weekNumber : null);
  const start = $derived(program ? getProgramStartMs(program) : null);
  const stretches = $derived(program ? stretchesOf(program) : []);
  const stretch = $derived(stretches.find((s) => s.from <= shown && shown <= s.to && !s.plain) ?? null);
  const week = $derived(program?.weeks.find((w) => w.weekNumber === shown) ?? null);
  const target = $derived(program ? weekTargets(program, shown, sessions, Date.now(), $profile.weightUnit) : null);
  // Exercises that join later, for "Romanian Deadlift starts in week 3."
  const later = $derived.by(() => {
    if (!week) return [];
    const out: string[] = [];
    for (const d of week.days) for (const b of d.blocks) if (b.weeks && b.weeks.from > shown) out.push(`${blockLine(b)} starts in week ${b.weeks.from}.`);
    return [...new Set(out)];
  });

  // The plan column is narrow: a finding week says it in a word.
  const short = (t: string) => (t === "Find your weights" ? "Find" : t === "Find your max" ? "Max test" : t);

  /** Their workout from this day in the shown week, when there is one. */
  function doneFor(dayId: string): WorkoutSession | null {
    if (start == null) return null;
    const from = start + (shown - 1) * WEEK_MS;
    return sessions.filter((s) => s.endedAtMs != null && s.startedAtMs >= from && s.startedAtMs < from + WEEK_MS && s.source?.kind === "program" && s.source.parentId === programId && s.source.dayId === dayId)
      .sort((a, b) => b.startedAtMs - a.startedAtMs)[0] ?? null;
  }

  onMount(async () => {
    try {
      const p = await createRemoteCoachProgramRepo().getMyProgram(programId);
      program = p?.program ?? null;
      const pr = program ? getProgramProgress(program) : null;
      shown = pr?.status === "running" ? pr.weekNumber : 1;
      sessions = await createRemoteWorkoutRepo(clientId).listAllSessions().catch(() => []);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load the program";
    } finally {
      loading = false;
    }
  });
</script>

<div class="flex flex-col pb-28">
  <PageHeader>
    <BackButton onclick={() => back(`/clients/${clientId}`)} />
    <div class="min-w-0 flex-1">
      <p class="truncate text-base font-semibold">{program?.name ?? "Program"}</p>
      {#if program}
        <p class="truncate text-xs text-muted-foreground">{start ? `Started ${new Date(start).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}` : "Not started"} · {ruleLabel(program.rule)}</p>
      {/if}
    </div>
  </PageHeader>

  {#if error}<p class="px-4 py-3 text-sm text-destructive">{error}</p>{/if}
  {#if loading}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if !program}
    <p class="px-4 py-6 text-sm text-muted-foreground">This program isn't there any more.</p>
  {:else}
    <div class="overflow-x-auto px-4 pt-3">
      <div class="{segmentTrack} w-max min-w-full" role="tablist" aria-label="Week">
        {#each program.weeks as w (w.id)}
          <button type="button" role="tab" aria-selected={shown === w.weekNumber} class="{segment(shown === w.weekNumber)} relative min-w-11 px-2" onclick={() => (shown = w.weekNumber)}>
            W{w.weekNumber}{#if current === w.weekNumber}<span class="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-success" aria-label="this week"></span>{/if}
          </button>
        {/each}
      </div>
    </div>

    <p class="flex flex-wrap items-center gap-2 px-4 pt-3 text-[13px]">
      {#if stretch}<span class="rounded-md bg-info/15 px-1.5 py-0.5 text-[11px] font-semibold text-info">{stretchTitle(stretch)}</span>{/if}
      <span class="text-muted-foreground">Week {shown}{current === shown ? " · this week" : ""}{stretch ? ` · ${stretchWhatText(stretch, program.rule)}` : ""}</span>
    </p>

    {#if week}
      {#each [...week.days].sort((a, b) => a.orderIndex - b.orderIndex).map((d) => dayForWeek(d, shown)).filter((d) => d.blocks.length) as day (day.id)}
        {@const done = doneFor(day.id)}
        {@const rows = done ? workoutLedger(done) : []}
        {@const labels = supersetLabels(day)}
        <section class="border-b border-border pb-2">
          <div class="flex items-baseline justify-between px-4 pb-1 pt-4">
            <b class="text-[15px] font-semibold">{day.name?.trim() || `Day ${day.orderIndex + 1}`}{day.weekday != null ? ` · ${DAYS[day.weekday]}` : ""}</b>
            <span class="text-xs {done ? 'text-success' : 'text-muted-foreground'}">{done ? `Done ${DAYS[new Date(done.startedAtMs).getDay()]}` : "Planned"}</span>
          </div>
          <div class="grid grid-cols-[minmax(0,1fr)_6rem_5.5rem] gap-x-2 px-4">
            <span class="py-1 text-xs text-muted-foreground">Exercise</span><span class="py-1 text-right text-xs text-muted-foreground">Plan</span><span class="py-1 text-right text-xs text-muted-foreground">Done</span>
            {#each [...day.blocks].sort((a, b) => a.orderIndex - b.orderIndex).filter((b) => inWeek(b, shown)) as b (b.id)}
              {@const name = b.type === "strength" ? b.exerciseName : b.type === "mobility" ? b.drillName : b.type === "cardio" ? b.activityName : null}
              {@const did = name ? rows.find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()) : undefined}
              <span class="min-w-0 border-t border-border py-2 text-sm">
                <span class="block truncate">{#if labels.get(b.id)}<span class="mr-1 text-xs font-semibold text-muted-foreground">{labels.get(b.id)}</span>{/if}{blockLine(b)}</span>
                {#if b.type === "plugin"}<span class="block truncate text-xs text-muted-foreground">{b.name}</span>{/if}
              </span>
              <span class="border-t border-border py-2 text-right text-sm font-semibold tabular-nums text-info">{b.type === "strength" ? short(target?.(b) ?? "–") : b.type === "mobility" ? (b.minutes ? `${b.minutes} min` : `${b.sets ?? 1} × ${b.targetSec ?? "?"} s`) : b.type === "circuit" ? `${b.rounds} rounds` : b.type === "cardio" ? cardioPlanned(b) || "–" : "–"}</span>
              <span class="border-t border-border py-2 text-right text-sm font-semibold tabular-nums">{did ? did.done : done ? "–" : ""}{#if did?.doneSub}<span class="block text-xs font-normal text-muted-foreground">{did.doneSub}</span>{/if}</span>
            {/each}
          </div>
        </section>
      {/each}
    {/if}
    {#each later as l (l)}<p class="px-4 pt-3 text-xs text-muted-foreground">{l}</p>{/each}

    {#if stretches.length > 1 || stretches.some((s) => !s.plain)}
      <section class="pb-2">
        <p class="px-4 pb-1.5 pt-5 text-[11px] uppercase tracking-wider text-muted-foreground">{program.weeks.length === 1 ? "The week" : `The ${program.weeks.length} weeks`}</p>
        {#each stretches as s (s.key)}
          <button type="button" class="flex min-h-12 w-full items-center gap-3 border-t border-border px-4 py-2 text-left first-of-type:border-t-0" onclick={() => (shown = s.from)}>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium">{weekRangeText({ from: s.from, to: s.to })} · {s.plain ? "The program's progression" : stretchTitle(s)}</span>
              <span class="block truncate text-xs text-muted-foreground">{stretchWhatText(s, program.rule)}</span>
            </span>
            {#if current != null && s.from <= current && current <= s.to}<span class="text-xs text-success">Now</span>{/if}
          </button>
        {/each}
      </section>
    {/if}

    <div class="flex flex-col gap-2 px-4 pt-5">
      <Button class="h-12 gap-2" href="{WEB_URL}/clients/{clientId}/programs/{programId}" target="_blank" rel="noopener">Edit on the web <ExternalLink class="size-4" aria-hidden="true" /></Button>
      <p class="text-center text-xs text-muted-foreground">Opens this program in the builder. Changes reach their phone at its next sync.</p>
    </div>
  {/if}
</div>
