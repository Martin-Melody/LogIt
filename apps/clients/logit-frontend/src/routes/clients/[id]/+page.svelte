<!-- A client, from the coach's phone (canvas row 2, "Proposed · A client"): this week against the
     plan, the last workout set against its plan, the latest check-in, the program, body weight
     and habits. Reading only: programs, forms, meal plans and habits are built on the web. -->
<script lang="ts">
  import { when } from "@logit/core/domain/coachFormat";
  import { profile } from "$lib/stores/profile.store";
  import { formatBodyweight } from "@logit/core/domain/units";
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Check, ChevronRight, ExternalLink } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { reveal } from "$lib/transitions";
  import { loadCoachToday, checkinGlance, type CoachToday, type CheckinRow } from "$lib/features/coaching/coachToday";
  import CheckinQuickSheet from "$lib/features/coaching/CheckinQuickSheet.svelte";
  import { coachApi, type CheckinInboxItem } from "@logit/core/api/coachApi";
  import { createRemoteWorkoutRepo } from "@logit/core/data/remote/remoteWorkoutRepo";
  import { createRemoteNutritionRepo } from "@logit/core/data/remote/remoteNutritionRepo";
  import { createRemoteCoachHabitRepo, fetchClientHabitEntries } from "@logit/core/data/remote/remoteCoachHabitRepo";
  import { createRemoteCheckinRepo } from "@logit/core/data/remote/remoteCheckinRepo";
  import { clientWeek, dayDoneWord, workoutLedger, type ClientWeek } from "@logit/core/domain/clientWeek";
  import { coachHabitAsHabit } from "@logit/core/domain/CoachHabit";
  import { weekSquares } from "@logit/core/domain/habit";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { getProgramProgress, type CoachProgram } from "@logit/core/domain/CoachProgram";
  import type { CheckinSchedule, CheckinSubmission } from "@logit/core/domain/Checkin";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const clientId = $derived(page.params.id ?? "");
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayOf = (ms: number) => DAYS[new Date(ms).getDay()];

  let loading = $state(true);
  let error = $state<string | null>(null);
  let today = $state<CoachToday | null>(null);
  let sessions = $state<WorkoutSession[] | null>(null);
  let weightKg = $state<number | null>(null);
  let habits = $state<{ name: string; done: number; target: number }[]>([]);
  let latest = $state<{ item: CheckinInboxItem; submission: CheckinSubmission; schedule: CheckinSchedule | null } | null>(null);
  let quick = $state<CheckinRow | null>(null);

  const roster = $derived(today?.roster.find((r) => r.client.id === clientId) ?? null);
  const name = $derived(roster ? roster.client.displayName || roster.client.username : "");
  const first = $derived(name.split(" ")[0] || name);
  const sharing = $derived(roster?.sharing);
  const program = $derived.by((): CoachProgram | null => {
    const mine = (today?.programs ?? []).filter((p) => p.clientId === clientId).map((p) => p.program);
    return mine.find((p) => getProgramProgress(p).status === "running") ?? mine.sort((a, b) => b.updatedAtMs - a.updatedAtMs)[0] ?? null;
  });
  const week = $derived<ClientWeek | null>(program && sessions ? clientWeek(program, sessions, Date.now()) : null);
  const lastWorkout = $derived(sessions?.filter((s) => s.endedAtMs != null).sort((a, b) => b.startedAtMs - a.startedAtMs)[0] ?? null);
  const ledger = $derived(lastWorkout ? workoutLedger(lastWorkout) : []);
  const pending = $derived(today?.checkins.find((c) => c.item.clientUserId === clientId) ?? null);
  const progress = $derived(program ? getProgramProgress(program) : null);

  async function load() {
    loading = true;
    error = null;
    try {
      today = await loadCoachToday(WEB_URL);
      const s = roster?.sharing;
      const sinceIso = localDateIso(new Date(Date.now() - 7 * 86_400_000));
      const [ss, weights, inbox, schedules, myHabits, entries] = await Promise.all([
        s?.workouts === false ? Promise.resolve(null) : createRemoteWorkoutRepo(clientId).listAllSessions().catch(() => null),
        s?.bodyweight === false ? Promise.resolve([]) : createRemoteNutritionRepo(clientId).listWeightEntries(sinceIso).catch(() => []),
        coachApi.checkinInbox().catch(() => [] as CheckinInboxItem[]),
        createRemoteCheckinRepo().listMySchedules().catch(() => []),
        createRemoteCoachHabitRepo().listForRecipient(clientId).catch(() => []),
        s?.habits === false ? Promise.resolve([]) : fetchClientHabitEntries(clientId).catch(() => []),
      ]);
      sessions = ss;
      weightKg = [...weights].filter((w) => !w.deletedAtMs).sort((a, b) => (b.dateIso ?? "").localeCompare(a.dateIso ?? ""))[0]?.weightKg ?? null;
      const last = inbox.filter((i) => i.clientUserId === clientId).sort((a, b) => b.submittedAtMs - a.submittedAtMs)[0];
      if (last) {
        try {
          latest = { item: last, submission: JSON.parse(last.dataJson) as CheckinSubmission, schedule: schedules.find((x) => x.schedule.id === last.scheduleId)?.schedule ?? null };
        } catch { latest = null; }
      } else latest = null;
      const endIso = localDateIso();
      habits = myHabits.map((h) => h.habit).filter((h) => !h.archived).map((h) => {
        const w = weekSquares(coachHabitAsHabit(h), entries, endIso);
        return { name: h.name, done: w.done, target: w.target };
      });
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load this client";
    } finally {
      loading = false;
    }
  }

  onMount(() => void load());
