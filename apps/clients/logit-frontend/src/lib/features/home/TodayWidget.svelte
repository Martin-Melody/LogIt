<script lang="ts">
  import { roundNews, weekLine } from "@logit/core/domain/programToday";
  import { formatWeight } from "@logit/core/domain/units";
  import BlockHome from "$lib/features/blocks/BlockHome.svelte";
  import { blockNow } from "$lib/features/blocks/blocksStore";
  import { blockTitle } from "@logit/core/domain/mesocycle";
  import { get } from "svelte/store";
  import { blockLine, canRunBlock, PROGRAM_BLOCKS_THIS_APP_RUNS, UPDATE_LINE } from "@logit/core/domain/CoachProgram";
  import { authStore } from "$lib/api/authStore.svelte";
  import StreakLine from "$lib/features/goals/StreakLine.svelte";
  // Home's Today card (decision D1, design canvas "LogIt decisions D1–D3, D5, D11"): the week
  // strip, and one answer to "what now?" — today's workout with its next weights and one Start,
  // or done / rest with what's next. Replaces This week, Quick start and Today's plan, which each
  // worked it out their own way and could offer different workouts at once.
  import { goto } from "$app/navigation";
  import { Check, ChevronRight, Tag } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import { applyDayChanges } from "@logit/core/domain/dayChanges";
  import { changesFor, dayChanges } from "$lib/stores/dayChanges.store";
  import * as Card from "$lib/components/ui/card";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import WeekDaySheet from "./WeekDaySheet.svelte";
  import LighterBlockSheet from "$lib/features/lighter/LighterBlockSheet.svelte";
  import { groupLabel, lighterGroups, lighterTags, loadLighterTags, type LighterGroup } from "$lib/features/lighter/lighterBlocks";
  import { blockWeeks, lighterBlockFor } from "@logit/core/domain/trainingBlockTag";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { recentSessions } from "$lib/stores/recentSessions.store";
  import { profile } from "$lib/stores/profile.store";
  import { selectDayOverride } from "$lib/stores/todaysPlan.store";
  import { lastSyncedAt } from "$lib/sync/syncService";
  import { getSplitPlan } from "$lib/usecases/Splits/splitRotation";
  import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
  import { startEmptyWorkout, startPlannedWorkout } from "$lib/features/session/startWorkout";
  import { formatPrescription } from "$lib/features/session/planFormat";
  import { refreshWeekSessions } from "$lib/features/onboarding/weekSessions";
  import { inFirstWeek, planStartIso, firstWeekEndIso } from "$lib/features/onboarding/firstWeek";
  import { goalsStore } from "$lib/features/goals/goalsStore";
  import { loadWeeklyStreak } from "$lib/features/goals/streak";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { dayOfWeek, weekStartIso } from "@logit/core/domain/dateIso";
  import { targetForWeek } from "@logit/core/domain/weeklyStreak";
  import { planWeek, weekPlanLine, type WeekPlan } from "@logit/core/domain/weekPlan";
  import { splitDayName, sortedDays } from "@logit/core/domain/splitSchedule";
  import { todayCard, type TodayCard } from "@logit/core/domain/todayCard";
  import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
  import type { StrengthBlockData } from "@logit/core/domain/workout";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { syncRunning } from "$lib/sync/syncService";
  import ProgramEndedCard from "$lib/features/coaching/ProgramEndedCard.svelte";
  import { getAccountItem } from "$lib/data/accountStorage";
  import { endedProgram, type ProgramEnd } from "@logit/core/domain/programEnd";
  import { getWorkoutRepo, getCheckinRepo, getCoachProgramRepo } from "$lib/data/repoProvider";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { cachedCoaches, cachedReviews, coachFor } from "$lib/features/coaching/coachCache.svelte";
  import { getProgramProgress, type CoachProgram, type ProgramProgress } from "@logit/core/domain/CoachProgram";
  import { startAssignedProgram } from "$lib/usecases/coach/startAssignedProgram";
  import { asksNow, checkinRows, type CheckinRow } from "@logit/core/domain/Checkin";
  import { remindCheckins } from "$lib/features/coaching/checkinReminders";
  import type { ProgramToday } from "@logit/core/domain/programToday";
  import { weekTargets } from "@logit/core/domain/programTargets";
  import { coachedToday, startCoachedDay } from "$lib/features/coaching/coachedToday";
  import type { ProgramDay, ProgramStrength } from "@logit/core/domain/CoachProgram";

  const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // Three lines, or all of them after "and N more" (it looked tappable and did nothing: agent round 22).
  let SHOWN = $state(6);

  /** `extra`: sets after the first, shown as "+3" (the preview has them all). */
  type Line = { name: string; target: string | null; extra?: number; pct?: number };

  // Lighter blocks on now (mock-up "How hard was that?", board 6).
  void loadLighterTags();
  const activeBlocks = $derived(lighterGroups($lighterTags, Date.now()).filter((g) => g.pctNow != null));
  let editBlock = $state<LighterGroup | null>(null);
  function lighterLine(g: LighterGroup): string {
    const lifts = g.allLifts ? "every lift" : `${g.lifts.length} ${g.lifts.length === 1 ? "lift" : "lifts"}`;
    return `${groupLabel(g)} · ${lifts} at ${g.pctNow}%`;
  }
  function blockWhen(g: LighterGroup): string {
    if (g.endMs === undefined) return "Until you say you're back";
    const until = new Date(g.endMs).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    if (!g.rampToFull) return `Until ${until}`;
    const weeks = blockWeeks({ startMs: g.startMs, endMs: g.endMs });
    const week = Math.min(weeks, Math.floor((Date.now() - g.startMs) / (7 * 86_400_000)) + 1);
    return `Week ${week} of ${weeks}, building back up: full weight after ${until}`;
  }
  const todayIso = localDateIso();
  const firstWeek = inFirstWeek(todayIso);
  // A plan started Friday to Sunday: those days are a head start, and week one is the first full Monday to
  // Sunday (decision 1), so Home never says "week one" for two different weeks.
  const headStart = (() => {
    const start = planStartIso();
    return !!start && firstWeek && weekStartIso(todayIso) < weekStartIso(firstWeekEndIso(start));
  })();

  let week = $state<WeekPlan | null>(null);
  let streakWeeks = $state(0);
  let card = $state<TodayCard>({ kind: "none" });
  let lines = $state<Line[]>([]);
  let more = $state(0);
  let picking = $state(false);
  // A coach's running program leads the card (decision D2); "My own plan today" is a one-off.
  let coached = $state<import("$lib/features/coaching/coachedToday").RunningProgram | null>(null);
  // The numbers the workout will start with (programTargets), not the ones typed in week 1.
  let programTarget = $state<((b: ProgramStrength) => string | null) | null>(null);
  let waiting = $state<{ program: CoachProgram; progress: ProgramProgress } | null>(null);
  // A coach's program that just ended (decision 8): its card leads Home until something is chosen.
  let ended = $state<ProgramEnd | null>(null);
  let startingProgram = $state(false);
  async function startWaiting() {
    if (!waiting || startingProgram) return;
    startingProgram = true;
    try { await startAssignedProgram(waiting.program.id); await loadCoached(); } finally { startingProgram = false; }
  }
  let choosing = $state(false);
  let choice = $state<"program" | "plan" | "empty">("program");
  let checkin = $state<CheckinRow | null>(null);

  $effect(() => {
    const split = $activeSplit;
    const inProgress = $currentSession !== null;
    void $recentSessions;
    void $lastSyncedAt;
    card = todayCard(split ? getSplitPlan(split) : null, { inProgress });
    // Again once the finished workouts are in: they say what's already done today.
    void refreshWeekSessions()
      .then((sessions) => {
        card = todayCard(split ? getSplitPlan(split) : null, { inProgress });
        week = split?.schedule === "weekdays" ? planWeek(split, sessions, todayIso, planStartIso()) : null;
      })
      .catch(() => (week = null));
    void loadWeeklyStreak().then((s) => (streakWeeks = s.currentWeeks)).catch(() => {});
  });

  // On open, and again when the coach's programs change (the first sync after signing in brings them).
  // After every sync: check-in forms (and anything else a coach sent) come in with it, not only on a reload
  // (J12: a client signing in saw no check-in until they reloaded).
  let wasSyncing = false;
  $effect(() => {
    const now = $syncRunning;
    if (wasSyncing && !now) void loadCoached();
    wasSyncing = now;
  });

  // By content: loadCoached refreshes the store itself, which hands back a new (equal) list.
  let seenPrograms: string | null = null;
  $effect(() => {
    const key = $assignedPrograms.map((p) => `${p.id}:${p.updatedAtMs}:${p.clientStartedAtMs ?? ""}:${p.archived ? 1 : 0}`).join("|");
    if (key === seenPrograms) return;
    seenPrograms = key;
    void loadCoached();
  });

  async function loadCoached() {
    try {
      const now = Date.now();
      coached = await coachedToday(now);
      if (coached) {
        const c = coached;
        const sessions = await getWorkoutRepo().listAllSessions().catch(() => []);
        programTarget = weekTargets(c.program, c.next && c.next.atMs > now ? c.weekNumber + 1 : c.weekNumber, sessions, now, get(profile).weightUnit);
      } else programTarget = null;
      const programs = get(assignedPrograms);
      const all = await getWorkoutRepo().listAllSessions().catch(() => []);
      const end = endedProgram(programs, all, now);
      ended = end && !getAccountItem(`logit:program-end-seen:${end.program.id}`) ? end : null;
      // Its last week all done: it's over, not "week 1 of 1" until Sunday.
      if (ended && coached?.program.id === ended.program.id) { coached = null; programTarget = null; }
      // A program from a coach that hasn't started: Home offers Start (or says when it starts).
      waiting = coached ? null : (programs.map((p) => ({ program: p, progress: getProgramProgress(p, now) })).find((x) => x.progress.status === "not-started" || x.progress.status === "scheduled") ?? null);
      const [schedules, submissions] = await Promise.all([
        getCheckinRepo().listAssignedSchedules(),
        getCheckinRepo().listSubmissions(),
      ]);
      // A coach's check-in only while signed in: without a server it can't be sent, and an
      // account kept on the phone after signing out has no coach any more.
      const rows = authStore.isAuthenticated ? checkinRows(schedules, submissions, cachedReviews()).current : [];
      checkin = rows.find((r) => asksNow(r)) ?? null;
      void remindCheckins(rows);
    } catch {
      coached = null;
    }
  }

  // At the start of a line, and mid-sentence, when the coach's name isn't known yet.
  const coachName = $derived(coached && !coached.own ? (coachFor(coached.program.coachId)?.name ?? "Your coach") : "");
  /** "Alex's program", or "Your plan" for the lifter's own (docs/plan-editor.md). */
  const whose = $derived(coached?.own ? "Your plan" : `${coachName}'s program`);
  // Canvas HT1: how-tos for a new program's first week, for new lifters (or as the coach set it).
  const learning = $derived($assignedPrograms.find((p) => !p.archived && programInFirstWeek(p) && showsHowTos(p)) ?? null);
  const coachRef = $derived(coached ? (coachFor(coached.program.coachId)?.name ?? "your coach") : "");
  const coach = $derived(coached ? coachFor(coached.program.coachId) : undefined);
  const programDayName = (day: ProgramDay) => day.name?.trim() || `Day ${day.orderIndex + 1}`;
  function programLines(day: ProgramDay): Line[] {
    return [...day.blocks].sort((a, b) => a.orderIndex - b.orderIndex).slice(0, SHOWN)
      .map((b) => {
        // A lighter block on the lift: the coach's number, at that share (the workout plans it lighter).
        const pct = b.type === "strength" ? lighterBlockFor($lighterTags, { id: b.exerciseId, name: b.exerciseName }, Date.now())?.pct : undefined;
        return { name: canRunBlock(b, PROGRAM_BLOCKS_THIS_APP_RUNS) ? blockLine(b) : UPDATE_LINE, target: b.type === "strength" ? (programTarget?.(b) ?? null) : null, ...(pct ? { pct } : {}) };
      });
  }

  async function startProgramDay(day: ProgramDay) {
    if (!coached) return;
    choosing = false;
    await startCoachedDay(coached, day, coach?.coachId);
  }

  async function startChoice() {
    if (choice === "program" && coached?.next) return startProgramDay(coached.next.day);
    if (choice === "plan" && ownDay) return start(ownDay);
    choosing = false;
    await startEmptyWorkout();
  }

  // The day the card shows exercises for: today's, else the next one.
  const startDay = $derived(card.kind === "start" ? card.day : null);
  const nextDay = $derived(card.kind === "done" || card.kind === "rest" ? (card.next?.day ?? null) : null);
  const shownDay = $derived<SplitDay | null>(startDay ?? nextDay);
  // The client's own plan for today (beside a coach's program): its workout for today, else its next one.
  const ownDay = $derived(startDay ?? nextDay);

  $effect(() => {
    const day = shownDay;
    const unit = $profile.weightUnit;
    void SHOWN;
    void $dayChanges;
    void $lighterTags;
    lines = [];
    more = 0;
    if (!day) return;
    // With this workout's changes from the preview.
    const blocks = [...applyDayChanges(day, changesFor(day.id)).blocks].sort((a, b) => a.orderIndex - b.orderIndex);
    more = Math.max(0, blocks.length - SHOWN);
    // Names straight away; the next weights once the plan is worked out.
    lines = blocks.slice(0, SHOWN).map((b) => ({ name: blockName(b), target: null }));
    const nextIso = card.kind === "done" || card.kind === "rest" ? card.next?.dateIso : undefined;
    void planSplitDay(day, { splitId: $activeSplit?.id, ...(nextIso ? { atMs: new Date(`${nextIso}T12:00:00`).getTime() } : {}) }).then((plan) => {
      if (shownDay !== day) return;
      lines = [...plan.session.blocks]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .slice(0, SHOWN)
        .map((b) => {
          if (b.type !== "strength") return { name: blockName(b), target: null };
          const planned = plan.suggestions[b.id];
          // Today's effort from the preview: the lighter weights the workout will start with.
          const lighter = (b.data as StrengthBlockData).sets.filter((x) => x.setType !== "warmup" && x.lighter && x.target);
          const s = planned && lighter.length ? { ...planned, sets: lighter.map((x) => ({ ...x.target!, setType: x.setType })) } : planned;
          // The first set, worded as Today's plan and the workout word it (concept audit #5), and how many
          // more: every set ran off the card (weighted dips, 3 Dec); the preview shows them all.
          // One weight ("40 kg × 6 / 6 / 6") or none yet ("3 sets × 8–12 reps") is already short, so it stays whole.
          const short = !!s && new Set(s.sets.map((x) => x.weight)).size > 1;
          const target = !s?.sets.length ? null : formatPrescription(short ? s.sets.slice(0, 1) : s.sets, unit, !!s.bodyweightLoad);
          const pct = lighter.find((x) => x.lighter?.tagId)?.lighter?.pct;
          return { name: (b.data as StrengthBlockData).exerciseName, target, extra: short ? s!.sets.length - 1 : 0, ...(pct ? { pct } : {}) };
        });
    }).catch(() => {});
  });

  function blockName(b: { type: string; exerciseName?: string; activityName?: string; drillName?: string; data?: unknown }): string {
    const d = (b.data ?? b) as { exerciseName?: string; activityName?: string; drillName?: string };
    return d.exerciseName ?? d.activityName ?? d.drillName ?? "Exercise";
  }

  const split = $derived($activeSplit);
  // B1: the block's name and week lead the week strip's line.
  const blockPrefix = $derived($blockNow && $blockNow.status === "running" && $blockNow.block.plan.kind === "split" && split && $blockNow.block.plan.splitId === split.id
    ? `${blockTitle($blockNow.block, split.name)} · week ${$blockNow.number} of ${$blockNow.of} · ` : "");
  const name = (day: SplitDay) => (split ? splitDayName(split, day) : day.name ?? "Workout");
  const target = $derived(targetForWeek(weekStartIso(todayIso), $goalsStore.streak.targetHistory, $goalsStore.streak.weeklyTarget));
  const todaySlot = $derived(week?.slots.find((s) => s.dateIso === todayIso) ?? null);
  // Week one, a plan from onboarding started midweek: only what fits is asked for.
  const goal = $derived(firstWeek && week ? Math.min(target, week.onSchedule || target) : target);
  const workoutDays = $derived(split ? sortedDays(split).filter((d) => !d.rest) : []);

  function when(iso: string): string {
    const diff = Math.round((Date.parse(`${iso}T12:00:00`) - Date.parse(`${todayIso}T12:00:00`)) / 86_400_000);
    return diff === 1 ? "tomorrow" : diff < 7 ? WEEKDAYS[dayOfWeek(iso)]! : new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  }

  // A day tapped on the week strip (mock-up A2), or the card's exercises (the preview, 3 Dec).
  let openSlot = $state<WeekPlan["slots"][number] | null>(null);
  function openPreview() {
    const day = shownDay;
    if (!day) return;
    const dateIso = startDay ? todayIso : card.kind === "done" || card.kind === "rest" ? (card.next?.dateIso ?? todayIso) : todayIso;
    openSlot = week?.slots.find((x) => x.dateIso === dateIso && x.dayId === day.id)
      ?? { dateIso, weekday: dayOfWeek(dateIso), dayId: day.id, dayName: name(day), state: dateIso === todayIso ? "today" : "planned" };
  }
  const openDay = $derived(openSlot?.dayId && split ? (split.days.find((d) => d.id === openSlot!.dayId) ?? null) : null);
  const openSessionId = $derived(
    openSlot?.state === "done" ? ($recentSessions.find((x) => x.endedAtMs && localDateIso(new Date(x.startedAtMs)) === openSlot!.dateIso)?.id ?? null) : null,
  );

  async function start(day: SplitDay) {
    if (!split) return;
    picking = false;
    selectDayOverride(split.id, day.id);
    await startPlannedWorkout();
  }
  // Days since the last finished workout, when it's been long enough for a lighter start (BREAK_DAYS), and
  // nothing's been done since.
  const awayDays = $derived.by(() => {
    const last = $recentSessions.filter((x) => x.endedAtMs).map((x) => x.startedAtMs).sort((a, b) => b - a)[0];
    if (!last) return null;
    const days = Math.floor((Date.now() - last) / 86_400_000);
    return days >= BREAK_DAYS ? days : null;
  });
  import { BREAK_DAYS } from "@logit/core/usecases/progression/getSuggestion";
  import BeforeFirstSession from "$lib/features/howto/BeforeFirstSession.svelte";
  import { inFirstWeek as programInFirstWeek, showsHowTos } from "$lib/features/howto/howtos";
