<script lang="ts">
  import { roundNews, weekLine } from "@logit/core/domain/programToday";
  import { formatWeight } from "@logit/core/domain/units";
  import BlockHome from "$lib/features/blocks/BlockHome.svelte";
  import { blockNow } from "$lib/features/blocks/blocksStore";
  import { blockTitle } from "@logit/core/domain/mesocycle";
  import { get } from "svelte/store";
  import { untrack } from "svelte";
  import { blockLine, canRunBlock, PROGRAM_BLOCKS_THIS_APP_RUNS, UPDATE_LINE } from "@logit/core/domain/CoachProgram";
  import { authStore } from "$lib/api/authStore.svelte";
  import StreakLine from "$lib/features/goals/StreakLine.svelte";
  // Home's Today card (decision D1, design canvas "LogIt decisions D1–D3, D5, D11"): the week
  // strip, and one answer to "what now?" — today's workout with its next weights and one Start,
  // or done / rest with what's next. Replaces This week, Quick start and Today's plan, which each
  // worked it out their own way and could offer different workouts at once.
  import { goto } from "$app/navigation";
  import { Check, ChevronLeft, ChevronRight, Tag } from "lucide-svelte";
  import { fly, slide } from "svelte/transition";
  import { cubicOut } from "svelte/easing";
  import { dayChanges } from "$lib/stores/dayChanges.store";
  import * as Card from "$lib/components/ui/card";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import WeekDaySheet from "./WeekDaySheet.svelte";
  import { Button } from "$lib/components/ui/button";
  import StartPlanSheet from "$lib/features/plans/StartPlanSheet.svelte";
  import LighterBlockSheet from "$lib/features/lighter/LighterBlockSheet.svelte";
  import { groupLabel, lighterGroups, lighterTags, loadLighterTags, type LighterGroup } from "$lib/features/lighter/lighterBlocks";
  import { blockWeeks, lighterBlockFor } from "@logit/core/domain/trainingBlockTag";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { recentSessions } from "$lib/stores/recentSessions.store";
  import { profile } from "$lib/stores/profile.store";
  import { selectDayOverride } from "$lib/stores/todaysPlan.store";
  import { lastSyncedAt } from "$lib/sync/syncService";
  import { getSplitPlan, getSplitTimeline } from "$lib/usecases/Splits/splitRotation";
  import { saveSplit } from "$lib/usecases/Splits/saveSplit";
  import { toast } from "$lib/components/ui/sonner/index";
  import { tagClass } from "$lib/components/ui/choice";
  import { startEmptyWorkout, startPlannedWorkout } from "$lib/features/session/startWorkout";
  import { refreshWeekSessions, weekSessions } from "$lib/features/onboarding/weekSessions";
  import { inFirstWeek, planStartIso, firstWeekEndIso } from "$lib/features/onboarding/firstWeek";
  import { goalsStore } from "$lib/features/goals/goalsStore";
  import { loadWeeklyStreak } from "$lib/features/goals/streak";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { addDays, dayOfWeek, weekStartIso } from "@logit/core/domain/dateIso";
  import { targetForWeek } from "@logit/core/domain/weeklyStreak";
  import { slotEntries, workoutSlots, type WeekPlan, type WeekSlot } from "@logit/core/domain/weekPlan";
  import { homeWeek, moveDayInWeek, splitDayName, sortedDays, type TimelineEntry } from "@logit/core/domain/splitSchedule";
  import { touchSplit, type WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import { programDayDate } from "@logit/core/domain/programToday";
  import { freeDatesForMove, moveOfDay, weekdayOfDay } from "@logit/core/domain/programWeekMoves";
  import { moveAssignedProgramDay } from "$lib/usecases/coach/moveAssignedProgramDay";
  import { todayCard, type TodayCard } from "@logit/core/domain/todayCard";
  import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { syncRunning } from "$lib/sync/syncService";
  import ProgramEndedCard from "$lib/features/coaching/ProgramEndedCard.svelte";
  import { getAccountItem } from "$lib/data/accountStorage";
  import { endedProgram, type ProgramEnd } from "@logit/core/domain/programEnd";
  import { getWorkoutRepo, getCheckinRepo, getCoachProgramRepo, getPlanRepo } from "$lib/data/repoProvider";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { cachedCoaches, cachedReviews, coachFor } from "$lib/features/coaching/coachCache.svelte";
  import { getProgramProgress, type CoachProgram, type ProgramProgress } from "@logit/core/domain/CoachProgram";
  import { startAssignedProgram } from "$lib/usecases/coach/startAssignedProgram";
  import { asksNow, checkinRows, type CheckinRow } from "@logit/core/domain/Checkin";
  import { remindCheckins } from "$lib/features/coaching/checkinReminders";
  import type { ProgramToday } from "@logit/core/domain/programToday";
  import { weekTargets } from "@logit/core/domain/programTargets";
  import { coachedToday, startCoachedDay } from "$lib/features/coaching/coachedToday";
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import { blockName, planTodayLines, todayLinesFor, type TodayLine } from "./todayLines";
  import type { ProgramDay, ProgramStrength } from "@logit/core/domain/CoachProgram";

  const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // Three lines, or all of them after "and N more" (it looked tappable and did nothing: agent round 22).
  let SHOWN = $state(6);

  /** `extra`: sets after the first, shown as "+3" (the preview has them all). */
  type Line = TodayLine;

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

  // What the card showed last time, straight away (no flash of empty weights on every visit); kept below.
  type Shown = {
    week: WeekPlan | null; streakWeeks: number; missed?: WeekSlot[];
    coached: import("$lib/features/coaching/coachedToday").RunningProgram | null;
    programTarget: ((b: ProgramStrength) => string | null) | null;
    waiting: { program: CoachProgram; progress: ProgramProgress; own?: boolean } | null;
    ended: ProgramEnd | null; checkin: CheckinRow | null;
  };
  const was = lastShown<Shown>("logit:shown:today");
  let week = $state<WeekPlan | null>(was?.week ?? null);
  // Workouts missed earlier this week (call A, board A1): asked about one at a time, oldest first, not silently
  // swapped in. Until they choose, Home shows the week as if they were skipped (homeWeek).
  let missedAll = $state<WeekSlot[]>(Array.isArray(was?.missed) && was.missed[0]?.dateIso === localDateIso() ? was.missed : []);
  const missed = $derived(missedAll[0] ?? null);
  let nextWeek = $state<WeekPlan | null>(null);
  let showNext = $state(false);
  /** "N of M": what this week holds as now planned (homeWeek), in every week. */
  let weekCount = $state<number | null>(null);
  let upcoming = $state<TimelineEntry[]>([]);
  let streakWeeks = $state(was?.streakWeeks ?? 0);
  let card = $state<TodayCard>({ kind: "none" });
  let lines = $state<Line[]>([]);
  let more = $state(0);
  let picking = $state(false);
  // A coach's running program leads the card (decision D2); "My own plan today" is a one-off.
  let coached = $state<import("$lib/features/coaching/coachedToday").RunningProgram | null>(was?.coached ?? null);
  // The numbers the workout will start with (programTargets), not the ones typed in week 1.
  let programTarget = $state<((b: ProgramStrength) => string | null) | null>(was?.programTarget ?? null);
  let waiting = $state<{ program: CoachProgram; progress: ProgramProgress; own?: boolean } | null>(was?.waiting ?? null);
  // A coach's program that just ended (decision 8): its card leads Home until something is chosen.
  let ended = $state<ProgramEnd | null>(was?.ended ?? null);
  let startingProgram = $state(false);
  // Its first day is picked first (call A, board A4).
  let pickingStart = $state(false);
  async function startWaiting(startMs: number) {
    if (!waiting || startingProgram) return;
    startingProgram = true;
    try { await startAssignedProgram(waiting.program.id, startMs); await loadCoached(); } finally { startingProgram = false; }
  }
  let choosing = $state(false);
  let choice = $state<"program" | "plan" | "empty">("program");
  let checkin = $state<CheckinRow | null>(was?.checkin ?? null);
  $effect(() => void keepShown<Shown>("logit:shown:today", { week, streakWeeks, missed: missedAll, coached, programTarget, waiting, ended, checkin }));

  /** The split as today's card reads it before the workouts are in: the missed ones shown last time left out. */
  const asShown = (split: WorkoutSplit) => missedAll.reduce((s, m) => (m.dayId ? moveDayInWeek(s, m.dayId, weekStartIso(todayIso), null) : s), split);
  function lay(split: WorkoutSplit | null, inProgress: boolean, sessions: Parameters<typeof homeWeek>[1] | null) {
    const all = sessions ?? (weekSessions().length ? weekSessions() : null);
    if (all && split?.schedule === "weekdays" && split.days.some((d) => !d.rest && d.weekday != null)) {
      // One answer for the strip (both weeks), the Missed box, today / Next / Then and the day sheet (round 30, Nina).
      const hw = homeWeek(split, all, todayIso, planStartIso());
      ({ week, nextWeek } = hw);
      missedAll = hw.missed;
      weekCount = hw.of;
      card = todayCard(hw.plan, { inProgress });
      upcoming = hw.upcoming.slice(0, 3);
      return;
    }
    if (sessions) {
      week = nextWeek = weekCount = null;
      missedAll = [];
    }
    const shownSplit = split ? asShown(split) : null;
    card = todayCard(shownSplit ? getSplitPlan(shownSplit) : null, { inProgress });
    upcoming = shownSplit ? getSplitTimeline(shownSplit).filter((e) => e.day && !e.done && e.dateIso > todayIso).slice(0, 3) : [];
  }

  $effect(() => {
    const split = $activeSplit;
    const inProgress = $currentSession !== null;
    void $recentSessions;
    void $lastSyncedAt;
    // Untracked: lay() reads and sets `missedAll`, which would run this again for ever.
    untrack(() => lay(split, inProgress, null));
    // Again once the finished workouts are in: they say what's already done today.
    void refreshWeekSessions()
      .then((sessions) => lay(split, inProgress, sessions))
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
    const key = $assignedPrograms.map((p) => `${p.id}:${p.updatedAtMs}:${p.clientStartedAtMs ?? ""}:${JSON.stringify(p.clientWeekMoves ?? "")}:${p.archived ? 1 : 0}`).join("|");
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
      const progressOf = (p: CoachProgram) => ({ program: p, progress: getProgramProgress(p, now) });
      waiting = coached ? null : (programs.map(progressOf).find((x) => x.progress.status === "not-started" || x.progress.status === "scheduled") ?? null);
      // Their own plan with a start date ahead is named too ("Strength base starts Mon 21 Dec"), not only on the plan's page.
      if (!coached && !waiting) {
        const own = (await getPlanRepo().listAll().catch(() => [])).filter((p) => !p.deletedAtMs && !p.archived).map(progressOf).find((x) => x.progress.status === "scheduled");
        waiting = own ? { ...own, own: true } : null;
      }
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
    more = 0;
    if (!day) {
      lines = [];
      return;
    }
    const nextIso = card.kind === "done" || card.kind === "rest" ? card.next?.dateIso : undefined;
    // With this workout's changes from the preview.
    const { blocks, key } = todayLinesFor(day, nextIso ?? todayIso, unit, SHOWN);
    more = Math.max(0, blocks.length - SHOWN);
    // The weights this card showed last time for this same day (often worked out in the background
    // after the last workout), else names straight away; the next weights replace them once planned.
    lines = lastShown<Line[]>(key) ?? blocks.slice(0, SHOWN).map((b) => ({ name: blockName(b), target: null }));
    void planTodayLines(day, { splitId: $activeSplit?.id, dateIso: nextIso ?? todayIso, next: !!nextIso, unit, shown: SHOWN }).then((l) => {
      if (shownDay === day) lines = l;
    }).catch(() => {});
  });


  const split = $derived($activeSplit);
  // B1: the block's name and week, on the row above the week's count.
  const blockRow = $derived($blockNow && $blockNow.status === "running" && $blockNow.block.plan.kind === "split" && split && $blockNow.block.plan.splitId === split.id
    // A "when I need it" block has no planned length: "week 2", not "week 2 of 6" (round 30, Marcus and Tyler).
    ? { title: blockTitle($blockNow.block, split.name), week: `week ${$blockNow.number}${$blockNow.block.planner?.prefs?.deload === "when-needed" ? "" : ` of ${$blockNow.of}`}` } : null);
  const name = (day: SplitDay) => (split ? splitDayName(split, day) : day.name ?? "Workout");
  const target = $derived(targetForWeek(weekStartIso(todayIso), $goalsStore.streak.targetHistory, $goalsStore.streak.weeklyTarget));
  // The workouts this week holds as now planned: done, still due, and a missed one not answered yet (round 30, Nora:
  // "2 of 2" with C still due). The streak's own target is on Goals.
  const goal = $derived(weekCount ?? target);
  const workoutDays = $derived(split ? sortedDays(split).filter((d) => !d.rest) : []);

  function when(iso: string): string {
    const diff = Math.round((Date.parse(`${iso}T12:00:00`) - Date.parse(`${todayIso}T12:00:00`)) / 86_400_000);
    return diff === 1 ? "tomorrow" : diff < 7 ? WEEKDAYS[dayOfWeek(iso)]! : new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  }

  const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const msIso = (ms: number) => localDateIso(new Date(ms));

  // This week's strip or next week's (call A, boards A1 and A2): the button, or a sideways swipe on the days.
  const strip = $derived(showNext ? nextWeek : week);
  const dayMonth = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const range = $derived(strip ? `${dayMonth(strip.slots[0]!.dateIso)} – ${dayMonth(strip.slots[6]!.dateIso)}` : "");
  let swipeX = 0, swipeY = 0;
  function swipeEnd(e: TouchEvent) {
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - swipeX, dy = t.clientY - swipeY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) showNext = dx < 0 && !!nextWeek;
  }
  // A missed workout, drawn on the day it was on in this week's strip.
  const missedOn = (weekday: number) => (showNext ? undefined : missedAll.find((m) => m.movedFromWeekday === weekday));

  /** The date a program's next day is on (call A: "Next" always says when, round 30 Sam): next week's on its
   * weekday in that week, this week's on its own weekday if that's still ahead, else tomorrow. */
  function programNextIso(c: NonNullable<typeof coached>): string {
    const now = Date.now();
    if (!c.next) return todayIso;
    const thisWeek = c.next.atMs <= now && c.absWeek != null;
    const day = thisWeek ? { weekday: weekdayOfDay(c.program, c.absWeek!, c.next.day) ?? undefined } : c.next.day;
    const due = c.program.schedule !== "in-order" ? programDayDate(c.next.atMs > now ? c.next.atMs : (c.weekStartMs ?? now), day, now) : null;
    if (c.next.atMs > now) return msIso(due?.ms ?? c.next.atMs);
    const tomorrow = addDays(todayIso, 1);
    const own = due ? msIso(due.ms) : null;
    return own && own > tomorrow ? own : tomorrow;
  }

  /** Why a weekday plan's workout is on this date when it isn't its own weekday (call A: say it). */
  function usually(day: SplitDay, dateIso = todayIso): string | null {
    if (split?.schedule !== "weekdays" || day.weekday == null || day.weekday === dayOfWeek(dateIso)) return null;
    if (day.weekMoves?.some((m) => m.week === weekStartIso(dateIso))) return `Moved from ${WEEKDAYS[day.weekday]}.`;
    // Why in one go: the order moved it along (round 30, Nora read "Usually Wednesday. The days keep their order." as a contradiction).
    return `Next in your plan (normally ${WEEKDAYS[day.weekday]}).`;
  }

  // After the card's next workout: the one after it, with its date.
  const thenRows = $derived.by(() => {
    const n = card.kind === "done" || card.kind === "rest" ? card.next : null;
    return n ? upcoming.filter((e) => !(e.dateIso === n.dateIso && e.day?.id === n.day.id) && e.dateIso >= n.dateIso).slice(0, 1) : [];
  });

  /** A day of a coach's program: moved or skipped this program week (`to` null), or put back (undefined), with Undo. */
  let movingProgramDay = $state(false);
  // "Can't make it?" on a coach's next day: Skip and Move were only on the card the day it was due (31.40, two testers).
  let cantMakeNext = $state(false);
  async function changeProgramDay(day: ProgramDay, to: number | null | undefined, said: string) {
    const c = coached;
    if (!c || c.absWeek == null) return;
    const week = c.absWeek;
    const before = moveOfDay(c.program, week, day.id);
    try {
      await moveAssignedProgramDay(c.program.id, week, day.id, to);
      movingProgramDay = false;
      await loadCoached();
      toast(said, { action: { label: "Undo", onClick: () => void moveAssignedProgramDay(c.program.id, week, day.id, before?.to).then(loadCoached) } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the week");
    }
  }

  // Only a coach's program on weekdays: one run in order has no weekday to move to, and a plan of their own has its own sheet.
  const canChangeProgramDay = $derived(!!coached && !coached.own && coached.program.schedule !== "in-order" && coached.absWeek != null && coached.weekStartMs != null);
  const programDayWeek = $derived(coached?.program.weeks.find((w) => w.weekNumber === coached!.weekNumber)?.days ?? []);
  async function changeWeek(dayId: string, dateIso: string, to: number | null, said: string) {
    const split = $activeSplit;
    if (!split) return;
    try {
      await saveSplit(moveDayInWeek(split, dayId, weekStartIso(dateIso), to));
      await activeSplit.load();
      toast(said, { action: { label: "Undo", onClick: () => void saveSplit(touchSplit(split)).then(() => activeSplit.load()) } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the week");
    }
  }

  // A day tapped on the week strip (mock-up A2), or the card's exercises (the preview, 3 Dec).
  let openSlot = $state<WeekPlan["slots"][number] | null>(null);
  function openPreview() {
    const day = shownDay;
    if (!day) return;
    const dateIso = startDay ? todayIso : card.kind === "done" || card.kind === "rest" ? (card.next?.dateIso ?? todayIso) : todayIso;
    openSlot = workoutSlots([...(week?.slots ?? []), ...(nextWeek?.slots ?? [])]).find((x) => x.dateIso === dateIso && x.dayId === day.id)
      ?? { dateIso, weekday: dayOfWeek(dateIso), dayId: day.id, dayName: name(day), state: dateIso === todayIso ? "today" : "planned" };
  }
  // "Can't make it?": the card's workout day, when its sheet has Skip / Move to offer (a weekday plan, still ahead).
  const changeSlot = $derived.by(() => {
    const day = shownDay;
    if (!day || coached || showNext || split?.schedule !== "weekdays") return null;
    const dateIso = startDay ? todayIso : card.kind === "done" || card.kind === "rest" ? card.next?.dateIso : null;
    const slot = dateIso ? workoutSlots([...(week?.slots ?? []), ...(nextWeek?.slots ?? [])]).find((x) => x.dateIso === dateIso && x.dayId === day.id) : null;
    return slot && (slot.state === "today" || slot.state === "planned") ? slot : null;
  });
  const slotWeek = $derived(openSlot && nextWeek?.slots.some((x) => x.dateIso === openSlot!.dateIso) ? nextWeek : week);
  const openDay = $derived(openSlot?.dayId && split ? (split.days.find((d) => d.id === openSlot!.dayId) ?? null) : null);
  const openSessionId = $derived(
    openSlot?.state === "done" ? ((() => { const on = $recentSessions.filter((x) => x.endedAtMs && localDateIso(new Date(x.startedAtMs)) === openSlot!.dateIso); return (on.find((x) => x.source?.dayId === openSlot!.dayId) ?? on[0])?.id; })() ?? null) : null,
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
  import { weeksAway } from "@logit/core/domain/mesocycle";
  import BeforeFirstSession from "$lib/features/howto/BeforeFirstSession.svelte";
  import { inFirstWeek as programInFirstWeek, showsHowTos } from "$lib/features/howto/howtos";
</script>

<Card.Root class="w-full">
  <Card.Content class="flex flex-col gap-4 pt-1">
    <!-- The lifter's own block: this week's type, a break, a coach's program, an easier week (B1, B2, B8, B9, B47, B58, B60). -->
    <BlockHome coached={(!!coached && !coached.own) || !!ended} coachName={coachName || "your coach"} split={split ?? null} sessions={$recentSessions} />
    {#if awayDays != null && !coached && !($blockNow && $blockNow.status === "paused")}
      <!-- Back after a break (call 3): said here as well as on each exercise, before they start. -->
      <p class="rounded-lg bg-muted px-3 py-2 text-[13px]">{$blockNow?.block.season ? "" : "Welcome back. "}It's been {awayDays >= 14 ? `${weeksAway(awayDays)} weeks` : `${awayDays} days`}, so today starts about 10% lighter.</p>
    {/if}
    <!-- The client's own split's week, only while their own plan leads. -->
    {#if week && week.planned + (week.skipped?.length ?? 0) > 0 && !coached}
      <div class="flex flex-col gap-2.5">
        {#if blockRow || streakWeeks > 0}
          <!-- A row of their own: beside the count and "Next week" a block's name wrapped onto five lines (Martin,
               17 Dec). A long name is cut short; its week and the streak never are. Never "0-week streak" (3.14). -->
          <div class="flex items-center justify-between gap-3">
            {#if blockRow}
              <span class="flex min-w-0 text-[13px] text-muted-foreground"><span class="truncate">{blockRow.title}</span><span class="shrink-0 whitespace-nowrap tabular-nums">&nbsp;· {blockRow.week}</span></span>
            {/if}
            {#if streakWeeks > 0}<span class="shrink-0"><StreakLine weeks={streakWeeks} /></span>{/if}
          </div>
        {/if}
        <div class="flex min-h-8 items-center justify-between gap-3">
          {#if showNext}
            <!-- Laid out like this week's header (round 30, Nina read "‹ This week" as the title): the title left, the button right. -->
            <span class="min-w-0 text-[13px] text-muted-foreground tabular-nums">Next week · {range}</span>
            <button type="button" class="flex h-8 shrink-0 items-center gap-1 rounded-[10px] border border-border pl-1.5 pr-2.5 text-[13px] font-medium" onclick={() => (showNext = false)}><ChevronLeft class="size-4" aria-hidden="true" />This week</button>
          {:else}
            <span class="min-w-0 truncate text-[13px] text-muted-foreground tabular-nums">{headStart ? `Before week 1 · ${week.done} ${week.done === 1 ? "workout" : "workouts"}` : `${firstWeek ? "Week one" : "This week"} · ${week.done} of ${goal}`}</span>
            {#if nextWeek}
              <button type="button" class="flex h-8 shrink-0 items-center gap-1 rounded-[10px] border border-border pl-2.5 pr-1.5 text-[13px] font-medium" onclick={() => (showNext = true)}>Next week<ChevronRight class="size-4" aria-hidden="true" /></button>
            {/if}
          {/if}
        </div>
        {#key showNext}
          <div class="-mx-1 flex justify-between" role="group" aria-label={showNext ? "Next week" : "This week"} data-no-tab-swipe
            ontouchstart={(e) => { swipeX = e.touches[0]?.clientX ?? 0; swipeY = e.touches[0]?.clientY ?? 0; }} ontouchend={swipeEnd}
            in:fly={{ x: showNext ? 24 : -24, duration: 200, easing: cubicOut }}>
            {#each strip?.slots ?? [] as slot (slot.dateIso)}
              {@const entries = slotEntries(slot)}
              {@const left = entries.filter((e) => e.state !== "done").length}
              <!-- No workout names in the circles: none fits (Martin, 17 Dec). A number only when a day holds several. -->
              {@const letter = left > 1 ? String(left) : ""}
              {@const wasMissed = slot.state === "rest" && slot.dateIso < todayIso ? missedOn(slot.weekday) : undefined}
              <button type="button" class="flex w-10 flex-col items-center gap-1 py-0.5" aria-label="{WEEKDAYS[slot.weekday]}: {wasMissed ? `${wasMissed.dayName} missed` : slot.state === 'rest' ? 'rest' : entries.map((e) => `${e.dayName ?? 'workout'}, ${e.state}`).join('; ')}" onclick={() => (openSlot = slot)}>
                <span class="text-[11px] {slot.dateIso === todayIso ? 'font-semibold text-foreground' : 'text-muted-foreground'}">{LETTERS[slot.weekday]}</span>
                {#if slot.state === "done"}
                  <span class="flex size-[26px] items-center justify-center rounded-full bg-success text-background"><Check class="size-3.5" strokeWidth={3} /></span>
                {:else if wasMissed}
                  <span class="flex size-[26px] items-center justify-center rounded-full ring-[1.5px] ring-inset ring-warning"><span class="size-1.5 rounded-full bg-warning"></span></span>
                {:else if slot.state === "today"}
                  <span class="flex size-[26px] items-center justify-center rounded-full text-[11px] font-semibold ring-2 ring-inset ring-foreground">{letter}</span>
                {:else if slot.state === "planned"}
                  <span class="flex size-[26px] items-center justify-center rounded-full bg-muted text-[11px] font-semibold">{letter}</span>
                {:else}
                  <span class="flex size-[26px] items-center justify-center {slot.dateIso === todayIso ? 'rounded-full ring-2 ring-inset ring-foreground' : ''}"><span class="size-1 rounded-full bg-muted-foreground/40"></span></span>
                {/if}
              </button>
            {/each}
          </div>
        {/key}
      </div>
    {/if}

    {#if missed && !showNext && !coached && card.kind !== "continue"}
      <!-- Call A, board A1: Home asks about one missed workout at a time, oldest first. Weekdays win: the others never move. -->
      {@const missedDay = split?.days.find((d) => d.id === missed!.dayId) ?? null}
      {#key missed.dayId}
      <div class="flex flex-col gap-2.5 rounded-xl bg-muted/60 px-3.5 py-3" transition:slide={{ duration: 180 }}>
        <div class="flex flex-wrap items-center gap-2">
          <span class={tagClass("warn")}>Missed</span>
          <span class="text-[15px] font-semibold">{missedDay ? name(missedDay) : missed.dayName} was {WEEKDAYS[missed.movedFromWeekday!]}</span>
        </div>
        {#if missedAll.length > 1}
          <!-- The other orange rings on the strip, said (round 30, Nora). -->
          <p class="-mt-1 text-[13px]">{missedAll.slice(1).map((m) => `${m.dayName} (${WEEKDAYS[m.movedFromWeekday!]})`).join(" and ")} {missedAll.length > 2 ? "come" : "comes"} after it.</p>
        {/if}
        <p class="text-[13px] text-muted-foreground">Do it today as an extra, or skip it. Your other days stay where they are.</p>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="min-h-11 py-2 rounded-[10px] bg-primary text-sm font-semibold text-primary-foreground" onclick={() => missedDay && void start(missedDay)}>Do it today</button>
          <button type="button" class="min-h-11 py-2 rounded-[10px] border border-border bg-background text-sm font-medium" onclick={() => void changeWeek(missed!.dayId!, todayIso, null, `${missed!.dayName} skipped this week`)}>Skip it</button>
        </div>
      </div>
      {/key}
    {/if}

    {#if checkin && card.kind !== "continue"}
      <div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3.5 py-3">
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="text-[15px] font-semibold">{checkin.schedule.name}</span>
          <span class="text-[13px] text-muted-foreground">{checkin.state === "late" ? "Late" : checkin.state === "draft" ? "Draft saved" : "Due"}{checkin.dueMs ? ` · ${new Date(checkin.dueMs).toLocaleDateString(undefined, { weekday: "long" })}` : ""}</span>
        </div>
        <button type="button" class="min-h-11 py-2 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => goto(`/checkins/${checkin!.schedule.id}`)}>Fill in</button>
      </div>
    {/if}

    {#if learning && card.kind !== "continue" && !ended}
      <BeforeFirstSession program={learning} coachName={coachFor(learning.coachId)?.name ?? "your coach"} />
    {/if}
    {#if waiting && waiting.progress.status === "scheduled" && split && card.kind !== "continue" && !coached}
      <div class="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3.5 py-3">
        <span class="text-[13px]">{waiting.own ? "" : `${coachFor(waiting.program.coachId)?.name ?? "Your coach"}'s `}{waiting.program.name} starts {new Date(waiting.progress.status === "scheduled" ? waiting.progress.startsAtMs : Date.now()).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}</span>
        <button type="button" class="min-h-11 py-2 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => goto(waiting!.own ? `/programs/own/${waiting!.program.id}` : `/programs/${waiting!.program.id}`)}>See it</button>
      </div>
    {/if}
    <!-- Lighter blocks on now (mock-up "How hard was that?", boards 6–7), whatever the card says. -->
    {#if card.kind !== "continue"}{@render lighterBanner()}{/if}
    {#if showNext && nextWeek && !coached && card.kind !== "continue"}
      <!-- Next week on the strip: its workouts in order with their dates, from the same plan, not today's card (round 30, Nora). -->
      <div class="flex flex-col" in:fly={{ x: 24, duration: 200, easing: cubicOut }}>
        {#each workoutSlots(nextWeek.slots).filter((x) => x.dayId) as slot (`${slot.dateIso} ${slot.dayId}`)}
          {@const day = split?.days.find((d) => d.id === slot.dayId) ?? null}
          {@const why = day ? usually(day, slot.dateIso) : null}
          <button type="button" class="flex min-h-14 items-center justify-between gap-3 border-t border-border py-2 text-left first:border-t-0" onclick={() => (openSlot = slot)}>
            <span class="flex min-w-0 flex-col">
              <span class="text-[15px] font-semibold">{day ? name(day) : slot.dayName}</span>
              {#if why}<span class="text-[13px] text-muted-foreground">{why}</span>{/if}
            </span>
            <span class="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">{shortDate(slot.dateIso)}<ChevronRight class="size-4" aria-hidden="true" /></span>
          </button>
        {:else}
          <p class="text-sm text-muted-foreground">Nothing planned next week.</p>
        {/each}
      </div>
    {:else if ended && card.kind !== "continue"}
      <ProgramEndedCard end={ended} onchosen={() => { ended = null; void loadCoached(); }} />
    {:else if coached && card.kind !== "continue" && (coached.next || coached.doneToday.length)}
      {@const day = coached.doneToday.length ? null : coached.next?.day}
      {#if day && coached.next && coached.next.atMs <= Date.now()}
        {@const moved = coached.absWeek != null ? moveOfDay(coached.program, coached.absWeek, day.id) : undefined}
        {@const due = coached.program.schedule !== "in-order" && coached.weekStartMs != null ? programDayDate(coached.weekStartMs, { weekday: moved ? (moved.to ?? undefined) : day.weekday }, Date.now()) : null}
        <div class="flex flex-col gap-1.5">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-2xl font-bold tracking-tight">{programDayName(day)}</h2>
            <span class="shrink-0 text-[13px] text-muted-foreground">{due?.missed ? `Was ${WEEKDAYS[new Date(due.ms).getDay()]}` : "Today"}</span>
          </div>
          <p class="text-[13px] text-muted-foreground">{whose} · {coached.program.name} · {weekLine(coached)}{coached.stretch ? ` · ${coached.stretch}` : ""} · {coached.doneThisWeek} of {coached.daysThisWeek} this week{coached.skipped?.length ? ` · ${coached.skipped.length} skipped` : ""}</p>
          {#if moved && due && !due.missed}
            <p class="text-[13px] text-muted-foreground">Moved from {WEEKDAYS[day.weekday ?? 0]} this week.</p>
          {/if}
          {#if due?.missed}
            <!-- Call A: the order moves on (D2), and the card says so (round 30, Sam: "Day B · Today" on a Sunday). -->
            <div class="flex flex-col gap-2.5 rounded-xl bg-muted/60 px-3.5 py-3">
              <p class="flex flex-wrap items-center gap-2 text-[13px]"><span class={tagClass("warn")}>Missed</span><span>{programDayName(day)} was {WEEKDAYS[new Date(due.ms).getDay()]}. It's still next: the days keep their order.</span></p>
              {#if canChangeProgramDay}{@render dayChange(day, "Skip it")}{/if}
            </div>
          {/if}
          {@render skippedDays()}
          {#if coached.weekType}
            <p class="flex items-center gap-2 text-[13px]"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {coached.weekType.type.kind === 'deload' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{coached.weekType.label}</span><span>{coached.weekType.text}.</span></p>
          {/if}
          {#if roundNews(coached, (w) => formatWeight(w, $profile.weightUnit))}
            <p class="rounded-lg bg-info/10 px-2.5 py-2 text-[13px] text-info">New round: your max went up, as the plan says. {roundNews(coached, (w) => formatWeight(w, $profile.weightUnit))}.</p>
          {/if}
        </div>
        {@render exerciseList(programLines(day), Math.max(0, day.blocks.length - SHOWN))}
        <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startProgramDay(day)}>Start {programDayName(day)}</button>
        {#if canChangeProgramDay && !due?.missed}{@render dayChange(day, "Skip this day")}{/if}
        <div class="flex flex-wrap gap-2">
          <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => { choice = split ? "plan" : "empty"; choosing = true; }}>{split && !coached.own ? "My own plan today" : "Something else"}</button>
          {#if coach}
            <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(`/messages/${coach.relationshipId}`)}>Message {coach.name.split(" ")[0]}</button>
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
          {@render skippedDays()}
          {#if coached.weekType}
            <!-- Week types (canvas PB9): the week's type once, with what it means. -->
            <p class="flex items-center gap-2 text-[13px]"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {coached.weekType.type.kind === 'deload' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{coached.weekType.label}</span><span>{coached.weekType.text}.</span></p>
          {/if}
        </div>
        {#if coached.next}
          <div class="flex flex-col gap-2.5 border-t border-border pt-3.5">
            <div class="flex items-baseline justify-between gap-3">
              <h3 class="text-base font-semibold">{programDayName(coached.next.day)}</h3>
              <span class="shrink-0 text-[13px] text-muted-foreground">Next · {when(programNextIso(coached))}</span>
            </div>
            {@render exerciseList(programLines(coached.next.day), Math.max(0, coached.next.day.blocks.length - SHOWN))}
          </div>
        {/if}
        {#if coached.next && canChangeProgramDay && coached.next.atMs <= Date.now()}
          {#if cantMakeNext}
            {@render dayChange(coached.next.day, "Skip this day")}
          {:else}
            <Button variant="outline" class="h-auto min-h-11 py-2 w-full rounded-[10px] text-sm font-medium" onclick={() => (cantMakeNext = true)}>Can't make it?</Button>
          {/if}
        {/if}
        <div class="flex flex-wrap gap-2">
          {#if coached.next}
            <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => void startProgramDay(coached!.next!.day)}>Train today</button>
          {/if}
          <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        </div>
      {/if}
    {:else if waiting && card.kind !== "continue" && !(waiting.progress.status === "scheduled" && split)}
      <!-- A coach's program waiting for Start (or its date): it leads Home, not "No plan yet". With its own
           start date and a plan of their own meanwhile (decision 8), the plan keeps Home until then (J13). -->
      {@const wc = coachFor(waiting.program.coachId)?.name ?? "Your coach"}
      <div class="flex flex-col gap-1.5">
        <h2 class="text-2xl font-bold tracking-tight">{waiting.program.name}</h2>
        <p class="text-[13px] text-muted-foreground">{waiting.own ? "Your plan" : `From ${wc}`} · {waiting.program.weeks.length} {waiting.program.weeks.length === 1 ? "week" : "weeks"}{waiting.progress.status === "scheduled" ? ` · starts ${new Date(waiting.progress.startsAtMs).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}` : ""}</p>
      </div>
      {#if waiting.progress.status === "not-started"}
        <button type="button" disabled={startingProgram} class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-60" onclick={() => (pickingStart = true)}>Start the program</button>
        <p class="text-xs text-muted-foreground">Pick its first day: today or a later date.</p>
      {/if}
      <div class="flex flex-wrap gap-2">
        <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(waiting!.own ? `/programs/own/${waiting!.program.id}` : `/programs/${waiting!.program.id}`)}>{waiting.own ? "See the plan" : "See the program"}</button>
        <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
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
        {#if usually(card.day)}
          <p class="text-[13px] text-muted-foreground">{usually(card.day)}</p>
        {:else if split && split.schedule !== "weekdays"}
          <p class="text-[13px] text-muted-foreground">Next in your rotation</p>
        {/if}
        <BlockHome part="tag" split={split ?? null} sessions={$recentSessions} />
      </div>
      {@render exercises()}
      <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => startDay && void start(startDay)}>
        Start {name(card.day)}
      </button>
      <div class="flex flex-wrap gap-2">
        {#if workoutDays.length > 1}
          <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => (picking = true)}>Another day</button>
        {/if}
        <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        {#if changeSlot}
          <Button variant="outline" class="h-auto min-h-11 py-2 flex-1 min-w-[7rem] min-w-[7rem] rounded-[10px] text-sm font-medium" onclick={() => (openSlot = changeSlot)}>Can't make it?</Button>
        {/if}
      </div>
      {@render comingUp(upcoming.slice(0, 2), "Next")}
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
          {#if usually(card.next.day, card.next.dateIso)}<p class="-mt-1.5 text-[13px] text-muted-foreground">{usually(card.next.day, card.next.dateIso)}</p>{/if}
          {@render exercises()}
          {@render comingUp(thenRows, "Then")}
        </div>
      {/if}
      <div class="flex flex-wrap gap-2">
        {#if card.next}
          <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => nextDay && void start(nextDay)}>Train today</button>
        {/if}
        <button type="button" class="min-h-11 py-2 flex-1 min-w-[7rem] rounded-[10px] border border-border text-sm font-medium" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        {#if changeSlot}
          <Button variant="outline" class="h-auto min-h-11 py-2 flex-1 min-w-[7rem] min-w-[7rem] rounded-[10px] text-sm font-medium" onclick={() => (openSlot = changeSlot)}>Can't make it?</Button>
        {/if}
      </div>
    {:else}
      {@const myCoach = !split && authStore.isAuthenticated ? cachedCoaches()[0] : undefined}
      <div class="flex flex-col gap-3">
        <h2 class="text-xl font-bold tracking-tight">Today</h2>
        <!-- Coached, no program yet: say so, rather than send them off to pick a plan. -->
        <p class="text-sm text-muted-foreground">{split ? "Nothing planned in your split yet." : myCoach ? `${myCoach.name} is putting your program together. It shows here when it's sent; log a workout as you go until then.` : "No plan yet. Log a workout as you go, or pick a plan."}</p>
        <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startEmptyWorkout()}>Empty workout</button>
        {#if !myCoach}
          <button type="button" class="min-h-11 py-2 rounded-[10px] border border-border text-sm font-medium" onclick={() => goto(split ? `/splits/${split.id}` : "/splits")}>{split ? "Edit your split" : "Pick a plan"}</button>
        {/if}
      </div>
    {/if}
  </Card.Content>
</Card.Root>

{#if waiting}
  {@const w1 = [...waiting.program.weeks].sort((a, b) => a.weekNumber - b.weekNumber)[0]}
  <StartPlanSheet open={pickingStart} onOpenChange={(v) => (pickingStart = v)} name={waiting.program.name} keepsSplit={!!split}
    weekdays={(w1?.days ?? []).filter((d) => !d.rest && d.weekday != null).map((d) => d.weekday!)} onstart={(ms) => void startWaiting(ms)} />
{/if}

<LighterBlockSheet open={!!editBlock} onOpenChange={(v) => { if (!v) editBlock = null; }} group={editBlock} />

<WeekDaySheet slot={openSlot} day={openDay} dayName={openDay ? name(openDay) : (openSlot?.dayName ?? null)} sessionId={openSessionId}
  isToday={openSlot?.dateIso === todayIso} onStart={(d) => void start(d)} onClose={() => (openSlot = null)}
  week={slotWeek} {todayIso} nextWeek={slotWeek !== null && slotWeek === nextWeek}
  onOther={(x) => (openSlot = x)}
  onMove={(dayId, to, said) => void changeWeek(dayId, slotWeek?.slots[0]?.dateIso ?? todayIso, to, said)} />

<!-- A coach's program, one day, this week only: move it to a free day or skip it (call A's rows, for a program by weekday). -->
{#snippet dayChange(day: ProgramDay, skipLabel: string)}
  {@const c = coached!}
  {@const free = freeDatesForMove(c.program, c.absWeek!, programDayWeek, day.id, c.weekStartMs!, Date.now())}
  {@const name = programDayName(day)}
  <div class="flex flex-col gap-2">
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="min-h-11 py-2 rounded-[10px] border border-border bg-background text-sm font-medium disabled:opacity-50" aria-expanded={movingProgramDay} disabled={!free.length} onclick={() => (movingProgramDay = !movingProgramDay)}>{free.length ? "Move to another day" : "No free day left"}</button>
      <button type="button" class="min-h-11 py-2 rounded-[10px] border border-border bg-background text-sm font-medium" onclick={() => void changeProgramDay(day, null, `${name} skipped this week`)}>{skipLabel}</button>
    </div>
    {#if movingProgramDay && free.length}
      <div class="grid grid-cols-4 gap-1.5" role="group" aria-label="Move {name} to" transition:slide={{ duration: 160 }}>
        {#each free as f (f.ms)}
          <button type="button" class="min-h-11 py-2 rounded-[10px] border border-border bg-background text-[13px] font-medium" onclick={() => void changeProgramDay(day, f.weekday, `${name} moved to ${WEEKDAYS[f.weekday]}`)}>{WEEKDAYS[f.weekday]!.slice(0, 3)} {new Date(f.ms).getDate()}</button>
        {/each}
      </div>
    {/if}
  </div>
{/snippet}

<!-- The days skipped this program week, each with a way back. -->
{#snippet skippedDays()}
  {#each coached?.skipped ?? [] as d (d.id)}
    <div class="flex items-center justify-between gap-3 text-[13px]" transition:slide={{ duration: 160 }}>
      <span class="text-muted-foreground">{programDayName(d)} skipped this week</span>
      <button type="button" class="h-9 shrink-0 rounded-md px-2 text-[13px] font-semibold text-info" onclick={() => void changeProgramDay(d, undefined, `${programDayName(d)} is back`)}>Put it back</button>
    </div>
  {/each}
{/snippet}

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

{#snippet comingUp(rows: TimelineEntry[], first: string)}
  <!-- The days after, with their dates (call A, board A1). -->
  {#if rows.length}
    <div class="flex flex-col gap-1.5 border-t border-border pt-3">
      <h3 class="sr-only">Coming up</h3>
      {#each rows as e, i (`${e.dateIso}:${e.day?.id}`)}
        <div class="flex items-baseline justify-between gap-3 text-[13px]">
          <span class="text-muted-foreground">{i === 0 ? first : "Then"}</span>
          <!-- A long name is cut short; its date never is. -->
          <span class="flex min-w-0 justify-end gap-1"><span class="truncate {i === 0 ? 'font-semibold' : ''}">{e.day ? name(e.day) : ""}</span><span class="shrink-0 text-muted-foreground">{shortDate(e.dateIso)}</span></span>
        </div>
      {/each}
    </div>
  {/if}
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
      <!-- On a narrow phone the plan drops under the name instead of squeezing it mid-word ("Overhea d Press"). -->
      <li class="flex flex-wrap items-baseline justify-between gap-x-3">
        <span class="min-w-0 line-clamp-2 break-words">{line.name}</span>
        {#if line.pct}<span class="ml-auto shrink-0 rounded-md border border-sky-300/70 px-1.5 text-xs text-sky-700 dark:border-sky-800 dark:text-sky-300">{line.pct}%</span>{/if}
        {#if line.target}<span class="ml-auto shrink-0 font-semibold tabular-nums text-sky-700 dark:text-sky-300">{line.target}{#if line.extra}<span class="ml-1 font-medium text-muted-foreground">+{line.extra}</span>{/if}</span>{/if}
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
          <span class="min-w-0 line-clamp-2 break-words">{line.name}</span>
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
    <!-- Own plans too: "your coach's program" to someone with no coach (round 30, Ciara). -->
    <p class="px-5 pb-3 text-sm text-muted-foreground">Just for today. {coached.own ? "Your plan" : `${coachRef === "your coach" ? "Your coach" : coachRef}'s program`} carries on where it left off next time.</p>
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
    <!-- A plan that repeats never ends (MAX_SAFE_INTEGER read "ends on Invalid Date", round 30). -->
    {@const ends = coached.endsAtMs && coached.endsAtMs < Number.MAX_SAFE_INTEGER ? new Date(coached.endsAtMs).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : null}
    {#if !coached.own || ends}
      <p class="px-5 pt-3 text-[13px] text-muted-foreground">{coached.own ? "" : `If you share workouts with ${coachRef}, they see this one too. `}{ends ? `${coached.own ? "Your split" : "Your own plan"} leads Home again when ${coached.own ? "this plan" : "the program"} ends on ${ends}.` : ""}</p>
    {/if}
    <div class="px-4 pb-5 pt-3">
      <button type="button" class="h-[52px] w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={() => void startChoice()}>
        Start {choice === "program" ? programDayName(coached.next.day) : choice === "plan" && ownDay ? name(ownDay) : "an empty workout"}
      </button>
    </div>
  </BottomSheet>
{/if}