</script>

<div class="flex flex-col pb-28">
  <PageHeader>
    <BackButton onclick={() => back("/clients")} />
    <div class="min-w-0 flex-1">
      <p class="truncate text-base font-semibold">{name || "Client"}</p>
      <p class="truncate text-xs text-muted-foreground">
        {#if program && progress?.status === "running"}{program.name} · week {progress.weekNumber} of {program.weeks.length}{:else if roster?.since}Coaching since {new Date(roster.since).toLocaleDateString(undefined, { day: "numeric", month: "short" })}{:else}Client{/if}
      </p>
    </div>
  </PageHeader>

  {#if error}<p class="px-4 py-3 text-sm text-destructive">{error}</p>{/if}

  {#if loading}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if roster}
    <!-- This week against the plan -->
    <section class="border-b border-border pb-2" transition:reveal>
      <p class="flex items-center justify-between px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>This week{week ? ` · ${week.done} of ${week.days.length}` : ""}</span>
        {#if week?.stretch}<span class="rounded-md bg-info/15 px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-info">{week.stretch}</span>{/if}
      </p>
      {#if sharing?.workouts === false}
        <p class="px-4 py-3 text-sm text-muted-foreground">{first} doesn't share workouts.</p>
      {:else if !week}
        <p class="px-4 py-3 text-sm text-muted-foreground">{program ? (progress?.status === "finished" ? "Their program has finished." : "Their program hasn't started yet.") : "No program yet. Build one on the web."}</p>
      {:else}
        {#each week.days as d (d.day.id)}
          <div class="flex min-h-14 items-center gap-3 border-t border-border px-4 py-2 first:border-t-0">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-full {d.done ? 'bg-success/15 text-success' : 'border border-border text-[11px] text-muted-foreground'}" aria-hidden="true">
              {#if d.done}<Check class="size-4" strokeWidth={3} />{:else if d.weekday != null}{DAYS[d.weekday]!.slice(0, 2)}{/if}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[15px] font-medium">{d.title}{d.weekday != null ? ` · ${DAYS[d.weekday]}` : ""}</span>
              {#if d.done}
                <span class="block truncate text-[13px] text-muted-foreground"><span class={d.done.setsDone < d.done.setsTotal ? "" : "text-success"}>{dayDoneWord(d.done.setsDone, d.done.setsTotal)} {dayOf(d.done.session.startedAtMs)}</span> · {d.done.setsDone} of {d.done.setsTotal} sets · {d.done.minutes} min</span>
              {:else if d.skipped}
                <span class="block truncate text-[13px] text-muted-foreground">Skipped</span>
              {:else if d.missed}
                <span class="block truncate text-[13px] text-muted-foreground"><span class="text-warning">Not done</span> · {d.planned}</span>
              {:else}
                <span class="block truncate text-[13px] text-muted-foreground">Planned · {d.planned}</span>
              {/if}
            </span>
          </div>
        {/each}
      {/if}
    </section>

    <!-- The last workout against its plan -->
    {#if lastWorkout && ledger.length}
      <section class="border-b border-border pb-3" transition:reveal>
        <p class="flex items-center justify-between px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>Last workout · {lastWorkout.source?.dayName ?? lastWorkout.name ?? "Workout"}, {dayOf(lastWorkout.startedAtMs)}</span>
          <span class="normal-case tracking-normal"><span class="text-info">Plan</span> · Done</span>
        </p>
        <div class="grid grid-cols-[minmax(0,1fr)_5.5rem_5.75rem] gap-x-2 px-4">
          <span class="py-1 text-xs text-muted-foreground">Exercise</span><span class="py-1 text-right text-xs text-muted-foreground">Plan</span><span class="py-1 text-right text-xs text-muted-foreground">Done</span>
          {#each ledger as r, i (i)}
            <span class="min-w-0 border-t border-border py-2 text-sm"><span class="block truncate">{r.name}</span>{#if r.via}<span class="block truncate text-xs text-muted-foreground">{r.via}</span>{/if}</span>
            <span class="border-t border-border py-2 text-right text-sm font-semibold tabular-nums text-info">{r.plan}</span>
            <span class="border-t border-border py-2 text-right text-sm font-semibold tabular-nums">{r.done}{#if r.doneSub}<span class="block text-xs font-normal text-muted-foreground">{r.doneSub}</span>{/if}</span>
          {/each}
        </div>
      </section>
    {/if}

    <!-- The latest check-in -->
    <section class="border-b border-border pb-2">
      <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Check-in</p>
      {#if latest}
        <div class="flex min-h-14 items-center gap-3 px-4 py-2">
          <span class="min-w-0 flex-1">
            <span class="block text-[15px] font-medium">{latest.schedule?.name ?? "Check-in"} · {when(latest.item.submittedAtMs)}</span>
            <span class="block truncate text-[13px] text-muted-foreground">
              <span class={latest.item.reviewedAtMs == null ? "text-info" : ""}>{latest.item.reviewedAtMs == null ? "New" : "Reviewed"}</span> · {checkinGlance(latest.submission, latest.schedule)}
            </span>
          </span>
          {#if pending}
            <Button size="sm" class="h-10" onclick={() => (quick = pending)}>Look</Button>
          {:else}
            <Button size="sm" variant="outline" class="h-10" href="{WEB_URL}/coaching/checkins?id={encodeURIComponent(latest.item.id)}&client={clientId}" target="_blank" rel="noopener">Open</Button>
          {/if}
        </div>
      {:else}
        <p class="px-4 py-3 text-sm text-muted-foreground">No check-ins sent yet.</p>
      {/if}
    </section>

    <!-- The program, read-only -->
    {#if program}
      <section class="border-b border-border pb-2">
        <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Program</p>
        <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted/40" onclick={() => void goto(`/clients/${clientId}/programs/${program.id}`)}>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium">{program.name}</span>
            <span class="block truncate text-[13px] text-muted-foreground">{progress?.status === "running" ? `Week ${progress.weekNumber} of ${program.weeks.length}${week?.stretch ? ` · ${week.stretch}` : ""}` : `${program.weeks.length} ${program.weeks.length === 1 ? "week" : "weeks"}`}</span>
          </span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      </section>
    {/if}

    <!-- Body and habits -->
    <section class="border-b border-border pb-2">
      <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Body and habits · last 7 days</p>
      <div class="flex min-h-12 items-center justify-between px-4 text-[15px]">
        <span>Body weight</span><span class="tabular-nums text-muted-foreground">{sharing?.bodyweight === false ? "Not shared" : weightKg != null ? formatBodyweight(weightKg, $profile.weightUnit) : "No weigh-ins"}</span>
      </div>
      <div class="flex min-h-12 items-center justify-between border-t border-border px-4 text-[15px]">
        <span>Food logged</span><span class="tabular-nums text-muted-foreground">{roster.foodDays7d == null ? "Not shared" : `${roster.foodDays7d} of 7 days`}</span>
      </div>
      {#each habits as h (h.name)}
        <div class="flex min-h-12 items-center justify-between border-t border-border px-4 text-[15px]">
          <span class="min-w-0 truncate">{h.name}</span><span class="tabular-nums text-muted-foreground">{sharing?.habits === false ? "Not shared" : `${h.done} of ${h.target}`}</span>
        </div>
      {/each}
    </section>

    <div class="flex flex-col gap-2 px-4 pt-5">
      <Button class="h-12" onclick={() => void goto(`/messages/${roster.relationshipId}?name=${encodeURIComponent(name)}`)}>Message {first}</Button>
      <Button variant="outline" class="h-12 gap-2" href="{WEB_URL}/clients/{clientId}" target="_blank" rel="noopener">Edit on the web <ExternalLink class="size-4" aria-hidden="true" /></Button>
      <p class="text-center text-xs text-muted-foreground">Programs, check-in forms, meal plans and habits are built on the web.</p>
    </div>
  {:else if !error}
    <p class="px-4 py-6 text-sm text-muted-foreground">This person isn't one of your clients any more.</p>
  {/if}
</div>

<CheckinQuickSheet row={quick} webUrl={WEB_URL} ondone={() => { quick = null; void load(); }} onclose={() => (quick = null)} />