</script>

<Card.Root class="w-full">
  <Card.Content class="flex flex-col gap-4 pt-1">
    <!-- The lifter's own block: this week's type, a break, a coach's program, an easier week (B1, B2, B8, B9, B47, B58, B60). -->
    <BlockHome coached={(!!coached && !coached.own) || !!ended} coachName={coachName || "your coach"} split={split ?? null} sessions={$recentSessions} />
    {#if awayDays != null && !coached && !($blockNow && $blockNow.status === "paused")}
      <!-- Back after a break (call 3): said here as well as on each exercise, before they start. -->
      <p class="rounded-lg bg-muted px-3 py-2 text-[13px]">Welcome back. It's been {awayDays >= 14 ? `${Math.round(awayDays / 7)} weeks` : `${awayDays} days`}, so today starts about 10% lighter.</p>
    {/if}
    <!-- The client's own split's week, only while their own plan leads. -->
    {#if week && week.planned > 0 && !coached}
      <div class="flex flex-col gap-2.5">
        <div class="flex items-center justify-between gap-3">
          {#if streakWeeks > 0}
            <span class="text-[13px] text-muted-foreground tabular-nums">{blockPrefix ? `${blockPrefix}${week.done} of ${goal} done` : `This week · ${week.done} of ${goal}`}</span>
            <StreakLine weeks={streakWeeks} />
          {:else}
            <!-- Never "0-week streak" (bug hunt 3.14): the week so far instead. -->
            <span class="text-[13px] text-muted-foreground tabular-nums">{blockPrefix && !headStart ? `${blockPrefix}${week.done} of ${goal} done` : headStart ? `Head start · ${week.done} ${week.done === 1 ? "workout" : "workouts"}` : `${firstWeek ? "Week one" : "This week"} · ${week.done} of ${goal}`}</span>
          {/if}
        </div>
        <div class="-mx-1 flex justify-between" role="group" aria-label="This week">
          {#each week.slots as slot (slot.dateIso)}
            <button type="button" class="flex w-10 flex-col items-center gap-1 py-0.5" aria-label="{WEEKDAYS[slot.weekday]}: {slot.state === 'rest' ? 'rest' : `${slot.dayName ?? 'workout'}, ${slot.state}`}" onclick={() => (openSlot = slot)}>
              <span class="text-[11px] {slot.dateIso === todayIso ? 'font-semibold text-foreground' : 'text-muted-foreground'}">{LETTERS[slot.weekday]}</span>
              {#if slot.state === "done"}
                <span class="flex size-[26px] items-center justify-center rounded-full bg-success text-background"><Check class="size-3.5" strokeWidth={3} /></span>
              {:else if slot.state === "today"}
                <span class="size-[26px] rounded-full ring-2 ring-inset ring-foreground"></span>
              {:else if slot.state === "planned"}
                <span class="size-[26px] rounded-full bg-muted"></span>
              {:else}
                <span class="flex size-[26px] items-center justify-center"><span class="size-1 rounded-full bg-muted-foreground/40"></span></span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#if checkin && card.kind !== "continue"}
      <div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3.5 py-3">
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="text-[15px] font-semibold">{checkin.schedule.name}</span>
          <span class="text-[13px] text-muted-foreground">{checkin.state === "late" ? "Late" : checkin.state === "draft" ? "Draft saved" : "Due"}{checkin.dueMs ? ` · ${new Date(checkin.dueMs).toLocaleDateString(undefined, { weekday: "long" })}` : ""}</span>
        </div>
        <button type="button" class="h-11 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => goto(`/checkins/${checkin!.schedule.id}`)}>Fill in</button>
      </div>
    {/if}

    {#if learning && card.kind !== "continue" && !ended}
      <BeforeFirstSession program={learning} coachName={coachFor(learning.coachId)?.name ?? "your coach"} />
    {/if}
    {#if waiting && waiting.progress.status === "scheduled" && split && card.kind !== "continue" && !coached}
      <div class="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3.5 py-3">
        <span class="text-[13px]">{coachFor(waiting.program.coachId)?.name ?? "Your coach"}'s {waiting.program.name} starts {new Date(waiting.progress.status === "scheduled" ? waiting.progress.startsAtMs : Date.now()).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}</span>
        <button type="button" class="h-11 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => goto(`/programs/${waiting!.program.id}`)}>See it</button>
      </div>
    {/if}
    <!-- Lighter blocks on now (mock-up "How hard was that?", boards 6–7), whatever the card says. -->
    {#if card.kind !== "continue"}{@render lighterBanner()}{/if}
    {#if ended && card.kind !== "continue"}
      <ProgramEndedCard end={ended} onchosen={() => { ended = null; void loadCoached(); }} />
    {:else if coached && card.kind !== "continue" && (coached.next || coached.doneToday.length)}
      {@const day = coached.doneToday.length ? null : coached.next?.day}
      {#if day && coached.next && coached.next.atMs <= Date.now()}
        <div class="flex flex-col gap-1.5">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-2xl font-bold tracking-tight">{programDayName(day)}</h2>
            <span class="shrink-0 text-[13px] text-muted-foreground">Today</span>
          </div>
          <p class="text-[13px] text-muted-foreground">{whose} · {coached.program.name} · {weekLine(coached)}{coached.stretch ? ` · ${coached.stretch}` : ""} · {coached.doneThisWeek} of {coached.daysThisWeek} this week</p>
          {#if coached.weekType}
            <p class="flex items-center gap-2 text-[13px]"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {coached.weekType.type.kind === 'deload' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{coached.weekType.label}</span><span>{coached.weekType.text}.</span></p>
          {/if}
          {#if roundNews(coached, (w) => formatWeight(w, $profile.weightUnit))}
            <p class="rounded-lg bg-info/10 px-2.5 py-2 text-[13px] text-info">New round: your max went up, as the plan says. {roundNews(coached, (w) => formatWeight(w, $profile.weightUnit))}.</p>
          {/if}
        </div>
        {@render exerciseList(programLines(day), Math.max(0, day.blocks.length - SHOWN))}
        <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startProgramDay(day)}>Start {programDayName(day)}</button>
        <div class="flex gap-2">
          <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => { choice = split ? "plan" : "empty"; choosing = true; }}>{split && !coached.own ? "My own plan today" : "Something else"}</button>
          {#if coach}
            <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(`/messages/${coach.relationshipId}`)}>Message {coach.name.split(" ")[0]}</button>
          {/if}
        </div>
      {:else}
        <div class="flex flex-col gap-1.5">
          {#if coached.doneToday.length}
            <div class="flex items-center gap-2.5">
              <span class="flex size-7 items-center justify-center rounded-full bg-success/15 text-success"><Check class="size-4" strokeWidth={2.6} /></span>
              <h2 class="text-xl font-bold tracking-tight">{coached.doneToday.map(programDayName).join(" and ")} done</h2>
            </div>
          {:else}
            <h2 class="text-xl font-bold tracking-tight">This week's done</h2>
          {/if}
          <p class="text-[13px] text-muted-foreground">{whose} · {weekLine(coached)}{coached.stretch ? ` · ${coached.stretch}` : ""}</p>
          {#if coached.weekType}
            <!-- Week types (canvas PB9): the week's type once, with what it means. -->
            <p class="flex items-center gap-2 text-[13px]"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {coached.weekType.type.kind === 'deload' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{coached.weekType.label}</span><span>{coached.weekType.text}.</span></p>
          {/if}
        </div>
        {#if coached.next}
          <div class="flex flex-col gap-2.5 border-t border-border pt-3.5">
            <div class="flex items-baseline justify-between gap-3">
              <h3 class="text-base font-semibold">{programDayName(coached.next.day)}</h3>
              <span class="shrink-0 text-[13px] text-muted-foreground">Next{coached.next.atMs > Date.now() ? ` · ${when(localDateIso(new Date(coached.next.atMs)))}` : ""}</span>
            </div>
            {@render exerciseList(programLines(coached.next.day), Math.max(0, coached.next.day.blocks.length - SHOWN))}
          </div>
        {/if}
        <div class="flex gap-2">
          {#if coached.next}
            <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => void startProgramDay(coached!.next!.day)}>Train anyway</button>
          {/if}
          <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        </div>
      {/if}
    {:else if waiting && card.kind !== "continue" && !(waiting.progress.status === "scheduled" && split)}
      <!-- A coach's program waiting for Start (or its date): it leads Home, not "No plan yet". With its own
           start date and a plan of their own meanwhile (decision 8), the plan keeps Home until then (J13). -->
      {@const wc = coachFor(waiting.program.coachId)?.name ?? "Your coach"}
      <div class="flex flex-col gap-1.5">
        <h2 class="text-2xl font-bold tracking-tight">{waiting.program.name}</h2>
        <p class="text-[13px] text-muted-foreground">From {wc} · {waiting.program.weeks.length} {waiting.program.weeks.length === 1 ? "week" : "weeks"}{waiting.progress.status === "scheduled" ? ` · starts ${new Date(waiting.progress.startsAtMs).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}` : ""}</p>
      </div>
      {#if waiting.progress.status === "not-started"}
        <button type="button" disabled={startingProgram} class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-60" onclick={() => void startWaiting()}>Start the program</button>
        <p class="text-xs text-muted-foreground">Today becomes week 1, day 1.</p>
      {/if}
      <div class="flex gap-2">
        <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(`/programs/${waiting!.program.id}`)}>See the program</button>
        <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
      </div>
    {:else if card.kind === "continue"}
      <div class="flex flex-col gap-3">
        <h2 class="text-xl font-bold tracking-tight">Workout in progress</h2>
        <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => goto("/session/current")}>Continue workout</button>
      </div>
    {:else if card.kind === "start"}
      <div class="flex flex-col gap-1.5">
        <div class="flex items-baseline justify-between gap-3">
          <h2 class="text-2xl font-bold tracking-tight">{name(card.day)}</h2>
          <span class="shrink-0 text-[13px] text-muted-foreground">Today</span>
        </div>
        {#if todaySlot?.movedFromWeekday !== undefined && week}
          <p class="text-[13px] text-muted-foreground">{weekPlanLine(week, dayOfWeek(todayIso), target)}</p>
        {:else if split && split.schedule !== "weekdays"}
          <p class="text-[13px] text-muted-foreground">Next in your rotation</p>
        {/if}
        <BlockHome part="tag" split={split ?? null} sessions={$recentSessions} />
      </div>
      {@render exercises()}
      <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => startDay && void start(startDay)}>
        Start {name(card.day)}
      </button>
      <div class="flex gap-2">
        {#if workoutDays.length > 1}
          <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => (picking = true)}>Another day</button>
        {/if}
        <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
      </div>
    {:else if card.kind === "done" || card.kind === "rest"}
      <div class="flex flex-col gap-1.5">
        {#if card.kind === "done"}
          <div class="flex items-center gap-2.5">
            <span class="flex size-7 items-center justify-center rounded-full bg-success/15 text-success"><Check class="size-4" strokeWidth={2.6} /></span>
            <h2 class="text-xl font-bold tracking-tight">{card.done.map(name).join(" and ")} done</h2>
          </div>
        {:else}
          <h2 class="text-xl font-bold tracking-tight">Rest day</h2>
        {/if}
        <BlockHome part="tag" split={split ?? null} sessions={$recentSessions} />
      </div>
      {#if card.next}
        <div class="flex flex-col gap-2.5 border-t border-border pt-3.5">
          <div class="flex items-baseline justify-between gap-3">
            <h3 class="text-base font-semibold">{name(card.next.day)}</h3>
            <span class="shrink-0 text-[13px] text-muted-foreground">Next · {when(card.next.dateIso)}</span>
          </div>
          {@render exercises()}
        </div>
      {/if}
      <div class="flex gap-2">
        {#if card.next}
          <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => nextDay && void start(nextDay)}>Train anyway</button>
        {/if}
        <button type="button" class="h-11 flex-1 rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
      </div>
    {:else}
      {@const myCoach = !split && authStore.isAuthenticated ? cachedCoaches()[0] : undefined}
      <div class="flex flex-col gap-3">
        <h2 class="text-xl font-bold tracking-tight">Today</h2>
        <!-- Coached, no program yet: say so, rather than send them off to pick a plan. -->
        <p class="text-sm text-muted-foreground">{split ? "Nothing planned in your split yet." : myCoach ? `${myCoach.name} is putting your program together. It shows here when it's sent; log a workout as you go until then.` : "No plan yet. Log a workout as you go, or pick a plan."}</p>
        <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        {#if !myCoach}
          <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(split ? `/splits/${split.id}` : "/splits")}>{split ? "Edit your split" : "Pick a plan"}</button>
        {/if}
      </div>
    {/if}
  </Card.Content>
</Card.Root>

<LighterBlockSheet open={!!editBlock} onOpenChange={(v) => { if (!v) editBlock = null; }} group={editBlock} />

<WeekDaySheet slot={openSlot} day={openDay} dayName={openDay ? name(openDay) : (openSlot?.dayName ?? null)} sessionId={openSessionId}
  isToday={openSlot?.dateIso === todayIso} onStart={(d) => void start(d)} onClose={() => (openSlot = null)} />

{#snippet lighterBanner()}
  {#each activeBlocks as g (g.id)}
    <div class="flex items-center gap-2.5 rounded-xl border border-sky-300/60 bg-sky-50 px-3 py-2 dark:border-sky-800 dark:bg-sky-950/40" transition:slide={{ duration: 180 }}>
      <Tag class="size-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-sm font-medium">{lighterLine(g)}</span>
        <span class="truncate text-xs text-muted-foreground">{g.setBy ? `From your coach, ${g.setBy.name} · ` : ""}{blockWhen(g)}</span>
      </span>
      <button type="button" class="h-9 shrink-0 rounded-[10px] border border-input px-3 text-[13px] font-medium" onclick={() => (editBlock = g)}>{g.setBy ? "View" : "Edit"}</button>
    </div>
  {/each}
{/snippet}

{#snippet exercises()}
  {#if shownDay && lines.length}
    <!-- The whole list opens the day's preview: every set, Why?, and changes before it starts (3 Dec). -->
    <button type="button" class="flex flex-col gap-2.5 rounded-[14px] border border-border bg-muted/30 p-3.5 text-left transition-colors active:bg-muted/70"
      aria-label="See every set of {name(shownDay)}" onclick={openPreview}>
      {@render exerciseRows(lines)}
      <span class="flex items-center gap-1 text-[13px] text-muted-foreground">See every set <ChevronRight class="size-3.5" aria-hidden="true" /></span>
    </button>
  {:else}
    {@render exerciseList(lines, more)}
  {/if}
{/snippet}

{#snippet exerciseRows(lines: Line[])}
  <ul class="flex w-full flex-col gap-2.5 text-[15px]">
    {#each lines as line, i (i)}
      <li class="flex items-baseline justify-between gap-3">
        <span class="min-w-0 truncate">{line.name}</span>
        {#if line.pct}<span class="ml-auto shrink-0 rounded-md border border-sky-300/70 px-1.5 text-xs text-sky-700 dark:border-sky-800 dark:text-sky-300">{line.pct}%</span>{/if}
        {#if line.target}<span class="shrink-0 font-semibold tabular-nums text-sky-700 dark:text-sky-300">{line.target}{#if line.extra}<span class="ml-1 font-medium text-muted-foreground">+{line.extra}</span>{/if}</span>{/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet exerciseList(lines: Line[], more: number)}
  {#if lines.length}
    <ul class="flex flex-col gap-2.5 text-[15px]">
      {#each lines as line, i (i)}
        <!-- A plan too long to share the row (weighted dips: BW+17.5 kg × 5 · …) wraps under the name. -->
        <li class="flex flex-wrap items-baseline justify-between gap-x-3">
          <span class="min-w-0 truncate">{line.name}</span>
          {#if line.target}<span class="ml-auto min-w-0 truncate font-semibold tabular-nums text-sky-700 dark:text-sky-300">{#if line.pct}<span class="mr-1 font-medium">{line.pct}% of</span>{/if}{line.target}</span>{/if}
        </li>
      {/each}
      {#if more > 0}<li><button type="button" class="-my-2 min-h-11 text-[13px] text-muted-foreground" onclick={() => (SHOWN = 99)}>and {more} more</button></li>{/if}
    </ul>
  {/if}
{/snippet}

{#if picking && split}
  <BottomSheet label="Another day" onclose={() => (picking = false)}>
    <h2 class="px-5 pb-2 text-lg font-bold">Train another day</h2>
    <div class="flex flex-col pb-4">
      {#each workoutDays as day (day.id)}
        <button type="button" class="flex min-h-14 items-center justify-between gap-3 border-t border-border px-5 text-left" onclick={() => void start(day)}>
          <span class="font-medium">{name(day)}</span>
          <span class="text-xs text-muted-foreground">{day.blocks.length} exercise{day.blocks.length === 1 ? "" : "s"}</span>
        </button>
      {/each}
    </div>
  </BottomSheet>
{/if}

{#if choosing && coached?.next}
  <BottomSheet label="What are you training today?" onclose={() => (choosing = false)}>
    <h2 class="px-5 pb-1 text-lg font-bold">What are you training today?</h2>
    <p class="px-5 pb-3 text-sm text-muted-foreground">Just for today. {coachRef === "your coach" ? "Your coach" : coachRef}'s program carries on where it left off next time.</p>
    <div class="flex flex-col gap-2 px-4" role="radiogroup" aria-label="Today's workout">
      {#each [
        { id: "program", title: programDayName(coached.next.day), detail: `${whose} · week ${coached.weekNumber}` },
        ...(split && ownDay ? [{ id: "plan", title: name(ownDay), detail: `My plan · ${split.name}` }] : []),
        { id: "empty", title: "Empty workout", detail: "Add exercises as you go" },
      ] as opt (opt.id)}
        <button type="button" role="radio" aria-checked={choice === opt.id}
          class="flex min-h-16 items-center gap-3 rounded-xl border px-3.5 py-3 text-left {choice === opt.id ? 'border-foreground bg-muted' : 'border-border'}"
          onclick={() => (choice = opt.id as typeof choice)}>
          <span class="size-5 shrink-0 rounded-full {choice === opt.id ? 'ring-[6px] ring-inset ring-foreground' : 'ring-2 ring-inset ring-muted-foreground'}"></span>
          <span class="flex flex-col"><span class="text-[15px] font-semibold">{opt.title}</span><span class="text-[13px] text-muted-foreground">{opt.detail}</span></span>
        </button>
      {/each}
    </div>
    <p class="px-5 pt-3 text-[13px] text-muted-foreground">If you share workouts with {coachRef}, they see this one too. Your own plan leads Home again when the program ends{coached.endsAtMs ? ` on ${new Date(coached.endsAtMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}.</p>
    <div class="px-4 pb-5 pt-3">
      <button type="button" class="h-[52px] w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startChoice()}>
        Start {choice === "program" ? programDayName(coached.next.day) : choice === "plan" && ownDay ? name(ownDay) : "an empty workout"}
      </button>
    </div>
  </BottomSheet>
{/if}
