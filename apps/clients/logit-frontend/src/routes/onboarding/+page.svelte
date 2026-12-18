<script lang="ts">
  import { toast } from "svelte-sonner";
  import { repRangesFromHistory } from "@logit/core/import/repRangesFromHistory";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { saveExerciseProgressionSettings } from "@logit/core/usecases/progression/exerciseProgressionSettings";
  import { pushExerciseSetting } from "$lib/sync/syncService";
  import { equipment } from "$lib/stores/equipment.store";
  import { Spinner } from "$lib/components/ui/spinner/index.js";
  // First launch (design canvas row 2: welcome, O1 goal, E0 experience, O2 days, O3 plan).
  // One tap per question, no Continue buttons, no account or name: four taps from "Get
  // started" to a workout. The answers build a plan (core domain/starterPlan.ts) that is
  // saved as an ordinary split on a weekday schedule, with each exercise's rep range set
  // from the goal and the days a week as the weekly target.
  import { afterNavigate, goto } from "$app/navigation";
  import { onMount, tick } from "svelte";
  import { announce } from "$lib/platform/announce.svelte";
  import { get } from "svelte/store";
  import { fade } from "svelte/transition";
  import { ArrowLeft, Plus, X } from "lucide-svelte";
  import * as Select from "$lib/components/ui/select";
  import Logo from "@logit/ui/Logo.svelte";
  import { onBack } from "$lib/components/sheet/sheet";

  import { onboarding } from "$lib/stores/onboarding.store";
  import { resetTours, markAllToursSeen } from "$lib/tour/index";
  import { setPlanning } from "$lib/stores/planning.store";
  import { page as appPage } from "$app/state";
  // From "Set up my coaching" with "I train too": say so, and let them go straight to their clients.
  const coachingReady = $derived(appPage.url.searchParams.get("coaching") === "ready");
  async function skipToClients() {
    resetTours();
    onboarding.complete();
    await goto("/clients");
  }
  /** "Just log my workouts": no plan, no questions, nothing suggested; a notebook (Settings › Training turns planning on). */
  let loggingOnly = $state(false);
  async function justLog() {
    if (loggingOnly) return;
    loggingOnly = true;
    try {
      await setPlanning(false);
      // No rest timer that starts by itself (Settings › Workout › Rest timer turns it on).
      profile.save({ restDefaults: { ...get(profile).restDefaults, normal: 0, warmup: 0, dropset: 0, amrap: 0, failure: 0 } });
      markAllToursSeen();
      onboarding.complete();
      await goto("/");
    } finally {
      loggingOnly = false;
    }
  }
  import { splits } from "$lib/stores/splits.store";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { goalsStore } from "$lib/features/goals/goalsStore";
  import { saveSplit } from "$lib/usecases/Splits/saveSplit";
  import { getSplitPlan } from "$lib/usecases/Splits/splitRotation";
  import { saveStarterPlan } from "$lib/features/onboarding/saveStarterPlan";
  import { saveBlock } from "$lib/features/blocks/blocksStore";
  import { newMesocycle } from "@logit/core/domain/mesocycle";
  import { setMovesMissed } from "$lib/features/onboarding/weekSessions";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import { createSplit } from "@logit/core/domain/WorkoutSplit";
  import { chip } from "$lib/components/ui/choice";
  import { DateField } from "$lib/components/ui/date-field";
  import { createSeason, seasonName } from "$lib/features/blocks/seasons";
  import { newOwnPlan } from "$lib/features/plans/ownPlans";
  import { weeksToMeet } from "@logit/core/domain/season";
  import { sourceFromSplitDay } from "@logit/core/domain/sessionHistory";
  import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import { profile } from "$lib/stores/profile.store";
  import { saveStartingLift } from "$lib/features/onboarding/startingLifts";
  import { getExerciseRepo } from "$lib/data/repoProvider";
  import { pushExercise } from "$lib/sync/syncService";
  import { applyTrainingStyle, TRAINING_STYLES, type TrainingStyle } from "$lib/features/onboarding/trainingStyle";
  import { setStrengthKg } from "@logit/core/domain/strengthEstimate";
  import { getLoadMode } from "@logit/core/domain/bodyweight";
  import { matchTypedExercise } from "@logit/core/import/matchExercises";
  import { profileBodyweightKg } from "$lib/features/bodyweight/bodyweight";
  import ImportFlow from "$lib/features/import/ImportFlow.svelte";
  import { getSplitRepo, getWorkoutRepo } from "$lib/data/repoProvider";
  import { pushDeletedSplit } from "$lib/sync/syncService";
  import { setTrainingGoal } from "$lib/features/onboarding/trainingGoal";
  import { detectSplit, splitFromDetected, summariseHistory, type DetectedSplit, type HistorySummary } from "@logit/core/import/historyFromImport";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import { dotsScore, type DotsFormula } from "@logit/core/domain/dots";
  import { loadBodyweightLookup, saveBodyweight } from "$lib/features/bodyweight/bodyweight";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { fromDisplayWeight, toDisplayWeight, trimWeight, weightUnitLabel, formatEstimate, formatWeight } from "@logit/core/domain/units";
  import {
    buildStarterPlan, otherPlanKinds, planKindFor,
    EQUIPMENT_LABELS, GOAL_LABELS, LENGTH_LABELS,
    type DaysPerWeek, type PlanEquipment, type PlanKind, type PlanLength, type TrainingExperience, type TrainingGoal,
  } from "@logit/core/domain/starterPlan";

  /** Kept per account so a half-finished onboarding picks up where it was. */
  const ANSWERS_KEY = "logit:onboarding:answers";

  type Answers = {
    goal: TrainingGoal | null;
    experience: TrainingExperience | null;
    days: DaysPerWeek | null;
    equipment: PlanEquipment;
    minutes: PlanLength;
    kind: PlanKind | null;
    /** Experienced path: skipped the best lifts ("Start fresh"). */
    fresh: boolean;
    /** Experienced path: brought their history in (steps 8 import, 9 your history). */
    imported: boolean;
    /** The split found in that history, kept: no days or plan steps, it's the plan. */
    historySplitId: string | null;
    /** "Your best lifts" rows as typed, in the display unit. */
    lifts: LiftRow[];
    style: TrainingStyle;
    /** B32 "Train in blocks?": null until asked; Skip is "no". */
    blocks?: "deload" | "when-needed" | "no" | null;
    /** I compete (F1): how they train, on which weekdays (0 Sun–6 Sat), and a meet day if there's one. */
    trainAs?: "powerlifting" | "upperlower" | "own";
    weekdays?: number[];
    meetIso?: string | null;
  };
  type LiftRow = { exerciseId?: string; name: string; weight: string; reps: string };
  const DEFAULT_LIFTS: LiftRow[] = ["Squat", "Bench Press", "Deadlift", "Overhead Press"].map((name) => ({ name, weight: "", reps: "" }));

  function loadAnswers(): Answers {
    const empty: Answers = { goal: null, experience: null, days: null, equipment: "gym", minutes: 45, kind: null, fresh: false, imported: false, historySplitId: null, lifts: DEFAULT_LIFTS, style: "adaptive" };
    try {
      const raw = getAccountItem(ANSWERS_KEY);
      return raw ? { ...empty, ...(JSON.parse(raw) as Partial<Answers>) } : empty;
    } catch {
      return empty;
    }
  }

  let answers = $state<Answers>(loadAnswers());
  const step = $derived($onboarding.step);
  let building = $state(false);
  let showOtherPlans = $state(false);
  let busy = $state<"start" | "later" | "own" | null>(null);
  let error = $state<string | null>(null);

  function save(patch: Partial<Answers>) {
    answers = { ...answers, ...patch };
    setAccountItem(ANSWERS_KEY, JSON.stringify(answers));
  }

  // Steps: 0 welcome, 1 goal, 2 experience, 3 days, 4 plan. "2+ years" and "I compete" also
  // get 5 pick up where you left off, 6 your best lifts (before days) and 7 train your way
  // (after the plan); design canvas row E. Importing their history instead: 8 import, then 9
  // your history (E2), whose found split can replace days and plan. An old saved step past the
  // end (the name step of the previous onboarding) starts again from the goal.
  const experienced = $derived(answers.experience === "2plus" || answers.experience === "compete");
  // I compete (F1): the days step asks how they train, which weekdays, and a meet; a meet makes a season to it,
  // so "Train in blocks?" (10) isn't asked.
  const competes = $derived(answers.experience === "compete" && !answers.historySplitId);
  const meetSet = $derived(competes && !!answers.meetIso && answers.trainAs !== "own");
  // Under 2 years may have a history to bring too (steps 5, 6, 8, 9); Train your way (7) is for
  // the experienced, and for anyone who kept the split found in their history (it's where
  // they start from).
  const bringsHistory = $derived(experienced || answers.experience === "under2");
  const choosesStyle = $derived(experienced || !!answers.historySplitId);
  // Someone already set up who comes back here with Back (from their first workout) goes home: "Get started"
  // again started over (round 30, Dev). Arriving on purpose (an invite or a group link, to sign in) stays.
  // From the workout counts too: Back right after it opened is redrawn by the root layout as a plain navigation (21.89).
  afterNavigate(({ type, from }) => {
    const back = type === "popstate" || !!from?.url.pathname.startsWith("/session");
    if (back && get(onboarding).completed && !coachingReady) void goto("/", { replaceState: true });
  });
  onMount(() => {
    const broken = step > 10 || (step === 10 && !experienced) || (step >= 2 && !answers.goal) || (step >= 3 && !answers.experience)
      || (step === 4 && !answers.days) || (step === 7 && !answers.days && !answers.historySplitId)
      || (step >= 5 && !bringsHistory) || (step === 7 && !experienced && !answers.historySplitId);
    if (broken) onboarding.setStep(answers.goal ? 2 : 1);
    else if (step === 9) void loadHistory();
    if (answers.historySplitId) void getSplitRepo().getSplit(answers.historySplitId).then((sp) => (historySplit = sp));
  });

  /** Where Back goes: the path taken, not the step number. */
  function prevStep(s: number): number {
    if (s === 3) return bringsHistory ? (answers.imported ? 9 : answers.fresh ? 5 : 6) : 2;
    if (s === 7) return experienced ? (meetSet ? 4 : 10) : answers.historySplitId ? 9 : 4;
    if (s === 10) return answers.historySplitId ? 9 : 4;
    return ({ 1: 0, 2: 1, 4: 3, 5: 2, 6: 5, 8: 5, 9: 5 } as Record<number, number>)[s] ?? 0;
  }
  /** [this step, of how many] for the progress bar. */
  const progress = $derived.by((): [number, number] => {
    // Out of 6 until the experience answer picks the path, so the bar never goes backwards (round 30).
    if (!bringsHistory) return [step, answers.experience ? 4 : 6];
    const order = answers.imported
      ? answers.historySplitId ? [1, 2, 5, 8, 9, 7] : [1, 2, 5, 8, 9, 3, 4]
      : answers.fresh ? [1, 2, 5, 3, 4] : [1, 2, 5, 6, 3, 4];
    if (choosesStyle && !order.includes(7)) order.push(7);
    if (experienced && !meetSet) order.splice(order.indexOf(7), 0, 10);
    return [order.indexOf(step) + 1, order.length];
  });

  const stepLabel = $derived(`Step ${progress[0]} of ${progress[1]}`);
  // Said on arrival and when the total changes (the bar is silent): "Step 2 of 6: How long have you been lifting?"
  $effect(() => {
    const label = stepLabel;
    if (step === 0) return;
    void tick().then(() => {
      const question = document.querySelector("h2")?.textContent?.trim();
      announce(question ? `${label}: ${question}` : label);
    });
  });

  // Android back: the previous step, and out of the app from the welcome screen even when the
  // WebView still has history (after deleting or signing out of the last account).
  $effect(() => onBack(() => (step > 0 ? go(prevStep(step)) : void import("@capacitor/app").then(({ App }) => App.exitApp()))));

  // Restore a backup opened from the welcome screen: its Back goes back there.
  let fromWelcome = $state(false);

  function go(next: number) {
    onboarding.setStep(next);
    if (next === 4) {
      // About a second of the plan visibly filling in from the answers, never longer
      // (skipped for anyone who has asked for less motion).
      const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduce) {
        building = true;
        setTimeout(() => (building = false), 900);
      }
    }
  }

  const GOALS: TrainingGoal[] = ["strength", "muscle", "both", "fit", "leaner"];
  const EXPERIENCE: { id: TrainingExperience; title: string; blurb: string }[] = [
    { id: "new", title: "Just starting", blurb: "A simple plan. We explain each step." },
    { id: "under2", title: "Under 2 years", blurb: "Steady progress that keeps coming" },
    { id: "2plus", title: "2+ years", blurb: "A plan that changes as you get stronger" },
    { id: "compete", title: "I compete", blurb: "Powerlifting: squat, bench and deadlift come first" },
  ];
  const DAYS: { days: DaysPerWeek; label: string; blurb: string }[] = $derived([
    { days: 2, label: "2 days", blurb: "For busy weeks" },
    { days: 3, label: "3 days", blurb: answers.experience === "new" ? "A good start" : "Steady progress" },
    { days: 4, label: "4 days", blurb: "Each muscle twice a week" },
    { days: 5, label: "5–6 days", blurb: "Every day you can" },
  ]);
  const WEEK = [1, 2, 3, 4, 5, 6, 0];
  const WEEK_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const echo = $derived(answers.goal ? GOAL_LABELS[answers.goal].echo : "");
  const plan = $derived(
    answers.goal && answers.experience && answers.days
      ? buildStarterPlan(
          { goal: answers.goal, experience: answers.experience, days: answers.days, equipment: answers.equipment, minutes: answers.minutes, ...(answers.weekdays?.length ? { weekdays: answers.weekdays } : {}) },
          answers.kind ?? planKindFor(answers.days),
        )
      : null,
  );
  const firstDay = $derived(plan?.days[0] ?? null);

  function pickGoal(goal: TrainingGoal) {
    save({ goal });
    go(2);
  }
  function pickExperience(experience: TrainingExperience) {
    save({ experience });
    // Anyone who has been lifting can bring their history or best lifts.
    go(experience === "new" ? 3 : 5);
  }

  // ── Your best lifts ──
  const unit = $derived($profile.weightUnit);
  const unitLabel = $derived(weightUnitLabel(unit));
  let addingLift = $state(false);
  function setLift(i: number, patch: Partial<LiftRow>) {
    save({ lifts: answers.lifts.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  }
  function liftNumbers(l: LiftRow): { weight: number; reps: number } | null {
    const weight = Number(l.weight.replace(",", "."));
    // A weight on its own is a max ("a max works too").
    const reps = l.reps.trim() === "" ? 1 : Math.round(Number(l.reps));
    return weight > 0 && reps >= 1 && reps <= 30 ? { weight, reps } : null;
  }
  const isBwLift = (l: LiftRow) => getLoadMode(undefined, [], l.name) === "bodyweight";
  function liftMax(l: LiftRow): string | null {
    const n = liftNumbers(l);
    if (!n) return null;
    // The number on a dip or pull-up is added weight: a max needs the whole load, so none without a body weight.
    let weight = n.weight;
    if (isBwLift(l)) {
      const bw = profileBodyweightKg();
      if (bw == null) return null;
      weight += toDisplayWeight(bw, unit);
    }
    // A single is the max itself, not "about" one (round 30, Ciara).
    return `${formatEstimate(fromDisplayWeight(setStrengthKg({ weight, reps: n.reps }), unit), unit, { about: n.reps > 1 })} max`;
  }
  async function addLift(sel: { name: string; exerciseId?: string }) {
    addingLift = false;
    let exerciseId = sel.exerciseId;
    // "Weighted Dip" typed by hand is the library's Dips, not a second exercise beside it.
    if (!exerciseId) {
      const lib = await getExerciseRepo().list({ limit: 5000 }).catch(() => []);
      const hit = matchTypedExercise(sel.name.trim(), lib);
      if (hit) sel = { name: hit.name, exerciseId: hit.id };
      exerciseId = sel.exerciseId;
    }
    if (answers.lifts.some((l) => l.name.toLowerCase() === sel.name.toLowerCase())) return;
    // One LogIt doesn't know becomes your own exercise now; its muscles are asked for the
    // first time it's in a workout (FinishSetupCard).
    if (!exerciseId) {
      const created = await getExerciseRepo().create(sel.name.trim()).catch(() => null);
      if (created) pushExercise(created);
      exerciseId = created?.id;
    }
    save({ lifts: [...answers.lifts, { exerciseId, name: sel.name.trim(), weight: "", reps: "" }] });
  }
  async function commitLifts() {
    // An emptied row clears a lift saved before (Back, then changed their mind).
    await Promise.all(answers.lifts.map((l) => {
      const n = liftNumbers(l);
      return saveStartingLift({ id: l.exerciseId, name: l.name }, n ? { weightKg: fromDisplayWeight(n.weight, unit), reps: n.reps } : null).catch(() => {});
    }));
    save({ fresh: false, imported: false, historySplitId: null });
    go(3);
  }
  function startFresh() {
    void Promise.all(answers.lifts.map((l) => saveStartingLift({ id: l.exerciseId, name: l.name }, null).catch(() => {})));
    save({ fresh: true, imported: false, historySplitId: null });
    go(3);
  }
  function pickDays(days: DaysPerWeek) {
    save({ days, kind: null, weekdays: undefined });
    go(4);
  }

  // ── Your history (E2) ──
  let history = $state<HistorySummary | null>(null);
  let detected = $state<DetectedSplit | null>(null);
  let historySplit = $state<WorkoutSplit | null>(null);

  async function loadHistory() {
    const sessions = (await getWorkoutRepo().listAllSessions()).filter((x) => x.endedAtMs != null);
    history = summariseHistory(sessions);
    detected = detectSplit(sessions);
    // DOTS needs bodyweight and which formula: from the weight log and the nutrition goal's
    // sex when they're there, else asked once below.
    bodyweightKg = (await loadBodyweightLookup())(Date.now()) ?? null;
    const sex = (await getNutritionRepo().getGoal().catch(() => null))?.sex;
    dotsFormula = (getAccountItem(DOTS_KEY) as DotsFormula | null) ?? (sex === "male" ? "men" : sex === "female" ? "women" : null);
  }

  // ── DOTS on the total ──
  const DOTS_KEY = "logit:dots-formula";
  let bodyweightKg = $state<number | null>(null);
  let dotsFormula = $state<DotsFormula | null>(null);
  let askingDots = $state(false);
  let bodyweightInput = $state("");
  const dots = $derived(history?.bigThree && bodyweightKg && dotsFormula ? Math.round(dotsScore(history.bigThree.totalKg, bodyweightKg, dotsFormula)) : null);
  async function saveDots() {
    const value = Number(bodyweightInput.replace(",", "."));
    if (!(value > 0) || !dotsFormula) return;
    await saveBodyweight(value, unit);
    setAccountItem(DOTS_KEY, dotsFormula);
    bodyweightKg = fromDisplayWeight(value, unit);
    askingDots = false;
  }
  async function afterImport() {
    save({ imported: true, fresh: false, historySplitId: null });
    // Their own reps, not LogIt's defaults: 3×10 pulldowns stay around 10 (bug hunt 21.39).
    try {
      const deps = getProgressionDeps();
      const all = await deps.workoutRepo.listAllSessions();
      for (const r of repRangesFromHistory(all)) {
        const row = await saveExerciseProgressionSettings({ id: r.id, name: r.name }, { repRange: r.repRange }, deps);
        if (row) pushExerciseSetting(row);
      }
    } catch {
      // Planning falls back to the defaults; the import itself is done.
    }
    await loadHistory();
    go(9);
  }
  async function keepSplit() {
    if (!detected) return;
    // Back here and Keep it again: it's already saved.
    if (answers.historySplitId && historySplit) return go(experienced ? 10 : 7);
    const names = detected.days.map((d) => d.name);
    const split = splitFromDetected($state.snapshot(detected) as DetectedSplit, names.length <= 3 ? names.join(" / ") : "My split");
    await saveSplit(split);
    await splits.setActive(split.id);
    goalsStore.setWeeklyTarget(detected.daysPerWeek);
    historySplit = split;
    save({ historySplitId: split.id });
    go(experienced ? 10 : 7);
  }
  async function changeSplit() {
    // Kept, then changed their mind: the found split goes; days and plan make the new one.
    if (answers.historySplitId) {
      await getSplitRepo().deleteSplit(answers.historySplitId).catch(() => {});
      pushDeletedSplit(answers.historySplitId);
      await splits.setActive(null);
    }
    historySplit = null;
    save({ historySplitId: null });
    go(3);
  }
  /** What Home will start: the found split's order after the last workout, on its weekdays (decision 1). Picking
   * by weekday alone said "Start Legs now" while Home said Push (round 27, J2). */
  const historyDay = $derived(historySplit ? (getSplitPlan(historySplit).startNext ?? historySplit.days.find((d) => !d.rest) ?? null) : null);
  const startName = $derived(historyDay?.name ?? firstDay?.name ?? "");
  function sparkPoints(kgs: number[]): string {
    const lo = Math.min(...kgs), hi = Math.max(...kgs);
    return kgs.map((kg, i) => `${kgs.length === 1 ? 60 : (i / (kgs.length - 1)) * 120},${hi === lo ? 14 : 26 - ((kg - lo) / (hi - lo)) * 24}`).join(" ");
  }
  const toDisplay = (kg: number) => toDisplayWeight(kg, unit);
  const years = $derived(history ? (history.lastAtMs - history.firstAtMs) / (365.25 * 86_400_000) : 0);

  /** Saves the plan as the active split, its rep ranges and the weekly target; ends onboarding. */
  async function savePlan(): Promise<WorkoutSplit> {
    // The split found in their history is already saved and active.
    if (answers.historySplitId && historySplit) {
      if (answers.goal) setTrainingGoal(answers.goal);
      // Like a starter plan, the week moves on from what's done, so Legs done on Tuesday isn't also Wednesday's
      // (agent round A2: Home said "Legs next" straight after Legs). Not a first week: the split's date is its start.
      setMovesMissed(historySplit.id);
      await startBlockFromAnswer(historySplit.id);
      resetTours();
      onboarding.complete();
      return historySplit;
    }
    if (!plan) throw new Error("No plan yet");
    const split = await saveStarterPlan(plan, answers.goal ?? undefined);
    if (meetSet) await startMeetSeason({ kind: "split", splitId: split.id });
    else await startBlockFromAnswer(split.id);
    resetTours();
    onboarding.complete();
    return split;
  }

  /** F1: a season to the meet day (F2), on the plan just made. */
  async function startMeetSeason(plan: { kind: "split"; splitId: string } | { kind: "program"; programId: string }) {
    if (!answers.meetIso) return;
    const dateMs = Date.parse(`${answers.meetIso}T12:00:00`);
    await createSeason({ kind: "meet" }, dateMs, seasonName({ kind: "meet" }, dateMs), null, plan).catch(() => null);
  }

  // ── How do you want to train? (F1, I compete) ──
  const WEEK_CHIPS = [1, 2, 3, 4, 5, 6, 0];
  let addingMeet = $state(!!answers.meetIso);
  let meetIso = $state<string | undefined>(answers.meetIso ?? undefined);
  $effect(() => { const v = meetIso ?? null; if (v !== (answers.meetIso ?? null)) save({ meetIso: v }); });
  const pickedDays = $derived(answers.weekdays ?? [1, 3, 5]);
  const meetWeeks = $derived(answers.meetIso ? weeksToMeet(Date.now(), Date.parse(`${answers.meetIso}T12:00:00`)) : null);
  function toggleDay(wd: number) {
    const has = pickedDays.includes(wd);
    save({ weekdays: has ? pickedDays.filter((d) => d !== wd) : [...pickedDays, wd] });
  }
  /** The plan's day row (30.13): tap a day to train on it or not, on every path. The plan keeps its days in
   * turn on the days picked. */
  function togglePlanDay(wd: number) {
    if (!plan) return;
    const now = plan.days.map((d) => d.weekday).filter((d): d is number => d !== undefined);
    const next = now.includes(wd) ? now.filter((d) => d !== wd) : [...now, wd];
    if (next.length < 2) return void toast("A plan needs at least two days");
    save({ weekdays: next, days: Math.max(2, Math.min(5, next.length)) as DaysPerWeek });
  }
  async function continueTraining() {
    const n = pickedDays.length;
    const days = Math.max(2, Math.min(5, n)) as DaysPerWeek;
    const how = answers.trainAs ?? "powerlifting";
    if (how !== "own") {
      save({ trainAs: how, weekdays: pickedDays, days, kind: how === "powerlifting" ? "powerlifting" : "upperlower4" });
      return go(4);
    }
    // My own program: an empty program on those days, to type in or import (never an empty split to fill, 30.12).
    busy = "own";
    error = null;
    try {
      if (answers.goal) setTrainingGoal(answers.goal);
      const own = await newOwnPlan("My program", pickedDays);
      goalsStore.setWeeklyTarget(n);
      if (answers.meetIso) await startMeetSeason({ kind: "program", programId: own.id });
      resetTours();
      onboarding.complete();
      await goto(`/programs/own/${own.id}`);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't make the program. Try again.";
      busy = null;
    }
  }

  /** B32: "Yes" runs the plan as a block from this week (four weeks, an easier fifth); "When I need it" has no set
   * length and asks when lifts stall. */
  async function startBlockFromAnswer(splitId: string) {
    if (!answers.blocks || answers.blocks === "no") return;
    const now = Date.now();
    const m = answers.blocks === "deload"
      ? newMesocycle({ plan: { kind: "split", splitId }, template: "build-deload", length: 5, endsWith: "repeat", startAtMs: now, nowMs: now })
      : newMesocycle({ plan: { kind: "split", splitId }, template: "when-needed", deload: "when-needed", length: 6, endsWith: "repeat", startAtMs: now, nowMs: now });
    await saveBlock(m).catch(() => {});
  }

  async function startNow() {
    busy = "start";
    error = null;
    // A workout already going is never replaced by a new one: that lost Dev's squats (round 30).
    if (get(currentSession)) {
      await goto("/session/current");
      return;
    }
    try {
      if (choosesStyle) await applyTrainingStyle(answers.style);
      if (choosesStyle && answers.style === "own") {
        await savePlan();
        await goto("/settings/progression/build/new?use=1");
        return;
      }
      const split = await savePlan();
      // Planned like the plan screen does, and kept with where it came from (its name in the history).
      const day = (split.id === historySplit?.id ? historyDay : null) ?? split.days[0]!;
      const { session } = await planSplitDay(day);
      await currentSession.startPlanned({ ...session, source: sourceFromSplitDay(split, day, session) });
      await goto("/session/current");
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't start. Try again.";
      busy = null;
    }
  }

  async function startLater() {
    busy = "later";
    error = null;
    try {
      if (choosesStyle) await applyTrainingStyle(answers.style === "own" ? "adaptive" : answers.style);
      await savePlan();
      await goto("/");
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't save the plan. Try again.";
      busy = null;
    }
  }

  async function buildMyOwn() {
    busy = "own";
    try {
      const split = createSplit("My split");
      await saveSplit(split);
      await splits.setActive(split.id);
      if (answers.days) goalsStore.setWeeklyTarget(answers.days);
      resetTours();
      onboarding.complete();
      await goto(`/splits/${split.id}`);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't make the split. Try again.";
      busy = null;
    }
  }

  function setsLabel(ex: { sets: number; repRange: [number, number] }) {
    return `${ex.sets} × ${ex.repRange[0]}–${ex.repRange[1]}`;
  }

  /** The best lift typed for this exercise, as the plan's starting point (21.24): "starts lighter than your 100 kg × 5": the workout plans about 10% under it, so no weight is promised here.
   *  Not a guessed first weight, which could disagree with the workout's own plan. */
  function startsFrom(name: string): string | null {
    if (!experienced || answers.fresh) return null;
    const row = answers.lifts.find((l) => l.name.trim().toLowerCase() === name.trim().toLowerCase());
    const w = Number((row?.weight ?? "").replace(",", ".")), r = Number(row?.reps ?? "");
    return w > 0 && r > 0 ? `starts lighter than your ${formatWeight(fromDisplayWeight(w, unit), unit)} × ${r}` : null;
  }
</script>

{#snippet header(extra?: import("svelte").Snippet)}
  <div class="flex items-center justify-between min-h-11">
    <button type="button" class="flex items-center gap-1 min-h-11 text-sm text-muted-foreground" onclick={() => go(prevStep(step))}>
      <ArrowLeft class="h-4 w-4" /> Back
    </button>
    {@render extra?.()}
  </div>
  <!-- One bar, not a segment per step: the step count is only known as the answers come in, and segments
       went 4, 7, 6 in one setup (agent rounds 24 and 26). -->
  <div class="mt-2 mb-7 h-1 rounded-full bg-muted" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={progress[1]} aria-valuenow={progress[0]} aria-valuetext={stepLabel}>
    <div class="h-1 rounded-full bg-primary transition-[width] duration-300" style="width: {Math.round((progress[0] / progress[1]) * 100)}%"></div>
  </div>
{/snippet}

<main class="flex flex-col min-h-screen bg-background text-foreground">
  {#if step === 0}
    <div class="flex flex-col flex-1 items-center justify-center gap-9 px-8 text-center" in:fade={{ duration: 150 }}>
      <div class="flex flex-col items-center gap-4">
        <!-- The app icon as it is on the home screen, the same in both themes. -->
        <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0e0e10] text-[#e1e5eb]">
          <Logo size={30} tone="dark" />
        </div>
        <div>
          <h1 class="text-3xl font-bold tracking-tight">LogIt</h1>
          <p class="mt-2 text-[15px] text-muted-foreground">Get stronger every week,<br />without guessing the weights.</p>
        </div>
      </div>
      <div class="flex flex-col gap-2.5 w-full max-w-[300px] text-left text-sm text-muted-foreground">
        <p class="flex items-center gap-2.5"><span class="font-semibold text-foreground">✓</span> Know what to lift, every set</p>
        <p class="flex items-center gap-2.5"><span class="font-semibold text-foreground">✓</span> See yourself getting stronger, week by week</p>
        <p class="flex items-center gap-2.5"><span class="font-semibold text-foreground">✓</span> Start in under a minute, no account needed</p>
      </div>
      <div class="flex flex-col gap-3 w-full max-w-[300px]">
        <button type="button" class="h-12 rounded-lg bg-primary text-primary-foreground text-[15px] font-medium" onclick={() => go(1)}>
          Get started
        </button>
        <!-- A notebook: no plan and nothing suggested. -->
        <div class="flex flex-col gap-1.5">
          <button type="button" class="h-12 rounded-lg border border-border text-[15px] font-medium disabled:opacity-60" disabled={loggingOnly} onclick={() => void justLog()}>
            Just log my workouts
          </button>
          <p class="text-[13px] leading-snug text-muted-foreground">No plan and no suggested weights. A notebook for what you did. You can turn planning on later.</p>
        </div>
        <button type="button" class="h-12 rounded-lg border border-border text-[15px] font-medium" onclick={() => goto("/auth?mode=login")}>
          I already have an account
        </button>
        <!-- A LogIt backup file, without an account (bug hunt 9.5): the import screen restores it. -->
        <button type="button" class="h-11 rounded-lg text-sm font-medium text-muted-foreground" onclick={() => { fromWelcome = true; go(8); }}>
          Restore a backup
        </button>
      </div>
    </div>

  {:else if step === 1}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      {#if coachingReady}
        <div class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3 text-sm">
          <span><b class="font-semibold">Coaching is set up.</b> Now your own training.</span>
          <button type="button" class="min-h-11 shrink-0 rounded-[10px] border border-border bg-background px-3 font-medium" onclick={skipToClients}>Skip</button>
        </div>
      {/if}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">What do you want from training?</h1>
      <p class="text-sm text-muted-foreground mb-6">Your plan and weights are built around it.</p>
      <div class="flex flex-col gap-2">
        {#each GOALS as goal (goal)}
          <button type="button" aria-pressed={answers.goal === goal}
            class="flex flex-col gap-0.5 min-h-[66px] rounded-xl px-4 py-3 text-left {answers.goal === goal ? 'border-2 border-primary bg-muted/50' : 'border border-border'}"
            onclick={() => pickGoal(goal)}>
            <span class="text-base font-semibold">{GOAL_LABELS[goal].title}</span>
            <span class="text-sm text-muted-foreground">{GOAL_LABELS[goal].blurb}</span>
          </button>
        {/each}
      </div>
      {#if !coachingReady}<div class="mt-4 grid grid-cols-2 gap-2">
        <button type="button" class="min-h-11 rounded-[10px] bg-muted text-sm font-medium" onclick={() => goto("/onboarding/coaching")}>I coach people</button>
        <button type="button" class="min-h-11 rounded-[10px] bg-muted text-sm font-medium" onclick={() => goto("/onboarding/coach")}>I have a coach</button>
        <button type="button" class="col-span-2 min-h-11 rounded-[10px] bg-muted text-sm font-medium disabled:opacity-60" disabled={loggingOnly} onclick={() => void justLog()}>I just want to log</button>
      </div>{/if}
    </div>

  {:else if step === 2}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      <p class="text-[13px] font-semibold text-muted-foreground mb-1.5"><span class="sr-only">{"Your goal: "}</span>{echo}</p>
      <h1 class="text-2xl font-bold leading-tight mb-6">How long have you been lifting?</h1>
      <div class="flex flex-col gap-2.5">
        {#each EXPERIENCE as e (e.id)}
          <button type="button" aria-pressed={answers.experience === e.id}
            class="flex flex-col gap-0.5 min-h-16 rounded-xl px-4 py-3.5 text-left {answers.experience === e.id ? 'border-2 border-primary bg-muted/50' : 'border border-border'}"
            onclick={() => pickExperience(e.id)}>
            <span class="text-base font-semibold">{e.title}</span>
            <span class="text-sm text-muted-foreground">{e.blurb}</span>
          </button>
        {/each}
      </div>
    </div>

  {:else if step === 3 && competes}
    <!-- F1: a competitor picks how they train (round 30, Ciara got Upper / Lower with curls), the days, and a meet. -->
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">How do you want to train?</h1>
      <p class="text-sm text-muted-foreground mb-5">You said you compete in powerlifting.</p>
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="How do you want to train?">
        {#each [["powerlifting", "Powerlifting", `Squat, bench and deadlift each 2× a week, a few accessories.${answers.fresh ? "" : " Weights from your best lifts."}`], ["upperlower", "Upper / Lower", "General strength and size."], ["own", "My own program", "You follow a coach's sheet or your own. Type it in or import it after this."]] as [id, title, blurb] (id)}
          {@const on = (answers.trainAs ?? "powerlifting") === id}
          <button type="button" role="radio" aria-checked={on}
            class="flex flex-col gap-0.5 min-h-[60px] rounded-xl px-4 py-3 text-left transition-colors {on ? 'border-2 border-primary bg-muted/50' : 'border border-border'}"
            onclick={() => save({ trainAs: id as "powerlifting" | "upperlower" | "own" })}>
            <span class="flex items-center justify-between gap-2"><span class="text-base font-semibold">{title}</span>{#if id === "powerlifting"}<span class="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">Suggested</span>{/if}</span>
            <span class="text-sm text-muted-foreground">{blurb}</span>
          </button>
        {/each}
      </div>
      <div class="mt-5 flex flex-col gap-2">
        <span class="text-sm font-medium" id="which-days">Which days?</span>
        <div class="flex flex-wrap gap-1.5" role="group" aria-labelledby="which-days">
          {#each WEEK_CHIPS as wd (wd)}
            <button type="button" class="{chip(pickedDays.includes(wd))} min-w-11" aria-pressed={pickedDays.includes(wd)} aria-label={WEEKDAY_NAMES[wd]} onclick={() => toggleDay(wd)}>{WEEKDAY_NAMES[wd]!.slice(0, 3)}</button>
          {/each}
        </div>
      </div>
      <div class="mt-5 flex flex-col gap-2">
        {#if addingMeet}
          <div class="flex flex-col gap-1.5" transition:fade={{ duration: 150 }}>
            <span class="text-sm font-medium">Meet day</span>
            <div class="flex items-center gap-2">
              <DateField bind:value={meetIso} minIso={new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10)} aria-label="Meet day" class="h-11 flex-1" />
              <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-border text-muted-foreground" aria-label="No meet" onclick={() => { addingMeet = false; meetIso = undefined; }}><X class="h-4 w-4" /></button>
            </div>
            <span class="text-[13px] text-muted-foreground">{meetWeeks ? `${meetWeeks} weeks away. A season to it: build, peak and a light meet week.` : "Your season ends on it: build, peak and a light meet week."}</span>
          </div>
        {:else}
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm">Got a meet coming up?</span>
            <button type="button" class="h-10 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => (addingMeet = true)}>Add the date</button>
          </div>
        {/if}
      </div>
      <div class="flex-1 min-h-6"></div>
      {#if error}<p class="mb-2 text-sm text-destructive" role="alert">{error}</p>{/if}
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
        disabled={!pickedDays.length || busy !== null} onclick={() => void continueTraining()}>
        {#if busy === "own"}<Spinner class="h-4 w-4" />{/if}
        Continue
      </button>
    </div>

  {:else if step === 3}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      <p class="text-[13px] font-semibold text-muted-foreground mb-1.5"><span class="sr-only">{"Your goal: "}</span>{echo}</p>
      <h1 class="text-2xl font-bold leading-tight mb-6">How many days a week can you train?</h1>
      <div class="flex flex-col gap-2.5">
        {#each DAYS as d (d.days)}
          <button type="button" aria-pressed={answers.days === d.days}
            class="flex items-center justify-between min-h-14 rounded-xl px-4 text-left {answers.days === d.days ? 'border-2 border-primary bg-muted/50' : 'border border-border'}"
            onclick={() => pickDays(d.days)}>
            <span class="text-base font-semibold">{d.label}</span>
            <span class="text-[13px] text-muted-foreground">{d.blurb}</span>
          </button>
        {/each}
      </div>
      <button type="button" class="mt-2 min-h-11 text-sm text-muted-foreground" onclick={() => pickDays(3)}>
        Not sure? Start with 3, change it any time
      </button>
    </div>

  {:else if step === 5}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">Bring your training with you</h1>
      <p class="text-sm text-muted-foreground mb-6">LogIt plans from your real numbers, not from zero.</p>
      <div class="flex flex-col gap-2.5">
        <button type="button" class="flex flex-col gap-0.5 min-h-[72px] rounded-xl bg-primary px-4 py-3.5 text-left text-primary-foreground" onclick={() => go(8)}>
          <span class="text-base font-semibold">Import my history</span>
          <span class="text-sm opacity-80">Every workout, set and PR, from a spreadsheet</span>
        </button>
        <button type="button" class="flex flex-col gap-0.5 min-h-16 rounded-xl border border-border px-4 py-3 text-left" onclick={() => go(6)}>
          <span class="text-base font-semibold">Just enter my best lifts</span>
          <span class="text-sm text-muted-foreground">A recent heavy set or a max, for the lifts you care about</span>
        </button>
        <!-- A real button like its neighbours, not grey text (seen 2026-12-01). -->
        <button type="button" class="flex min-h-12 items-center rounded-xl border border-border px-4 text-left text-sm font-medium" onclick={startFresh}>
          Start fresh
        </button>
      </div>
    </div>

  {:else if step === 6}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {#snippet unitToggle()}
        <div class="grid grid-cols-2 rounded-lg bg-muted p-[3px]" role="group" aria-label="Units">
          {#each [["kg", "kg"], ["lbs", "lb"]] as [u, label] (u)}
            <button type="button" aria-pressed={unit === u}
              class="h-8 min-w-11 rounded-md text-[13px] transition-colors {unit === u ? 'bg-background font-semibold shadow-sm' : 'font-medium text-muted-foreground'}"
              onclick={() => { profile.save({ weightUnit: u as "kg" | "lbs" }); equipment.matchUnit(u as "kg" | "lbs"); }}>{label}</button>
          {/each}
        </div>
      {/snippet}
      {@render header(unitToggle)}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">Your best lifts</h1>
      <p class="text-sm text-muted-foreground mb-5">A recent heavy set is enough, a max works too. Your first sets are planned from these.</p>
      <ul class="flex flex-col rounded-xl border border-border">
        {#each answers.lifts as lift, i (lift.name)}
          {@const max = liftMax(lift)}
          <li class="grid grid-cols-[minmax(0,1fr)_68px_10px_50px_36px] items-center gap-1.5 py-2.5 pl-3.5 pr-1.5 {i > 0 ? 'border-t border-border' : ''}" transition:fade={{ duration: 150 }}>
            <div class="flex min-w-0 flex-col gap-0.5">
              <label for="lift-{i}" class="truncate text-[15px] font-semibold">{lift.name}</label>
              <span class="text-xs {max ? 'text-green-700 dark:text-green-400' : 'text-muted-foreground'}">{max ?? "Leave empty to skip"}{#if isBwLift(lift) && lift.weight.trim()} · {unitLabel} added{/if}</span>
            </div>
            <input id="lift-{i}" type="text" inputmode="decimal" placeholder={isBwLift(lift) ? `added ${unitLabel}` : unitLabel} value={lift.weight}
              aria-label="{lift.name} {isBwLift(lift) ? "added weight" : "weight"}, {unitLabel}"
              class="h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums"
              oninput={(e) => setLift(i, { weight: (e.currentTarget as HTMLInputElement).value })} />
            <span class="text-center text-sm text-muted-foreground" aria-hidden="true">×</span>
            <input type="text" inputmode="numeric" placeholder="reps" value={lift.reps} aria-label="{lift.name} reps"
              class="h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums"
              oninput={(e) => setLift(i, { reps: (e.currentTarget as HTMLInputElement).value })} />
            <button type="button" class="flex h-11 w-9 items-center justify-center text-muted-foreground" aria-label="Remove {lift.name}"
              onclick={() => save({ lifts: answers.lifts.filter((_, j) => j !== i) })}>
              <X class="h-4 w-4" />
            </button>
          </li>
        {/each}
      </ul>
      {#if addingLift}
        <div class="mt-2.5" transition:fade={{ duration: 150 }}>
          <ExerciseSearchInput clearOnConfirm placeholder="e.g. Front Squat" onConfirm={(sel) => void addLift(sel)} />
        </div>
      {:else}
        <button type="button" class="mt-2.5 flex h-12 items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-muted-foreground/50 text-sm font-medium"
          onclick={() => (addingLift = true)}>
          <Plus class="h-4 w-4" /> Add a lift
        </button>
      {/if}
      <div class="flex-1 min-h-6"></div>
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold" onclick={() => void commitLifts()}>Continue</button>
      <button type="button" class="mt-2 h-11 rounded-[10px] border border-border text-sm font-medium" onclick={startFresh}>Skip, I'll pick weights in my first workout</button>
    </div>

  {:else if step === 8}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      <!-- A CSV shared to LogIt before onboarding was done is opened here ("onboarding"). -->
      <ImportFlow adoptUnit onexit={() => { go(fromWelcome ? 0 : 5); fromWelcome = false; }} ondone={() => void afterImport()} onrestored={() => { resetTours(); onboarding.complete(); }} shared="onboarding" />
    </div>

  {:else if step === 9}
    <div class="flex flex-col flex-1 gap-3.5 px-5 pt-12 pb-7" in:fade={{ duration: 150 }}>
      {#if history}
        <div>
          <p class="mb-1 text-[13px] font-semibold text-muted-foreground">Your history, imported</p>
          <h1 class="text-2xl font-bold leading-tight">
            {years >= 1 ? `${years >= 1.5 ? Math.round(years) : 1} year${years >= 1.5 ? "s" : ""} of training, all here` : `${history.workouts} workouts, all here`}
          </h1>
        </div>
        <div class="grid grid-cols-3 gap-2">
          {#each [[history.workouts, "workouts"], [history.prs, "PRs found"], [history.exercises, "exercises"]] as [n, label] (label)}
            <div class="rounded-[10px] bg-muted p-2.5 text-center"><p class="text-xl font-bold tabular-nums">{n}</p><p class="text-xs text-muted-foreground">{label}</p></div>
          {/each}
        </div>
        {#if history.lifts.length}
          <div class="flex flex-col rounded-xl border border-border">
            <div class="flex items-baseline justify-between px-3.5 pt-3 pb-1">
              <span class="text-sm font-semibold">Estimated max{history.lifts[0]!.months.length > 1 ? `, best each month since ${new Date(history.lifts[0]!.months[0]!.monthMs).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}` : ""}</span>
              <span class="text-xs text-muted-foreground">{unitLabel}</span>
            </div>
            {#each history.lifts as lift (lift.name)}
              {@const gain = Math.round(toDisplay(lift.lastKg - lift.firstKg))}
              <div class="grid grid-cols-[92px_minmax(0,1fr)_88px] items-center gap-2 px-3.5 py-2">
                <span class="truncate text-sm">{lift.name}</span>
                <svg viewBox="0 0 120 28" class="h-7 w-full" role="img" aria-label="{lift.name} estimated max, best each month, {Math.round(toDisplay(lift.firstKg))} to {Math.round(toDisplay(lift.lastKg))} {unitLabel}">
                  <polyline points={sparkPoints(lift.months.map((m) => m.kg))} fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="text-right text-sm tabular-nums"><strong>{Math.round(toDisplay(lift.lastKg))}</strong>{#if gain > 0} <span class="text-xs text-green-700 dark:text-green-400">+{gain}</span>{/if}</span>
              </div>
            {/each}
            {#if history.bigThree}
              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3.5 py-3 text-sm">
                <span>Total <strong class="tabular-nums">{Math.round(toDisplay(history.bigThree.totalKg))} {unitLabel}</strong></span>
                {#if dots != null && bodyweightKg}
                  <span>DOTS <strong class="tabular-nums">{dots}</strong> <span class="text-muted-foreground">at {Math.round(toDisplay(bodyweightKg) * 10) / 10} {unitLabel}</span></span>
                {:else if !askingDots}
                  <button type="button" class="min-h-9 rounded-lg border border-border px-3 text-[13px] font-medium" onclick={() => { bodyweightInput = bodyweightKg ? String(Math.round(toDisplay(bodyweightKg) * 10) / 10) : ""; askingDots = true; }}>Add DOTS</button>
                {/if}
              </div>
              {#if askingDots}
                <div class="flex flex-col gap-2.5 border-t border-border px-3.5 py-3" transition:fade={{ duration: 150 }}>
                  <p class="text-[13px] text-muted-foreground">DOTS compares totals across bodyweights. It needs yours and which formula to use.</p>
                  <label class="flex items-center justify-between gap-3 text-sm">
                    Your bodyweight
                    <span class="flex items-center gap-1.5">
                      <input type="text" inputmode="decimal" bind:value={bodyweightInput} placeholder={unit === "lbs" ? "lb" : "kg"}
                        class="h-10 w-20 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums" />
                      <span class="text-xs text-muted-foreground">{unitLabel}</span>
                    </span>
                  </label>
                  <div class={segmentTrack} role="group" aria-label="DOTS formula">
                    <button type="button" aria-pressed={dotsFormula === "men"} class={segment(dotsFormula === "men")} onclick={() => (dotsFormula = "men")}>Men's</button>
                    <button type="button" aria-pressed={dotsFormula === "women"} class={segment(dotsFormula === "women")} onclick={() => (dotsFormula = "women")}>Women's</button>
                  </div>
                  <button type="button" class="h-10 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    disabled={!(Number(bodyweightInput.replace(",", ".")) > 0) || !dotsFormula} onclick={() => void saveDots()}>Show DOTS</button>
                </div>
              {/if}
            {/if}
          </div>
        {/if}
        {#if detected}
          <div class="flex flex-col gap-2 rounded-xl bg-muted p-3.5">
            <span class="text-sm font-semibold">We found your split</span>
            <span class="text-sm text-muted-foreground">{detected.daysPerWeek} day{detected.daysPerWeek === 1 ? "" : "s"} a week: {detected.days.map((d) => d.name).join(", ")}, from your last 6 weeks.</span>
            <div class="flex gap-2">
              <button type="button" class="h-11 flex-1 rounded-lg bg-primary text-sm font-medium text-primary-foreground" onclick={() => void keepSplit()}>Keep it</button>
              <button type="button" class="h-11 flex-1 rounded-lg border border-border bg-background text-sm font-medium" onclick={() => void changeSplit()}>Change it</button>
            </div>
          </div>
        {:else}
          <div class="flex-1"></div>
          <button type="button" class="h-[52px] rounded-[10px] bg-primary text-base font-semibold text-primary-foreground" onclick={() => void changeSplit()}>Continue</button>
        {/if}
      {:else}
        <Spinner class="mx-auto mt-24 h-6 w-6 text-muted-foreground" />
      {/if}
    </div>

  {:else if step === 10}
    <!-- B32: nothing picked for them; Skip is Not now. -->
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {#snippet skip()}<button type="button" class="min-h-11 text-sm font-medium" onclick={() => { save({ blocks: "no" }); go(7); }}>Skip</button>{/snippet}
      {@render header(skip)}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">Train in blocks?</h1>
      <p class="text-sm text-muted-foreground mb-5">Many lifters past their first couple of years run a few weeks, then an easier week. You can turn this on or off any time.</p>
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="Train in blocks?">
        {#each [["deload", "Yes, 4 weeks then a deload", `Your ${historySplit?.name ?? plan?.name ?? ""} plan, with an easier 5th week`], ["when-needed", "Deload when I need it", "LogIt asks when your lifts stop moving"], ["no", "Not now", "Your plan repeats week to week"]] as [id, title, blurb] (id)}
          <button type="button" role="radio" aria-checked={answers.blocks === id}
            class="flex items-start gap-3 min-h-[60px] rounded-xl px-3.5 py-3 text-left {answers.blocks === id ? 'border-2 border-primary bg-muted/50' : 'border border-border'}"
            onclick={() => save({ blocks: id as "deload" | "when-needed" | "no" })}>
            <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {answers.blocks === id ? 'border-primary' : 'border-input'}">{#if answers.blocks === id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
            <span class="flex flex-col"><span class="text-[15px] font-semibold">{title}</span><span class="text-[13px] text-muted-foreground">{blurb}</span></span>
          </button>
        {/each}
      </div>
      <p class="mt-4 text-[13px] text-muted-foreground">Nothing is picked for you. Skip is the same as Not now.</p>
      <div class="flex-1 min-h-6"></div>
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold disabled:opacity-50" disabled={!answers.blocks} onclick={() => go(7)}>Continue</button>
    </div>
  {:else if step === 7 && (historySplit || (plan && firstDay))}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" in:fade={{ duration: 150 }}>
      {@render header()}
      <h1 class="text-2xl font-bold leading-tight mb-1.5">Train your way</h1>
      <p class="text-sm text-muted-foreground mb-5">Pick what sets the weights. You can change it for any exercise later.</p>
      <div class="flex flex-col gap-2">
        {#each TRAINING_STYLES as t (t.id)}
          <button type="button" aria-pressed={answers.style === t.id}
            class="flex flex-col gap-0.5 min-h-[60px] rounded-xl px-3.5 py-3 text-left transition-colors {answers.style === t.id ? 'border-2 border-primary bg-muted/50' : t.id === 'own' ? 'border border-dashed border-muted-foreground/60' : 'border border-border'}"
            onclick={() => save({ style: t.id })}>
            <span class="flex w-full items-center justify-between gap-2">
              <span class="text-[15px] font-semibold">{t.title}</span>
              {#if t.id === "adaptive"}<span class="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Recommended</span>{/if}
            </span>
            <span class="text-[13px] text-muted-foreground">{t.blurb}</span>
          </button>
        {/each}
      </div>
      <div class="flex-1 min-h-6"></div>
      <div class="sticky bottom-0 -mx-6 -mb-7 flex flex-col bg-background px-6 pt-2 pb-[calc(1.75rem+env(safe-area-inset-bottom))]"><!-- pinned so the primary action never sits below the fold -->
      {#if error}<p class="mb-2 text-sm text-destructive" role="alert">{error}</p>{/if}
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
        disabled={busy !== null} onclick={() => void startNow()}>
        {#if busy === "start"}<Spinner class="h-4 w-4" />{/if}
        {answers.style === "own" ? "Set up my rules" : `Start ${startName} now`}
      </button>
      <button type="button" class="min-h-11 text-sm text-muted-foreground" disabled={busy !== null} onclick={() => void startLater()}>
        I'll start later
      </button>
      </div>
    </div>

  {:else if plan && firstDay}
    <div class="flex flex-col flex-1 px-6 pt-10 pb-7" aria-busy={building} in:fade={{ duration: 150 }}>
      {@render header()}
      <p class="text-[13px] font-semibold text-muted-foreground mb-1.5">Your plan</p>
      <h1 class="text-2xl font-bold leading-tight mb-3">{echo} in {plan.daysPerWeek} days a week</h1>
      <div class="flex flex-wrap gap-2 mb-3.5">
        <Select.Root type="single" value={answers.equipment} onValueChange={(v) => save({ equipment: v as PlanEquipment })}>
          <Select.Trigger size="sm" class="rounded-full bg-background text-[13px] font-medium" aria-label="Equipment">{EQUIPMENT_LABELS[answers.equipment]}</Select.Trigger>
          <Select.Content>
            {#each Object.entries(EQUIPMENT_LABELS) as [id, label] (id)}<Select.Item value={id} {label} />{/each}
          </Select.Content>
        </Select.Root>
        <Select.Root type="single" value={String(answers.minutes)} onValueChange={(v) => save({ minutes: Number(v) as PlanLength })}>
          <Select.Trigger size="sm" class="rounded-full bg-background text-[13px] font-medium" aria-label="Workout length">{LENGTH_LABELS[answers.minutes]}</Select.Trigger>
          <Select.Content>
            {#each Object.entries(LENGTH_LABELS) as [id, label] (id)}<Select.Item value={id} {label} />{/each}
          </Select.Content>
        </Select.Root>
      </div>

      <div class="flex flex-col gap-3 rounded-xl border border-border p-4">
        <div class="flex items-baseline justify-between gap-3">
          <span class="text-base font-semibold">{plan.name}</span>
          <button type="button" class="-my-2 h-11 shrink-0 rounded-[10px] border border-border px-3.5 text-[13px] font-medium" aria-expanded={showOtherPlans} onclick={() => (showOtherPlans = !showOtherPlans)}>
            {showOtherPlans ? "Hide" : "Other plans"}
          </button>
        </div>
        <!-- Read as "Monday: Full Body A, Tuesday: rest…", not the letters (21.16). -->
        <ul class="grid grid-cols-7 gap-1 text-center" aria-label="Training days">
          {#each WEEK as wd, i (wd)}
            {@const day = plan.days.find((d) => d.weekday === wd)}
            <li>
              <button type="button" class="flex min-h-11 w-full flex-col gap-1 text-[11px] text-muted-foreground" aria-pressed={!!day} aria-label="{WEEKDAY_NAMES[wd]}: {day ? day.name : 'rest'}" disabled={building} onclick={() => togglePlanDay(wd)}>
                <span aria-hidden="true">{WEEK_LETTERS[wd]}</span>
                <span aria-hidden="true" class="h-7 w-full rounded-md flex items-center justify-center text-[11px] font-semibold transition-colors motion-reduce:transition-none {day ? (i % 2 ? 'bg-primary/80 text-primary-foreground' : 'bg-primary text-primary-foreground') : 'bg-muted'}">
                  {#if day && !building}{day.short}{/if}
                </span>
              </button>
            </li>
          {/each}
        </ul>
        <p class="text-[13px] text-muted-foreground">Tap a day to change which days you train.</p>
        {#if showOtherPlans}
          <ul class="flex flex-col border-t border-border pt-2">
            {#each otherPlanKinds(plan.kind) as other (other.kind)}
              <li>
                <button type="button" class="flex w-full min-h-11 items-center justify-between text-left text-sm"
                  onclick={() => { save({ kind: other.kind, ...(competes ? {} : { weekdays: undefined }) }); showOtherPlans = false; }}>
                  <span class="font-medium">{other.name}</span>
                  <span class="text-muted-foreground">{other.daysPerWeek} days</span>
                </button>
              </li>
            {/each}
            <li>
              <button type="button" class="flex w-full min-h-11 items-center text-left text-sm font-medium" disabled={busy !== null} onclick={() => void buildMyOwn()}>
                Build my own
              </button>
            </li>
          </ul>
        {/if}
      </div>

      <div class="mt-4 flex flex-col gap-2 rounded-xl bg-muted p-4">
        <!-- The length is the chip above; a second "about 40 min" for the same thing read as a contradiction (21.16). -->
        <p class="text-sm font-semibold">First up: {firstDay.name}</p>
        {#if firstDay.weekday !== undefined && firstDay.weekday !== new Date().getDay()}
          <!-- Call A (round 30, Dev: Wednesday shows B on the row but "First up: A"): say why. -->
          <p class="-mt-1 text-[13px] text-muted-foreground">Usually {WEEKDAY_NAMES[firstDay.weekday]}. Your first workout is the first day, whenever you start; the days after keep their order.</p>
        {/if}
        <ul class="flex flex-col gap-1.5 text-sm">
          {#each firstDay.exercises as ex, i (ex.name)}
            {#if building}
              <li aria-hidden="true" class="h-5 rounded bg-background/70 animate-pulse" style="animation-delay: {i * 120}ms"></li>
            {:else}
              <li class="flex justify-between gap-3" in:fade={{ duration: 120, delay: i * 60 }}>
                <span>{ex.name}</span><span class="text-right text-muted-foreground tabular-nums">{setsLabel(ex)}{#if startsFrom(ex.name)}<span class="block text-xs">{startsFrom(ex.name)}</span>{/if}</span>
              </li>
            {/if}
          {/each}
        </ul>
      </div>

      <div class="flex-1 min-h-6"></div>
      <div class="sticky bottom-0 -mx-6 -mb-7 flex flex-col bg-background px-6 pt-2 pb-[calc(1.75rem+env(safe-area-inset-bottom))]"><!-- pinned so the primary action never sits below the fold -->
      {#if error}<p class="mb-2 text-sm text-destructive" role="alert">{error}</p>{/if}
      {#if experienced}
        <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold disabled:opacity-60"
          disabled={building} onclick={() => go(meetSet ? 7 : 10)}>Continue</button>
      {:else}
        <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          disabled={busy !== null || building} onclick={() => void startNow()}>
          {#if busy === "start"}<Spinner class="h-4 w-4" />{/if}
          Start {firstDay.name} now
        </button>
        <button type="button" class="min-h-11 text-sm text-muted-foreground" disabled={busy !== null} onclick={() => void startLater()}>
          I'll start later
        </button>
      {/if}
      </div>
    </div>
  {/if}
</main>
