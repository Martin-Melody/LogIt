<script lang="ts" module>
  // Blocks re-planned onto the place's machine this run (see replanForMachine), so going back to
  // the workout screen doesn't re-plan over weights typed since.
  const replanned = new Set<string>();
</script>

<script lang="ts">
  import { ChevronRight } from "lucide-svelte";
  import { workoutWeek } from "@logit/core/domain/workout";
  import { sessionWeekType } from "@logit/core/domain/weekTypes";
  import { planText } from "@logit/core/domain/planText";
  import WorkingWeight from "$lib/features/howto/WorkingWeight.svelte";
  import { showsHowTos } from "$lib/features/howto/howtos";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { getCoachProgramRepo } from "$lib/data/repoProvider";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";
  import { kit, setKit } from "$lib/features/kit/kit";
  import { sendMessage } from "$lib/usecases/messages/sendMessage";
  import { carriedWeight } from "./carryWeight";
  import { openAllSignal } from "$lib/features/session/openAll";
  import { effortOpenIn, firstAskFor, foldFor, lastTick, supersetAsk } from "$lib/features/session/stage";
  import FinishSetupCard from "$lib/features/exercise/FinishSetupCard.svelte";
  import { needsSetup } from "@logit/core/domain/exerciseGuess";
  import { hasStartingLift } from "$lib/features/onboarding/startingLifts";
  import { ChevronDown, MapPin, Plus, Rows3 } from "lucide-svelte";
  import { toast } from "$lib/components/ui/sonner/index";

  import type { StrengthBlockData, SetEntry, SessionBlock, WorkoutSession } from "@logit/core/domain/workout";
  import {
    addSet,
    addWarmupSets,
    updateSet,
    removeSet,
    swapRestOfExercise,
    isContinuationSet,
    setTypeMeta,
    applySetPlan,
    restForSet,
    clearOtherRests,
    planRestFromFirstSet,
    replanAfterSet,
    replanForOrder,
    useReplan,
    shortBy,
    isUntouchedPlannedSet,
    getExercises,
    stepUpAfterEasySet,
    machineToday,
    useMachineToday,
    supersetOffer,
  } from "@logit/core/domain/workout";
  import { suggestionToPlan } from "@logit/core/domain/progression";
  import { warmupSets } from "@logit/core/domain/warmup";
  import { platesPerSide } from "@logit/core/domain/plates";
  import { machineWeightsKg, snapToMachine } from "@logit/core/domain/machine";
  import { equipment } from "$lib/stores/equipment.store";
  import { createId } from "@logit/core/domain/ids";
  import { getSuggestion } from "@logit/core/usecases/progression/getSuggestion";
  import { planning } from "$lib/stores/planning.store";
  import { dismissProgressionNudge } from "@logit/core/usecases/progression/dismissProgressionNudge";
  import { acceptRepRangeExperiment } from "@logit/core/usecases/progression/acceptRepRangeExperiment";
  import { getExerciseHistory } from "@logit/core/usecases/progression/getExerciseHistory";
  import { getExerciseProgressionSettings } from "@logit/core/usecases/progression/exerciseProgressionSettings";
  import { asksEffort, type ExerciseAskEffort } from "@logit/core/domain/effortQuestion";
  import { progressionRevision } from "$lib/progression/store";
  import { lightenSession, todaysEffort } from "@logit/core/domain/lighter";
  import { groupLabel, lighterGroups, lighterPick, lighterTags, loadLighterTags } from "$lib/features/lighter/lighterBlocks";
  import { playSound } from "$lib/features/sound/sounds";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { currentSession } from "$lib/stores/currentSession.store";
  import type { ProgressionOutput } from "@logit/core/domain/progression";
  import type { BlockBaseProps, GripAction } from "$lib/features/session/blocks/types";
  import { getExerciseRepo } from "$lib/data/repoProvider";
  import type { Exercise, ExerciseType, Machine } from "@logit/core/domain/exercise";
  import { barbellFor, chosenMachine, missingKit, dumbbellWeightsKg, effectiveMachine, machinesFor, usesMachine, type ExtraLoad, type Place, type PlaceMachine } from "@logit/core/domain/place";
  import { placesStore } from "$lib/features/places/places.svelte";
  import { goto } from "$app/navigation";
  import { formatLoad, formatWeight } from "@logit/core/domain/units";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import MachinePickerSheet from "$lib/features/places/MachinePickerSheet.svelte";
  import MachineEditorSheet from "$lib/features/places/MachineEditorSheet.svelte";
  import WhereTodaySheet from "$lib/features/places/WhereTodaySheet.svelte";
  import WeightPickerSheet from "$lib/features/places/WeightPickerSheet.svelte";
  import AtTheTopCard from "$lib/features/places/AtTheTopCard.svelte";
  import { loadsFor, type WeightSource } from "$lib/features/places/weightSource";
  import { getLoadMode, effectiveLoadKg } from "@logit/core/domain/bodyweight";
  import { repsAtLoad } from "@logit/core/domain/oneRepMax";
  import { profileBodyweightKg } from "$lib/features/bodyweight/bodyweight";

  import { get } from "svelte/store";
  import { onDestroy, untrack } from "svelte";
  import { profile } from "$lib/stores/profile.store";
  import { reveal, popIn } from "$lib/transitions";
  import ExerciseCard from "$lib/features/session/ui/ExerciseCard.svelte";
  import SetsTableHeader from "$lib/features/session/ui/SetsTableHeader.svelte";
  import SetRow from "$lib/features/session/ui/SetRow.svelte";
  import SwipeRevealRow from "$lib/features/session/ui/SwipeRevealRow.svelte";
  import SetOptionsSheet from "$lib/features/session/ui/SetOptionsSheet.svelte";
  import EffortPrompt from "$lib/features/session/ui/EffortPrompt.svelte";
  import { announce } from "$lib/platform/announce.svelte";
  import { nextSetsText, setDoneText } from "$lib/features/session/setAnnouncements";
  import { holdInPlace } from "$lib/features/session/ui/holdInPlace";
  import ActionSheet, { type ActionItem } from "$lib/components/ActionSheet.svelte";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import RestPickerSheet from "$lib/features/session/ui/RestPickerSheet.svelte";
  import { setsLine } from "$lib/features/session/planFormat";
  import { addButton } from "$lib/components/ui/choice";
  import { ArrowDownUp, ArrowLeftRight, ChartLine, Flame, Link2, Rows3 as MachineIcon, Timer, Trash2 } from "lucide-svelte";
  import SwapSheet from "$lib/features/session/ui/SwapSheet.svelte";
  import { getSplit } from "$lib/usecases/Splits/getSplit";
  import { saveSplit } from "$lib/usecases/Splits/saveSplit";
  import CoachSwapSheet from "$lib/features/session/ui/CoachSwapSheet.svelte";
  import { swapTargetFor, type SwapTarget } from "@logit/core/domain/swaps";
  import { coachFor, type CachedCoach } from "$lib/features/coaching/coachCache.svelte";
  import ExerciseDetailSheet from "$lib/features/exercise/components/ExerciseDetailSheet.svelte";
  import CoachWords from "$lib/features/session/ui/CoachWords.svelte";
  import { justAdded } from "../justAdded";

  const {
    blockId,
    data,
    saving,
    grouped = false,
    groupRestMs,
    round,
    roundLabel,
    stage,
    gripAction,
    onGroup,
    onReorder,
    onDelete,
    onMutate,
  }: BlockBaseProps<StrengthBlockData> = $props();

  let suggestion = $state<ProgressionOutput | null>(null);
  // Back in a workout after the app was closed: the exercise you were on is open, not hidden.
  const resumingHere = untrack(() => {
    const s = get(currentSession);
    const exercises = s ? getExercises(s) : [];
    const current = exercises.find((e) => e.sets.some((x) => !x.completed && x.setType !== "warmup"));
    return current?.id === blockId && exercises.some((e) => e.sets.some((x) => x.completed));
  });
  const freshlyAdded = untrack(() => justAdded.delete(blockId));
  let collapsed = $state(
    untrack(() => stage)
      ? !freshlyAdded && foldFor(untrack(() => stage)!, get(profile).blocksCollapsedByDefault)
      : get(profile).blocksCollapsedByDefault && !resumingHere && !freshlyAdded,
  );

  // Done and upcoming blocks fold, the one you're on opens (stage.ts); a tap overrides until the stage changes.
  // Done waits while the last set's effort question is open.
  let seenStage = untrack(() => stage);
  let foldPending = false;
  $effect(() => {
    const st = stage;
    const asking = $effortOpenIn === blockId;
    untrack(() => {
      if (st && st !== seenStage) { seenStage = st; foldPending = true; }
      if (!st || !foldPending || (st === "done" && asking)) return;
      foldPending = false;
      // Straight away: folding a moment later moved the page under the next tap (agent round 24, Róisín, after
      // a 3 s wait was tried for round 23). A tap on the exercise opens it again to fix a rep.
      collapsed = foldFor(st, get(profile).blocksCollapsedByDefault);
    });
  });

  // "Open every exercise" in the workout menu.
  let seenOpenAll = get(openAllSignal);
  $effect(() => {
    const n = $openAllSignal;
    untrack(() => {
      if (n === seenOpenAll) return;
      seenOpenAll = n;
      collapsed = false;
    });
  });
  // Plan this block's sets once the suggestion arrives: on first load if it has
  // none yet, and after a swap (replacing only the planned, not-yet-done sets).
  let planPending = $state(untrack(() => data.sets.length === 0));
  let exerciseData = $state<{ id: string; machines: Machine[]; defaultMachineId?: string; exerciseType?: ExerciseType } | null>(null);
  let exercise = $state<Exercise | null>(null);
  // The workout's place (My gym): set when it started or by "Where are you today?". Sessions
  // from before places have none set, so they use today's usual place.
  const placeId = $derived($currentSession?.placeId);
  const place = $derived(placeId === undefined ? placesStore.defaultFor() : placesStore.byId(placeId));
  // Only exercises whose number comes from a machine use one (bench press is the bar and its
  // plates on any bench; Martin 2026-11-18).
  const onMachine = $derived(!!exercise && usesMachine(exercise.equipment));
  const placeMachines = $derived(place && exercise && onMachine ? machinesFor(place, exercise.id) : []);
  // A machine picked in this workout is on the sets, for today only; next time starts on the usual one.
  const todayMachine = $derived(machineToday(data));
  const chosen = $derived(place && exercise && onMachine ? chosenMachine(place, exercise.id, todayMachine) : null);
  let machinePickerOpen = $state(false);
  // The machine editor over the workout (M2): a new machine (machineId null) or fixing one.
  let machineEditor = $state<{ open: boolean; machineId: string | null }>({ open: false, machineId: null });
  // Where the editor was opened from, so closing it steps back there (Martin: back goes to
  // the previous screen): "Which machine?", the exercise's "Where you do it", or the card.
  let editorFrom = $state<"picker" | "exercise" | "card">("card");
  let detailTab = $state<"auto" | "howto" | "settings">("auto");
  // "Where are you today?" asked again from the card (M1's "Not at … today?", or no place yet).
  let whereOpen = $state(false);
  // The first machine made "My gym" (M3): said once, on this card.
  let myGymNote = $state<Place | null>(null);
  // A machine picked by hand moves the sets not done yet onto it, even after some are logged.
  let forceReplan = false;
  // The last time on each machine, "59 × 10", for "Which machine?".
  let lastOnMachine = $state<Map<string, string>>(new Map());
  /** A set done on a machine in this workout: "60 × 6 today" (it isn't "not used yet", 21.41). */
  function usedToday(machineId: string): string | null {
    const x = [...data.sets].sort((a, b) => b.orderIndex - a.orderIndex).find((s) => s.completed && s.machineId === machineId && s.setType !== "warmup" && s.reps > 0);
    return x ? `${formatLoad(x.weight, get(profile).weightUnit, false, { withUnit: false })} × ${x.reps} today` : null;
  }
  const machineKinds = ["machine", "cable", "smith"];
  // Last time this exercise was performed — shown as a "prev" hint per set row.
  let prevSets = $state<SetEntry[] | null>(null);
  // Canvas HT2: how many times they've done it, and the coach's program with its how-tos.
  let timesDone = $state(99);
  let coachProgram = $state<CoachProgram | null>(null);
  $effect(() => {
    const src = $currentSession?.source;
    if (src?.kind !== "program") { coachProgram = null; return; }
    void getCoachProgramRepo().getAssignedProgram(src.parentId).then((p) => (coachProgram = p), () => (coachProgram = null));
  });
  const coachHowTo = $derived(coachProgram?.howtos?.find((h) => h.exerciseName.trim().toLowerCase() === data.exerciseName.trim().toLowerCase()) ?? null);
  let weightHelpOpen = $state(false);
  // An exercise never done before (design canvas O4): its first set is the starting point
  // the plan works from, so it says how heavy to go instead of asking for a max.
  let prevLoaded = $state(false);
  let firstTimeReps = $state(8);
  let firstTimeMin = $state(1);
  // Planned from a best lift typed in at onboarding: not a first time, no "pick a weight".
  let fromBestLift = $state(false);
  $effect(() => {
    const ex = { id: data.exerciseId, name: data.exerciseName };
    void hasStartingLift(ex).then((has) => (fromBestLift = has)).catch(() => (fromBestLift = false));
  });
  // Planned from another lift (Phase 6.2: "From your deadlift 200 × 5"): not a blank first time;
  // the plan and its reason show, and the first set checks it.
  const fromEstimate = $derived(suggestion?.change?.kind === "first" && /^From your /.test(suggestion.change.text ?? ""));
  // Planning off ("Just log"): no first-time help, nothing planned from it.
  const firstEver = $derived($planning && prevLoaded && prevSets === null && !fromBestLift && !fromEstimate);
  // The coach set this lift's weights: their numbers win, no first-time help (decision 3, Martin 2026-11-30).
  // A coach's workout says so on the session itself, before their program has loaded; their numbers can be the
  // plan or already in the boxes.
  // A program's numbers, a coach's or their own: not the app's to re-plan or "beat" (round 30, Ciara's own
  // program said "Beat these reps and your plan goes up" in its deload week).
  const fromCoach = $derived(!!$currentSession?.source?.coachId || $currentSession?.source?.kind === "program");
  // The coach's numbers as a plan, whenever it arrives (typing never changes a plan).
  const coachPlanWeights = $derived(fromCoach && data.sets.some((s) => s.setType !== "warmup" && (s.target?.weight ?? 0) > 0));
  // The coach's numbers already in the boxes: looked at once, when the exercise first shows. Looked at again
  // later, a weight the client typed counted as the coach's, hid the first-time card as the tick was tapped,
  // and the tap missed (agent round 23, T1).
  const boxWeightsNow = $derived(fromCoach && data.sets.some((s) => s.setType !== "warmup" && s.weight > 0));
  let boxWeightsAtStart = $state<boolean | null>(null);
  $effect(() => {
    const now = boxWeightsNow;
    if (untrack(() => boxWeightsAtStart) === null) boxWeightsAtStart = now;
  });
  const coachWeights = $derived(coachPlanWeights || (boxWeightsAtStart ?? boxWeightsNow));
  // In a coach's program the card asks for the coach's reps, not the app's default range (8 when they said 5).
  const coachReps = $derived(
    fromCoach ? (data.sets.find((s) => s.setType !== "warmup" && (s.target?.reps ?? 0) > 0)?.target?.reps ?? null) : null,
  );
  // A planned range ("8–12") for the header: the boxes show the number a tick logs.
  const repRange = $derived.by(() => {
    const t = data.sets.find((x) => x.setType !== "warmup" && x.target?.repsMax !== undefined && x.target.repsMax !== x.target.reps)?.target;
    return t ? `${t.reps}–${t.repsMax}` : null;
  });
  // The one first-time flow (decision 2, the Weight finder): start light, and after each set "3+ left"
  // moves the next ones up a step; 2 or fewer, that's the working weight.
  const firstTimeFlow = $derived(firstEver && !coachWeights);
  const showFirstSetHint = $derived(firstTimeFlow && !data.sets.some((s) => s.completed));
  // A beginner's first barbell lift is planned on the empty bar (decision D3): say so plainly
  // instead of "pick a weight you could lift 8 times", which means nothing on day one.
  const emptyBarKg = $derived($equipment.barbell.barKg);
  const emptyBarStart = $derived(
    exercise?.equipment === "barbell" &&
      data.sets.some((s) => s.setType !== "warmup" && s.target?.weight != null && Math.abs(s.target.weight - emptyBarKg) < 0.6),
  );
  // The hint says how heavy to go and the first set plans the rest, so the algorithm's own
  // "First time" line would only repeat it, before and after that set.
  // The chip says what the sets on screen do against last time (bug hunt 21.40): the workout was planned
  // when it started, and the live suggestion can round or rebase differently.
  // A lighter block on this lift, or Today's effort (mock-up "How hard was that?", boards 6 and 8): sets
  // planned after the workout started (a coach's day, an exercise added) go lighter too.
  const unlightened = $derived(data.sets.filter((x) => x.target && !x.completed && x.reps === 0 && !x.lighter && x.weight > 0).length);
  $effect(() => {
    if (!unlightened) return;
    void loadLighterTags().then((tags) => untrack(() => {
      const s = get(currentSession);
      if (!s) return;
      const all = lighterPick(tags, s.startedAtMs, todaysEffort(s));
      const mine = (d: StrengthBlockData) => (d.exerciseName === data.exerciseName && d.exerciseId === data.exerciseId ? all(d) : undefined);
      if (lightenSession(s, mine, get(profile).weightUnit) !== s) void onMutate((cur: WorkoutSession) => lightenSession(cur, mine, get(profile).weightUnit), { auto: true });
    }));
  });

  const cardSuggestion = $derived.by(() => {
    const base = firstEver && suggestion?.change?.kind === "first" ? { ...suggestion, change: undefined, label: undefined } : suggestion;
    // Lighter on purpose (Today's effort): say so, not "−7.5 kg, beat these reps".
    const light = data.sets.find((x) => !x.completed && x.setType !== "warmup" && x.lighter)?.lighter;
    if (base && light) {
      const group = light.tagId ? lighterGroups($lighterTags, Date.now()).find((g) => g.tags.some((t) => t.id === light.tagId)) : null;
      return { ...base, progressGoal: undefined, change: { kind: "deload" as const, text: group ? `${light.pct}% · ${groupLabel(group)}` : `${light.pct}% today`,
        detail: `Planned ${formatWeight(light.fromKg, $profile.weightUnit)}. A lighter day won't lower your next plan.` } };
    }
    // The coach's numbers: say whose, not the app's own "Why 60 × 6?" next to their 45 × 8 (round 29).
    if (base && coachWeights) {
      const coachId = $currentSession?.source?.coachId;
      const who = coachId ? coachFor(coachId)?.name : undefined;
      return { ...base, progressGoal: undefined, reasoning: undefined, label: undefined,
        change: coachId
          ? { kind: "repeat" as const, text: who ? `${who}'s plan` : "Your coach's plan", detail: `${who ?? "Your coach"} set these numbers for this week.` }
          : { kind: "repeat" as const, text: "Your plan", detail: "Your plan's numbers for this week." } };
    }
    const ch = base?.change;
    if (!base || !ch || !["increase", "reps", "deload"].includes(ch.kind)) return base;
    const planned = data.sets.filter((x) => x.setType !== "warmup" && !isContinuationSet(x.setType)).map((x) => x.target?.weight ?? x.weight).filter((w) => w > 0);
    const lastTop = prevLeadSets.length ? Math.max(...prevLeadSets.map((x) => x.weight)) : null;
    if (!planned.length || lastTop == null || !(lastTop > 0) || bodyweight || exerciseData?.exerciseType === "assisted") return base;
    // Its own words stand when it planned the weight on screen.
    const suggestedTop = Math.max(0, ...base.sets.map((x) => x.weight));
    if (Math.abs(suggestedTop - Math.max(...planned)) < 0.01) return base;
    const diff = Math.max(...planned) - lastTop;
    const unit = $profile.weightUnit;
    const change = Math.abs(diff) < 0.01
      ? { ...ch, kind: "reps" as const, text: "Same weight" }
      : diff > 0 ? { ...ch, kind: "increase" as const, text: `+${formatWeight(diff, unit)}` } : { ...ch, kind: "deload" as const, text: `−${formatWeight(-diff, unit)}` };
    return { ...base, change };
  });

  /** The first working set of a never-done exercise plans the empty sets after it. */
  function withFirstSetPlan(s: WorkoutSession, setId: string): WorkoutSession {
    if (!firstEver || data.sets.some((x) => x.completed && x.id !== setId)) return s;
    return planRestFromFirstSet(s, blockId, setId, firstTimeMin);
  }

  /** Correcting that first set (825 typed for 82.5) re-plans the sets it planned. */
  function withFirstSetFix(s: WorkoutSession, setId: string): WorkoutSession {
    const set = data.sets.find((x) => x.id === setId);
    if (!firstEver || !set?.completed || data.sets.some((x) => x.completed && x.id !== setId)) return s;
    return planRestFromFirstSet(s, blockId, setId, firstTimeMin, true);
  }

  /** A set 2+ reps short of its aim re-plans the untouched sets after it lighter, 2+ over
   * heavier. Weights on top of bodyweight count the bodyweight their plan did; without one they're left. */
  function withSetReplan(s: WorkoutSession, setId: string): WorkoutSession {
    if (!$planning) return s;
    // A set planned lighter on purpose (Today's effort) isn't a sign the plan was off.
    if ((bodyweight && !suggestion?.bodyKg) || data.sets.find((x) => x.id === setId)?.lighter) return s;
    return replanAfterSet(s, blockId, setId, loadsFor(weightSource, get(profile).weightUnit), suggestion?.bodyKg);
  }

  // The exercises before this one: when they change (dragged, one removed), an exercise not
  // started yet re-plans for its new place, since how tired the muscles are has changed.
  const exercisesBefore = $derived.by(() => {
    const sorted = [...($currentSession?.blocks ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
    const i = sorted.findIndex((b) => b.id === blockId);
    return i < 0 ? null : sorted.slice(0, i).map((b) => b.id).join(",");
  });
  let seenBefore: string | null = null;
  $effect(() => {
    const key = exercisesBefore;
    untrack(() => {
      const prev = seenBefore;
      if (key !== null) seenBefore = key;
      if (prev !== null && key !== null && prev !== key) void replanForNewPlace();
    });
  });

  async function replanForNewPlace() {
    const working = data.sets.filter((x) => x.setType !== "warmup" && !isContinuationSet(x.setType));
    // A coach's numbers aren't the app's to re-plan: Goblet Squat 3 × 10 became 22.5 × 5 when the exercise
    // before it was removed (agent round 23, T5).
    if (fromCoach) return;
    if ((bodyweight && !suggestion?.bodyKg) || working.length === 0 || !working.every(isUntouchedPlannedSet) || working.some((x) => x.lighter)) return;
    await loadSuggestion(data.exerciseName, data.exerciseId);
    if (!suggestion || suggestion.sets.length === 0) return;
    const plan = suggestionToPlan(suggestion, exerciseData?.defaultMachineId);
    // Follows the move, which was the step: undoing the move puts the old plan back too.
    await onMutate((s: WorkoutSession) => replanForOrder(s, blockId, plan), { auto: true });
  }

  // The line under the plan while re-planned sets are still to do: why, and a button that
  // swaps between the re-plan and the original plan as often as wanted.
  const replanLine = $derived.by(() => {
    const working = [...data.sets]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .filter((x) => x.setType !== "warmup" && !isContinuationSet(x.setType));
    const affected = working.filter((x) => isUntouchedPlannedSet(x) && x.target?.planned && x.target.replanned);
    if (affected.length === 0) return null;
    const pairs = affected.map((x) => ({ was: x.target!.planned!, now: x.target!.replanned! }));
    const kept = affected.every((x) => x.target!.weight === x.target!.planned!.weight && x.target!.reps === x.target!.planned!.reps);
    const lighter = pairs.every((p) => p.now.weight < p.was.weight || (p.now.weight === p.was.weight && p.now.reps < p.was.reps));
    const heavier = pairs.every((p) => p.now.weight > p.was.weight || (p.now.weight === p.was.weight && p.now.reps > p.was.reps));
    const dir = lighter ? "lighter" : heavier ? "heavier" : null;
    const nums = affected.map((x) => working.indexOf(x) + 1);
    const sets = nums.length === 1 ? `set ${nums[0]}` : `sets ${nums.slice(0, -1).join(", ")} and ${nums.at(-1)}`;
    const why = affected[0]!.target!.replanned!.why;
    let text: string;
    if (kept) {
      text = `Kept your plan for ${sets}.`;
    } else if (why === "short") {
      const first = working.indexOf(affected[0]!);
      const shortIdx = working.slice(0, first).findLastIndex((x) => x.completed && (shortBy(x, suggestion?.bodyKg) ?? 0) >= 1.99);
      const by = shortIdx >= 0 ? Math.round(shortBy(working[shortIdx]!, suggestion?.bodyKg)!) : null;
      // A short re-plan only ever comes down; "lighter/heavier" compared with the first plan could say "heavier" (A3).
      // Lighter when a weight comes down; when only the reps do, say that ("same weight, fewer reps" read as
      // "lighter" to Ciara).
      const weightDown = pairs.some((p) => p.now.weight < p.was.weight);
      const verb = weightDown ? (nums.length === 1 ? "is lighter" : "are lighter") : nums.length === 1 ? "aims for fewer reps" : "aim for fewer reps";
      const shortSet = shortIdx >= 0 ? working[shortIdx]! : null;
      const lighterThanAsked = shortSet?.target && shortSet.weight < shortSet.target.weight;
      text = !shortSet || !by
        ? `${sets[0]!.toUpperCase()}${sets.slice(1)} ${verb}.`
        : lighterThanAsked
          ? `Set ${shortIdx + 1} was lighter than planned, so ${sets} ${verb}.`
          : `Set ${shortIdx + 1} was ${by} reps short, so ${sets} ${verb}.`;
    } else if (why === "over") {
      // Up from the plan it had just before, which may still be under the first plan.
      const first = working.indexOf(affected[0]!);
      const overIdx = working.slice(0, first).findLastIndex((x) => x.completed && (shortBy(x, suggestion?.bodyKg) ?? 0) <= -1.99);
      const by = overIdx >= 0 ? Math.round(-shortBy(working[overIdx]!, suggestion?.bodyKg)!) : null;
      const verb = nums.length === 1 ? "goes up" : "go up";
      // Done heavier than planned for the same reps: say that, not "beat its aim by 4 reps" (agent round 23, Ciara).
      const overSet = overIdx >= 0 ? working[overIdx]! : null;
      const heavier = overSet?.target && overSet.weight > overSet.target.weight;
      text = !by ? `${sets[0]!.toUpperCase()}${sets.slice(1)} ${verb}.`
        : heavier ? `Set ${overIdx + 1} was heavier than planned, so ${sets} ${verb}.`
        : `Set ${overIdx + 1} beat its aim by ${by} reps, so ${sets} ${verb}.`;
    } else if (why === "easy") {
      // Which set: after a later "2 left", "You had 3 or more left" read as wrong (round 30, Dev and Marcus).
      const first = working.indexOf(affected[0]!);
      const easyIdx = working.slice(0, first).findLastIndex((x) => x.completed && x.rpe != null && 10 - x.rpe >= 3);
      text = `${easyIdx >= 0 ? `Set ${easyIdx + 1} had` : "You had"} 3 or more left, so ${sets} ${nums.length === 1 ? "goes" : "go"} up.`;
    } else {
      text = `Re-planned ${dir ? `${dir} ` : ""}for its new place in the workout.`;
    }
    return { text, kept, action: kept ? (dir ? `Use ${dir}` : "Use the re-plan") : "Keep the plan" };
  });

  async function toggleReplan() {
    const kept = replanLine?.kept;
    await onMutate((s: WorkoutSession) => useReplan(s, blockId, kept ? "replan" : "plan"));
  }

  const prevLeadSets = $derived(
    prevSets ? prevSets.filter((s) => s.setType !== "warmup" && !isContinuationSet(s.setType)) : [],
  );

  // The set whose options are open in its row (S-C), the one just ticked that asks how hard
  // it was (S-D), and one waiting for its reps to be typed.
  let optionsSetId = $state<string | null>(null);
  let effortSetId = $state<string | null>(null);
  $effect(() => {
    if (!effortSetId) untrack(() => { if (get(effortOpenIn) === blockId) effortOpenIn.set(null); });
  });
  onDestroy(() => { if (get(effortOpenIn) === blockId) effortOpenIn.set(null); });
  // Answered or not, the question stays until the next tick anywhere in the workout, which folds it into the
  // row's tag (round 30, call E): going on its own moved the sets under the thumb.
  $effect(() => {
    const t = $lastTick;
    untrack(() => { if (t && effortSetId && effortSetId !== t.setId) effortSetId = null; });
  });
  let focusSetId = $state<string | null>(null);

  // Weights relative to bodyweight (0 = BW, −25 = assisted): shown as BW / BW−25.
  const bodyweight = $derived(
    !!suggestion?.bodyweightLoad ||
      getLoadMode(exerciseData?.exerciseType, [
        ...data.sets.map((s) => s.weight),
        ...(prevSets ?? []).map((s) => s.weight),
      ], data.exerciseName) === "bodyweight",
  );

  const assisted = $derived(exerciseData?.exerciseType === "assisted");

  let swapOpen = $state(false);
  // Today's place can't do this lift (mock-up A6): say so, and the line opens the swap sheet.
  const kitWarning = $derived.by(() => {
    if (!place || !exercise) return null;
    const kit = missingKit(place, { name: data.exerciseName, equipment: exercise.equipment });
    return kit ? { text: `${place.name} has no ${kit}. Swap it?`, onSwap: openSwap } : null;
  });
  // Set when this exercise is from a coach's program: their rule and alternatives apply.
  let coachSwap = $state<{ target: SwapTarget; coach: CachedCoach } | null>(null);

  function openSwap() {
    const s = get(currentSession);
    const target = s ? swapTargetFor(s, blockId) : null;
    // Only coach programs record their coach (built-in programs are "program" workouts too).
    const coach = target && s?.source?.coachId ? coachFor(s.source.coachId) : undefined;
    coachSwap = target && coach ? { target, coach } : null;
    swapOpen = true;
  }
  // The name opens the exercise over the workout (E1–E3): How to the first time, else Progress.
  let detailExerciseId = $state<string | null>(null);
  // A machine opened from the exercise's "Where you do it" (any place, not only today's).
  let editorPlace = $state<Place | null | undefined>(undefined);

  function openHowTo() {
    const id = data.exerciseId ?? exercise?.id;
    if (id) {
      detailTab = "howto";
      detailExerciseId = id;
    }
  }

  function openDetail() {
    const id = data.exerciseId ?? exercise?.id;
    if (id) {
      detailTab = "auto";
      detailExerciseId = id;
    }
  }

  /** A machine added or fixed from the card (M2): it's at the workout's place from now on. */
  let editorSaved = false;
  async function machineSaved(r: { machine: PlaceMachine; place: Place; createdPlace: boolean }) {
    editorSaved = true;
    if (r.createdPlace) myGymNote = r.place;
    // A new machine, or the one in use edited (its weights filled in mid-workout), re-plans onto it.
    if (!machineEditor.machineId || machineEditor.machineId === chosen?.id) forceReplan = true;
    if (editorPlace === undefined && get(currentSession)?.placeId !== r.place.id) {
      await onMutate((s: WorkoutSession) => ({ ...s, placeId: r.place.id, placeAsked: true }));
    }
    // Another machine added in a workout (the usual one taken) is today's; the usual one stays usual.
    if (!machineEditor.machineId && editorPlace === undefined) await onMutate((s: WorkoutSession) => useMachineToday(s, blockId, r.machine.id));
  }

  /** "Change the plan too": the split day this workout came from gets the new exercise. */
  async function swapInPlan(from: { name: string; id?: string }, to: { name: string; exerciseId?: string }) {
    const src = get(currentSession)?.source;
    if (!src || src.kind !== "split") return;
    try {
      const split = await getSplit(src.parentId);
      if (!split) return;
      let changed = false;
      const days = split.days.map((d) => {
        if (d.id !== src.dayId) return d;
        return {
          ...d,
          blocks: d.blocks.map((b) => {
            if (changed || b.type !== "strength") return b;
            const same = (from.id && b.exerciseId === from.id) || b.exerciseName.toLowerCase() === from.name.toLowerCase();
            if (!same) return b;
            changed = true;
            return { ...b, exerciseName: to.name, exerciseId: to.exerciseId };
          }),
        };
      });
      if (changed) {
        await saveSplit({ ...split, days });
        toast(`${split.name}: ${from.name} is now ${to.name}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the plan");
    }
  }

  async function handleSwap(selection: { name: string; exerciseId?: string }, changePlan = false) {
    const from = { name: data.exerciseName, id: data.exerciseId };
    const trimmed = selection.name.trim();
    if (!trimmed) return;
    try {
      let exerciseId = selection.exerciseId;
      if (!exerciseId) {
        const ex = await getExerciseRepo().create(trimmed);
        exerciseId = ex.id;
      }
      // Sets already done stay as this exercise; the rest go to a new block for the new one, planned there.
      // Nothing done yet: this block becomes the new exercise and re-plans once its suggestion loads.
      let movedTo = blockId;
      await onMutate((s: WorkoutSession) => {
        const out = swapRestOfExercise(s, blockId, { exerciseName: trimmed, exerciseId });
        movedTo = out.blockId;
        return out.session;
      });
      if (movedTo === blockId) planPending = true;
      if (changePlan) await swapInPlan(from, { name: trimmed, exerciseId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't swap the exercise");
    }
  }

  /** A coach's program (canvas SW1): "for the rest of the program" also goes on the session
   * (later days start with it) and tells the coach, with their reason. */
  async function handleCoachSwap(selection: { name: string; exerciseId?: string }, lasting?: { reason?: string } | null) {
    const from = data.exerciseName;
    await handleSwap(selection);
    if (!lasting || !coachSwap) return;
    const to = selection.name.trim();
    const swap = { from, to, ...(selection.exerciseId ? { toId: selection.exerciseId } : {}), ...(lasting.reason ? { reason: lasting.reason } : {}), atMs: Date.now() };
    let programId: string | null = null;
    await onMutate((s: WorkoutSession) => {
      if (s.source?.kind !== "program") return s;
      programId = s.source.parentId;
      const others = (s.source.lastingSwaps ?? []).filter((l) => l.from.trim().toLowerCase() !== from.trim().toLowerCase());
      return { ...s, source: { ...s.source, lastingSwaps: [...others, swap] } };
    });
    const body = `I've swapped ${from} for ${to} for the rest of the program${lasting.reason ? `: ${lasting.reason}` : "."}`;
    await sendMessage(coachSwap.coach.relationshipId, body, undefined, undefined, { kind: "lasting-swap", json: JSON.stringify({ programId, from, to, reason: lasting.reason ?? null }) }).catch(() => {});
  }

  $effect(() => {
    const name = data.exerciseName;
    const id = data.exerciseId;
    void loadSuggestion(name, id);
  });

  $effect(() => {
    const exId = data.exerciseId;
    const name = data.exerciseName;
    void loadPrevSets(name, exId);
  });

  // Again when the workout's place, or the machine picked there, changes.
  $effect(() => {
    const exId = data.exerciseId;
    const name = data.exerciseName;
    const at = place;
    void at?.updatedAtMs;
    void todayMachine;
    untrack(() => void loadExerciseData(exId, name, at));
  });

  async function loadPrevSets(name: string, exerciseId?: string) {
    try {
      const { history } = await getExerciseHistory({ id: exerciseId, name }, getProgressionDeps(), {
        excludeSessionId: get(currentSession)?.id,
      });
      const last = history.at(-1);
      const onMachine = new Map<string, string>();
      for (let i = history.length - 1; i >= 0; i--) {
        for (const x of history[i]!.sets) {
          if (!x.machineId || onMachine.has(x.machineId) || x.setType === "warmup" || !(x.reps > 0) || x.completed === false) continue;
          onMachine.set(x.machineId, `${formatLoad(x.weight, get(profile).weightUnit, false, { withUnit: false })} × ${x.reps}`);
        }
      }
      lastOnMachine = onMachine;
      timesDone = history.length;
      prevSets = last
        ? [...last.sets].sort((a, b) => a.orderIndex - b.orderIndex)
        : null;
      if (!last) {
        const settings = await getExerciseProgressionSettings({ id: exerciseId, name }, getProgressionDeps()).catch(() => null);
        firstTimeReps = settings?.repRange?.[1] ?? 8;
        firstTimeMin = settings?.repRange?.[0] ?? 1;
      }
      // A new workout's first exercise opens (and with it the first-set hint), so there's
      // somewhere to start rather than a list of closed cards.
      if (get(currentSession)?.blocks[0]?.id === blockId && !data.sets.some((s) => s.completed)) collapsed = false;
    } catch {
      prevSets = null;
    } finally {
      prevLoaded = true;
    }
  }

  async function loadExerciseData(exerciseId?: string, name?: string, at: Place | null = place) {
    try {
      const ex = exerciseId
        ? await getExerciseRepo().getById(exerciseId)
        : name ? await getExerciseRepo().getByName(name) : null;
      exercise = ex;
      // Machines come only from the workout's place (Martin, 2026-11-18): the one picked for
      // this exercise there, else the first that's in. No place, no machines: weights are typed.
      const machineWork = !!ex && usesMachine(ex.equipment);
      const here = ex && at && machineWork ? machinesFor(at, ex.id) : [];
      const chosen = ex && at && machineWork ? chosenMachine(at, ex.id, machineToday(data)) : null;
      exerciseData = ex
        ? { id: ex.id, machines: here.map(effectiveMachine), defaultMachineId: chosen?.id, exerciseType: ex.exerciseType }
        : null;
      await replanForMachine(at, chosen);
    } catch {
      exerciseData = null;
    }
  }

  // Plans made before the place was known (a planned split day, a changed machine) move onto
  // the machine picked here: rounded to its settings, starting from the last time on it. Once
  // per workout, block and machine, and only while nothing has been logged.
  async function replanForMachine(at: Place | null, chosen: PlaceMachine | null) {
    if (!at || !chosen) return;
    const s = get(currentSession);
    const key = `${s?.id}|${blockId}|${at.id}|${chosen.id}`;
    const forced = forceReplan;
    forceReplan = false;
    if (forced) replanned.delete(key);
    if (!s || replanned.has(key) || (!forced && data.sets.some((x) => x.completed))) return;
    replanned.add(key);
    await loadSuggestion(data.exerciseName, data.exerciseId);
    if (suggestion && suggestion.sets.length > 0) await applyPlan(suggestion);
  }

  async function loadSuggestion(name: string, exerciseId?: string) {
    // Planning off: nothing is suggested, planned or filled in.
    if (!get(planning)) {
      suggestion = null;
      return;
    }
    try {
      const session = get(currentSession) ?? undefined;
      const machine = place ? exerciseData?.machines.find((m) => m.id === exerciseData?.defaultMachineId) : undefined;
      // The program week it's in (a deload plans half the sets), as when the workout started.
      const week = session ? workoutWeek(session) : undefined;
      // A block's week on a split or free workout changes what's planned (B2, B48); a coach's program plans its own.
      const weekType = week && session?.source?.kind !== "program" ? sessionWeekType(week) : null;
      suggestion = await getSuggestion({ id: exerciseId, name }, getProgressionDeps(), undefined, session, undefined, undefined, { machine, ...(week ? { week, weekType } : {}) });
    } catch {
      suggestion = null;
    }
    if (planPending && suggestion && suggestion.sets.length > 0 && name === data.exerciseName) {
      planPending = false;
      await applyPlan(suggestion);
    }
  }

  async function applyPlan(output: ProgressionOutput) {
    const plan = suggestionToPlan(output, exerciseData?.defaultMachineId);
    // The app filling in its plan isn't something to undo.
    await onMutate((s: WorkoutSession) => applySetPlan(s, blockId, plan), { auto: true });
  }

  async function handleDismissNudge(nudgeId: string) {
    await dismissProgressionNudge(
      { id: data.exerciseId, name: data.exerciseName },
      nudgeId,
      getProgressionDeps(),
    );
    await loadSuggestion(data.exerciseName, data.exerciseId);
  }

  async function handleAcceptNudge(nudgeId: string) {
    await acceptRepRangeExperiment(
      { id: data.exerciseId, name: data.exerciseName },
      nudgeId,
      getProgressionDeps(),
    );
    await loadSuggestion(data.exerciseName, data.exerciseId);
  }

  function sortByOrderIndex(a: { orderIndex: number }, b: { orderIndex: number }) {
    return a.orderIndex - b.orderIndex;
  }

  async function handleAddSet() {
    const working = data.sets.filter((s) => s.setType !== "warmup" && !isContinuationSet(s.setType));
    const planned = suggestion ? suggestionToPlan(suggestion)[working.length] : undefined;
    const lastWeight = [...data.sets].sort(sortByOrderIndex).at(-1)?.weight;
    const before = new Set(data.sets.map((s) => s.id));
    await onMutate((s: WorkoutSession) =>
      addSet(s, blockId, {
        reps: 0,
        weight: $planning ? (planned?.weight ?? lastWeight ?? suggestion?.sets[0]?.weight ?? 0) : 0,
        machineId: exerciseData?.defaultMachineId,
        ...(planned ? { target: { reps: planned.reps, weight: planned.weight, ...(planned.repsMax !== undefined ? { repsMax: planned.repsMax } : {}) } } : {}),
      }),
    );
    if (collapsed) collapsed = false;
    // A set beyond the plan has nothing to show yet: straight into its reps.
    if (!planned) {
      const block = get(currentSession)?.blocks.find((b) => b.id === blockId);
      const added = (block?.data as StrengthBlockData | undefined)?.sets.find((x) => !before.has(x.id));
      if (added) focusSetId = added.id;
    }
  }

  const hasWarmup = $derived(data.sets.some((s) => s.setType === "warmup"));
  const warmupWorkingKg = $derived.by(() => {
    const logged = data.sets.find((s) => s.setType !== "warmup" && s.weight > 0)?.weight;
    return logged ?? suggestion?.sets.find((s) => (s.weight ?? 0) > 0)?.weight ?? 0;
  });
  // No ramp for bodyweight work: "BW+2.5" isn't a bar to build up to.
  // Shown before a weight is typed too (greyed): appearing on the first weight pushed the tick
  // away from under the finger.
  const canWarmup = $derived(!hasWarmup && !bodyweight);

  async function handleAddWarmup() {
    const workingKg = warmupWorkingKg;
    if (workingKg <= 0) return;
    const machine = exerciseData?.machines.find((m) => m.id === exerciseData?.defaultMachineId);
    const bar = get(equipment).barbell;
    const snap =
      machine && machineWeightsKg(machine)
        ? (kg: number) => snapToMachine(machine, kg).kg
        : (kg: number) => platesPerSide(kg, bar).achievableKg;
    const ramp = warmupSets(workingKg, { minKg: machine ? 0 : bar.barKg, snap });
    if (ramp.length === 0) return;
    await onMutate((s: WorkoutSession) => addWarmupSets(s, blockId, ramp));
    if (collapsed) collapsed = false;
  }

  async function handleRepsChange(setId: string, reps: number) {
    const safe = Number.isFinite(reps) ? Math.max(0, reps) : 0;
    await onMutate((s: WorkoutSession) => {
      const next = withFirstSetFix(updateSet(s, blockId, setId, { reps: safe }), setId);
      const set = (next.blocks.find((b) => b.id === blockId)?.data as StrengthBlockData | undefined)?.sets.find((x) => x.id === setId);
      // A ticked set fixed back to near its aim puts the sets it made lighter back (round 27, J2). Still short:
      // left as it is, since re-planning again would make them lighter twice.
      return set?.completed && Math.abs(shortBy(set, suggestion?.bodyKg) ?? 0) < 1.99 ? withSetReplan(next, setId) : next;
    });
  }

  /** A set logged or weighed now was done on the card's machine, not the one planned before a switch. */
  function onMachineNow(): { machineId?: string } {
    const id = exerciseData?.defaultMachineId;
    return id ? { machineId: id } : {};
  }

  async function handleWeightChange(setId: string, weight: number) {
    // Negative weight is meaningful: net assistance on a bodyweight / assisted-machine
    // movement (e.g. −25 = bodyweight minus 25 kg on the assisted dip machine).
    const safe = Number.isFinite(weight) ? weight : 0;
    // The weight came from the machine on the card now, so the set is on it (machine-rebase plans read this).
    await onMutate((s: WorkoutSession) => {
      let out = withFirstSetFix(updateSet(s, blockId, setId, { weight: safe, ...onMachineNow() }), setId);
      // A program lift with no weight of its own (the app doesn't plan it): the weight typed goes to the sets
      // after it that have none yet. 130 in set 1 left sets 2–3 on last time's grey 140 (round 30, Ciara).
      const at = data.sets.find((x) => x.id === setId);
      if (fromCoach && safe > 0 && at && at.setType !== "warmup") {
        for (const x of data.sets) {
          if (x.orderIndex > at.orderIndex && !x.completed && x.setType !== "warmup" && !x.weight && !(x.target?.weight ?? 0)) out = updateSet(out, blockId, x.id, { weight: safe });
        }
      }
      return out;
    });
    if (!bodyweight) warnIfTypo(setId, safe);
  }

  /** 3× the plan, the other sets or last time is almost always a typo (825 for 82.5): say so,
   * with a one-tap fix when dropping a digit lands near it. Nothing is blocked. */
  function warnIfTypo(setId: string, kg: number) {
    const set = data.sets.find((x) => x.id === setId);
    const others = data.sets.filter((x) => x.id !== setId && x.weight > 0).map((x) => x.weight);
    const ref = set?.target?.weight || Math.max(0, ...others, ...(prevSets ?? []).map((x) => x.weight));
    if (!(ref > 0) || kg < ref * 3) return;
    const unit = get(profile).weightUnit;
    const fixed = kg / 10;
    const fix = fixed >= ref / 2 && fixed <= ref * 2
      ? { action: { label: `Make it ${formatLoad(fixed, unit, false)}`, onClick: () => void handleWeightChange(setId, fixed) } }
      : {};
    toast.warning(`${formatLoad(kg, unit, false)}? That's ${Math.round(kg / ref)}× ${formatLoad(ref, unit, false)}.`, fix);
  }

  async function handleDeleteSet(setId: string) {
    if (optionsSetId === setId) optionsSetId = null;
    if (effortSetId === setId) effortSetId = null;
    await onMutate((s: WorkoutSession) => removeSet(s, blockId, setId));
  }

  /** The swipe's edit button opens the set's details under its row; again closes them (S-C). */
  /** A toast's "Change": straight to that set's reps box. Opening the set's options did nothing you could
   * see once the exercise had folded (agent round 23, M5). */
  function focusReps(setId: string) {
    collapsed = false;
    focusSetId = null;
    queueMicrotask(() => (focusSetId = setId));
  }

  function openEditSet(setId: string, _setNumber: number | null = null) {
    optionsSetId = optionsSetId === setId ? null : setId;
    if (effortSetId === setId) effortSetId = null;
  }

  /** The group's rest when it sets one (a positive number), else undefined. */
  function groupRest(): number | undefined {
    return groupRestMs && groupRestMs > 0 ? groupRestMs : undefined;
  }

  /** The rest that runs after this set: the group's, else its own, else its kind's default. */
  function restFor(set: SetEntry): number | null {
    return restForSet(set, groupRest(), get(profile).restDefaults);
  }

  async function patchSet(
    setId: string,
    patch: Partial<Pick<SetEntry, "setType" | "note" | "restDurationMs" | "rpe">>,
  ) {
    await onMutate((s: WorkoutSession) => updateSet(s, blockId, setId, patch));
  }

  /** "How many more could you have done?" after a tick (S-D, round 30 E1), until the next tick anywhere.
   * Once per exercise, after its last set (decision 7); every set the first time on a lift, where the answer
   * moves the next set (decision 2). A set short of its aim already re-plans without asking. */
  // This exercise's own setting, read ahead so the question shows with the tick (the block folds after its last set).
  let ownAsk = $state<ExerciseAskEffort | undefined>(undefined);
  $effect(() => {
    void $progressionRevision;
    const ex = { id: data.exerciseId, name: data.exerciseName };
    void getExerciseProgressionSettings(ex, getProgressionDeps()).then((r) => (ownAsk = r?.askEffort)).catch(() => {});
  });
  function askEffort(set: SetEntry) {
    effortSetId = null;
    // A lighter set's answer would say nothing about the plan (its sets don't count, domain/lighter.ts).
    if (!$planning || set.setType === "warmup" || isContinuationSet(set.setType) || set.rpe != null || set.lighter) return;
    const lastSet = !data.sets.some((s) => s.id !== set.id && !s.completed && s.setType !== "warmup" && !isContinuationSet(s.setType));
    if (!asksEffort({ setting: get(profile).askEffort, exercise: ownAsk, firstTime: firstTimeFlow, lastSet })) return;
    effortSetId = set.id;
    effortOpenIn.set(blockId);
  }

  /** A done set whose answer can be given or changed: the tag, or a tap on the set number, opens the question. */
  function canRate(set: SetEntry): boolean {
    return $planning && !!set.completed && set.setType !== "warmup" && !isContinuationSet(set.setType) && !set.lighter;
  }
  function toggleEffort(set: SetEntry) {
    if (effortSetId === set.id) { effortSetId = null; return; }
    optionsSetId = null;
    effortSetId = set.id;
    effortOpenIn.set(blockId);
  }

  function onEffortAnswer(set: SetEntry, rpe: number) {
    void answerEffort(set, rpe);
    // A done exercise folds once answered (it was waiting for this); otherwise the question stays, answer
    // shown, so nothing below moves under the thumb.
    if (stage === "done" && get(profile).blocksCollapsedByDefault) effortSetId = null;
  }

  async function triggerHaptic() {
    // Set logged: a vibration, and the tap sound when Settings › Sounds › Taps is on.
    playSound("tap");
  }

  const AS_PLANNED_KEY = "logit:hint:logged-as-planned";
  function loggedAsPlanned(setId: string, kg: number, reps: number) {
    const shown = Number(getAccountItem(AS_PLANNED_KEY) ?? 0) || 0;
    // The effort question after the tick already asks this (decision: one question per set).
    if (shown >= 3 || get(profile).askEffort !== "off") return;
    setAccountItem(AS_PLANNED_KEY, String(shown + 1));
    const load = bodyweight ? formatLoad(kg, get(profile).weightUnit, true) : formatWeight(kg, get(profile).weightUnit);
    toast(`Logged ${load} × ${reps}. Did more?`, { id: "logged-as-planned", action: { label: "Change", onClick: () => focusReps(setId) } });
  }

  /** One step up from a weight. On a bar with no place set up, a beginner's jump on their own bar. */
  function stepUp(kg: number): number {
    const source = weightSource ?? (exercise?.equipment === "barbell" ? { kind: "bar" as const, barbell: get(equipment).barbell } : null);
    return loadsFor(source, get(profile).weightUnit).up(kg);
  }

  async function answerEffort(set: SetEntry, rpe: number) {
    announceUntil = Date.now() + 2000;
    // A changed answer moves the next sets only when it newly says "3+" (an easy set stepped them up once).
    const was = data.sets.find((x) => x.id === set.id)?.rpe;
    await onMutate((s: WorkoutSession) => {
      const rated = updateSet(s, blockId, set.id, { rpe });
      if (!firstTimeFlow || bodyweight || (was != null && (was <= 7) === (rpe <= 7))) return rated;
      // A coach's sets with no weight have no plan to step: the card promised "the next set goes up" and the
      // boxes stayed empty (agent round 23, T4). The empty sets after it take the next weight, or this one.
      if (fromCoach && set.weight > 0) {
        const next = rpe <= 7 ? stepUp(set.weight) : set.weight;
        let out = rated;
        for (const x of data.sets) if (x.orderIndex > set.orderIndex && !x.completed && x.weight === 0 && x.setType !== "warmup") out = updateSet(out, blockId, x.id, { weight: next });
        return out;
      }
      return rpe <= 7 ? stepUpAfterEasySet(rated, blockId, set.id, stepUp) : rated;
    });
  }

  let focusWeightSetId = $state<string | null>(null);
  let askedWeightFor: string | null = null;

  /** "Set 2" as the row calls it (warm-ups aren't numbered). */
  function workingName(set: SetEntry): string {
    if (set.setType === "warmup") return "Warm-up";
    const n = [...data.sets].sort(sortByOrderIndex).filter((x) => x.setType !== "warmup" && !isContinuationSet(x.setType)).findIndex((x) => x.id === set.id);
    return n < 0 ? "Set" : `Set ${n + 1}`;
  }
  const loadText = (kg: number) => (bodyweight ? formatLoad(kg, get(profile).weightUnit, true) : formatWeight(kg, get(profile).weightUnit));

  // After a tick or an effort answer the plan can move the sets still to do (the next set goes up): say so,
  // since the boxes change silently. Only within two seconds of that tick or answer, not for the lifter's own typing.
  let announceUntil = 0;
  let plannedWeights = new Map<string, number>();
  $effect(() => {
    const todo = data.sets.filter((x) => !x.completed && x.setType !== "warmup" && !isContinuationSet(x.setType));
    const before = plannedWeights;
    plannedWeights = new Map(todo.map((x) => [x.id, x.weight]));
    if (Date.now() > announceUntil) return;
    const moved = todo.filter((x) => x.weight > 0 && before.has(x.id) && before.get(x.id) !== x.weight);
    if (moved.length) announce(nextSetsText(moved.map((x) => ({ n: Number(workingName(x).slice(4)), load: loadText(x.weight) }))));
  });

  async function handleComplete(setId: string) {
    const set = data.sets.find((s) => s.id === setId);
    if (!set) return;

    const wasCompleted = !!set.completed;
    announceUntil = Date.now() + 2000;

    // Ticking an untouched set logs it. A planned set takes its planned reps; a
    // set with nothing planned and nothing entered opens for entry instead of
    // being logged as 0 reps.
    let fill: { reps: number; weight?: number } | null = null;
    if (!wasCompleted && set.reps === 0) {
      if (set.target) {
        // The plan's reps: ticking a set says "I did what it asked", whatever weight was typed (call 1).
        fill = { reps: set.target.reps, ...(set.weight === 0 ? { weight: set.target.weight } : {}) };
      } else if (!setTypeMeta(set.setType).repsPlaceholder) {
        focusSetId = null;
        queueMicrotask(() => (focusSetId = set.id));
        return;
      }
    }
    // No weight and none planned: carry the set before it rather than logging 0 kg.
    const before = !wasCompleted && !fill?.weight ? carriedWeight(data.sets, set) : undefined;
    if (before !== undefined) fill = { reps: fill?.reps ?? set.reps, weight: before };
    // Still no weight (a first dumbbell set): ask for it rather than log 0 kg (decision 2).
    // Asked once: ticked again with the box still empty, it was done with no weight (bodyweight split squats
    // with no dumbbells; agent round 23, M2: 0 was refused and the set couldn't be logged).
    if (!wasCompleted && !bodyweight && set.weight === 0 && !fill?.weight && askedWeightFor !== set.id) {
      askedWeightFor = set.id;
      focusWeightSetId = null;
      queueMicrotask(() => (focusWeightSetId = set.id));
      toast("What weight did you use? No weight? Tick it again.", { id: "weight-needed" });
      return;
    }
    // In a superset / circuit the group's rest wins; else the set's own override,
    // else the per-type default. A group rest of 0 goes straight on.
    const effectiveRest = restFor(set);
    // Nothing left in the whole workout: no rest to run into (agent round 23: a 1:30 rest after the last set).
    const lastOfAll = !wasCompleted && ($currentSession?.blocks ?? []).every((b) =>
      b.type === "strength" ? (b.data as StrengthBlockData).sets.every((x) => x.completed || x.id === setId) : b.type === "note");
    const startsRest = groupRestMs !== 0 && effectiveRest !== null && !lastOfAll;
    // Before the save: ticking the last set makes the exercise "done", and it stays open for this.
    if (!wasCompleted) {
      // The question opening under this set (and the last one folding) moves what's above, not the next set.
      const end = document.querySelector(`[data-set-extras="${CSS.escape(setId)}"]`);
      if (end) holdInPlace(end);
      lastTick.set({ setId });
      askEffort(set);
    }
    // Done in another exercise's rest, before this tick ends that rest: offer to superset them. Any tick
    // closes an open offer.
    if (!wasCompleted) {
      const before = $currentSession;
      const offer = before && startsRest ? supersetOffer(before, setId, Date.now(), get(profile).restDefaults) : null;
      supersetAsk.set(offer && firstAskFor(before!.id, offer) ? { ...offer, restSetId: setId } : null);
    }

    if (!wasCompleted) announce(setDoneText(workingName(set), loadText(fill?.weight ?? set.weight), fill?.reps ?? set.reps, startsRest ? effectiveRest : null));
    await onMutate((s: WorkoutSession) => {
      const next = updateSet(s, blockId, setId, {
        ...(fill ?? {}),
        // The rest bar reads the set's rest, so a group rest is written onto the set.
        ...(!wasCompleted && startsRest && groupRest() !== undefined ? { restDurationMs: groupRest() } : {}),
        completed: !wasCompleted,
        ...(!wasCompleted ? onMachineNow() : {}),
        restStartedAtMs: !wasCompleted && startsRest ? Date.now() : null,
      });
      const planned = wasCompleted ? next : withSetReplan(withFirstSetPlan(next, setId), setId);
      // One rest at a time: a new rest replaces the previous set's, and a tick with no rest (a superset's first
      // exercise) ends it too: the bar went on saying "then Bench Press" with Row next (round 30, 30.148).
      return !wasCompleted ? clearOtherRests(planned, setId) : planned;
    });

    // The rest service (restTimerService.ts) sees restStartedAtMs change and schedules or
    // cancels the alert itself.
    if (!wasCompleted) {
      void triggerHaptic();
      if (optionsSetId === setId) optionsSetId = null;
      // An empty reps box logged the plan's reps (bug hunt 3.12): say so the first few times,
      // so someone who did 12 learns they can change it.
      if (fill && set.target && fill.reps === set.target.reps) loggedAsPlanned(setId, fill.weight ?? set.weight, fill.reps);

    } else if (effortSetId === setId) {
      effortSetId = null;
    }
  }

  async function handleDismissRest(setId: string) {
    // Rests aren't undo steps (like the timer ending one).
    await onMutate((s: WorkoutSession) =>
      updateSet(s, blockId, setId, { restStartedAtMs: null }),
    { auto: true });
  }

  // ── Drop set grouping ──────────────────────────────────────────────────────

  type SetGroup = { lead: SetEntry | null; leadNum: number; drops: SetEntry[] };

  function buildSetGroups(sorted: SetEntry[]): SetGroup[] {
    const groups: SetGroup[] = [];
    let leadCount = 0;
    let i = 0;
    while (i < sorted.length) {
      const set = sorted[i]!;
      if (isContinuationSet(set.setType) && groups.length > 0) {
        groups[groups.length - 1]!.drops.push(set);
        i++;
      } else if (isContinuationSet(set.setType)) {
        groups.push({ lead: null, leadNum: 0, drops: [set] });
        i++;
      } else {
        // Warm-ups show "W" and aren't counted: working sets are 1, 2, 3 like the plan, and line up with last time's.
        const warmup = set.setType === "warmup";
        if (!warmup) leadCount++;
        const drops: SetEntry[] = [];
        i++;
        while (i < sorted.length && isContinuationSet(sorted[i]!.setType)) {
          drops.push(sorted[i]!);
          i++;
        }
        groups.push({ lead: set, leadNum: warmup ? 0 : leadCount, drops });
      }
    }
    return groups;
  }

  async function handleAddDrop(afterSetId: string) {
    await onMutate((s: WorkoutSession) => {
      const idx = s.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return s;
      const block = s.blocks[idx] as SessionBlock<StrengthBlockData>;
      const afterSet = block.data.sets.find((set) => set.id === afterSetId);
      if (!afterSet) return s;
      const insertAt = afterSet.orderIndex + 1;
      const newDrop: SetEntry = {
        id: createId("set"),
        // Another of the same kind: a drop, a rest-pause mini-set or a myo-rep set.
        setType: afterSet.setType === "rest-pause" || afterSet.setType === "myo-reps" ? afterSet.setType : "dropset",
        reps: 0,
        weight: afterSet.weight,
        orderIndex: insertAt,
      };
      const shifted = block.data.sets.map((set) =>
        set.orderIndex >= insertAt ? { ...set, orderIndex: set.orderIndex + 1 } : set,
      );
      const updated = { ...block, data: { ...block.data, sets: [...shifted, newDrop] } };
      return { ...s, blocks: s.blocks.map((b, i) => (i === idx ? updated : b)) };
    });
  }

  const noopGripAction: GripAction = (_node) => ({ destroy() {} });

  const workingSetCount = $derived(
    data.sets.filter((s) => s.setType !== "warmup" && !isContinuationSet(s.setType)).length,
  );
  const hasActiveTimer = $derived(data.sets.some((s) => typeof s.restStartedAtMs === "number"));

  const workingSets = $derived(
    [...data.sets]
      .sort(sortByOrderIndex)
      .filter((s) => s.setType !== "warmup" && !isContinuationSet(s.setType)),
  );
  const doneCount = $derived(workingSets.filter((s) => s.completed).length);
  // For the reps-to-next-weight meter: what each working set got, or is aiming for.
  // A set done at a different weight from the plan is worked out as reps at the
  // planned weight, so 5 at +2.5 kg isn't drawn as a 5 at the planned weight.
  const loadMode = $derived(
    getLoadMode(exerciseData?.exerciseType, data.sets.map((s) => s.weight), data.exerciseName),
  );
  const meter = $derived.by(() => {
    const bw = loadMode === "external" ? null : profileBodyweightKg();
    return workingSets.map((s) => {
      const done = s.completed || s.reps > 0 ? s.reps : 0;
      const target = s.target?.reps ?? 0;
      const plannedKg = s.target?.weight;
      if (done === 0 || target === 0 || plannedKg === undefined || Math.abs(s.weight - plannedKg) < 0.01) {
        return { done, target };
      }
      // Bodyweight work needs a bodyweight to compare BW+2.5 with BW.
      if (loadMode !== "external" && bw == null) return { done, target };
      const eq = repsAtLoad(
        done,
        effectiveLoadKg(s.weight, loadMode, bw),
        effectiveLoadKg(plannedKg, loadMode, bw),
      );
      return eq === null ? { done, target } : { done: Math.round(eq), target, logged: done };
    });
  });

  // ── Set-level drag-to-reorder ─────────────────────────────────────────────

  let setDragId = $state<string | null>(null);
  let setDragFromIdx = $state(-1);
  let setDragToIdx = $state(-1);
  let setDragStartY = $state(0);
  let setsListEl = $state<HTMLElement | null>(null);

  function liveSetOrder(sorted: SetEntry[]): SetEntry[] {
    if (!setDragId || setDragFromIdx === setDragToIdx) return sorted;
    const result = [...sorted];
    const [item] = result.splice(setDragFromIdx, 1);
    result.splice(setDragToIdx, 0, item!);
    return result;
  }

  /** Move up / Move down in the set's options: swaps it with its neighbour. */
  async function moveSet(setId: string, dir: -1 | 1) {
    await onMutate((s: WorkoutSession) => {
      const idx = s.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return s;
      const block = s.blocks[idx] as SessionBlock<StrengthBlockData>;
      const sorted = [...block.data.sets].sort(sortByOrderIndex);
      const from = sorted.findIndex((x) => x.id === setId);
      const to = from + dir;
      if (from === -1 || to < 0 || to >= sorted.length) return s;
      [sorted[from], sorted[to]] = [sorted[to]!, sorted[from]!];
      const order = new Map(sorted.map((x, i) => [x.id, i]));
      const updated = { ...block, data: { ...block.data, sets: block.data.sets.map((x) => ({ ...x, orderIndex: order.get(x.id) ?? x.orderIndex })) } };
      return { ...s, blocks: s.blocks.map((b, i) => (i === idx ? updated : b)) };
    });
  }
  const optionsSet = $derived(optionsSetId ? data.sets.find((x) => x.id === optionsSetId) ?? null : null);
  const optionsIndex = $derived(optionsSet ? [...data.sets].sort(sortByOrderIndex).findIndex((x) => x.id === optionsSet.id) : -1);
  const optionsNumber = $derived(optionsSet && optionsSet.setType !== "warmup" ? workingSets.findIndex((x) => x.id === optionsSet.id) + 1 : 0);

  async function commitSetDrag() {
    const from = setDragFromIdx;
    const to = setDragToIdx;
    setDragId = null;
    setDragFromIdx = -1;
    setDragToIdx = -1;
    if (from === to || from === -1) return;

    await onMutate((s: WorkoutSession) => {
      const idx = s.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return s;
      const block = s.blocks[idx] as SessionBlock<StrengthBlockData>;
      const sorted = [...block.data.sets].sort(sortByOrderIndex);
      const reordered = [...sorted];
      const [item] = reordered.splice(from, 1);
      reordered.splice(to, 0, item!);
      const updatedSets = block.data.sets.map((set) => {
        const newIdx = reordered.findIndex((r) => r.id === set.id);
        return newIdx !== -1 ? { ...set, orderIndex: newIdx } : set;
      });
      const updated = { ...block, data: { ...block.data, sets: updatedSets } };
      return { ...s, blocks: s.blocks.map((b, i) => (i === idx ? updated : b)) };
    });
  }

  // ── Weights from what's real (X2/X3) ──────────────────────────────────────────────
  // A machine's own settings, the plates on this place's bar, or its dumbbells. Without a
  // place (or for other kit), the weight is typed as before.
  const weightSource = $derived.by((): WeightSource | null => {
    if (bodyweight) return null;
    const machine = exerciseData?.machines.find((m) => m.id === exerciseData?.defaultMachineId);
    if (machine && machineWeightsKg(machine)?.length) return { kind: "machine", machine, placeName: place?.name };
    if (!place || !exercise) return null;
    const barbell = exercise.equipment === "barbell" ? barbellFor(place, exercise.name) : undefined;
    if (barbell) return { kind: "bar", barbell, placeName: place.name };
    if (exercise.equipment === "dumbbell" && place.dumbbells) return { kind: "dumbbells", weightsKg: dumbbellWeightsKg(place.dumbbells), placeName: place.name };
    return null;
  });

  let weightPick = $state<{ setId: string; number: number; weight: number; planned: number | null; last: number | null } | null>(null);

  function openWeightPicker(set: SetEntry, number: number) {
    weightPick = {
      setId: set.id,
      number,
      weight: set.reps > 0 || set.completed ? set.weight : 0,
      planned: set.target?.weight ?? null,
      last: number ? (prevLeadSets[number - 1]?.weight ?? null) : null,
    };
  }

  // ── At the heaviest weight here ──────────────────────────────────────────────────
  const topRung = $derived.by(() => {
    if (!weightSource || weightSource.kind === "bar") return null;
    const rungs = weightSource.kind === "machine" ? (machineWeightsKg(weightSource.machine) ?? []) : weightSource.weightsKg;
    return rungs.length ? rungs[rungs.length - 1]! : null;
  });
  const plannedTop = $derived(
    Math.max(0, ...data.sets.filter((x) => !x.completed && x.setType !== "warmup").map((x) => x.target?.weight ?? x.weight)),
  );
  const atTheTop = $derived(topRung !== null && plannedTop > 0 && plannedTop >= topRung - 0.01);
  const extraLoadAnswer = $derived.by((): ExtraLoad[] | undefined => {
    if (!place || !weightSource) return undefined;
    if (weightSource.kind === "machine") return chosen?.extraLoad;
    return place.extraLoad?.dumbbells;
  });
  const topLabel = $derived(
    topRung === null || !weightSource ? "" :
      `${formatLoad(topRung, $profile.weightUnit, false)} is the heaviest ${weightSource.kind === "machine" ? `on ${weightSource.machine.name}` : "dumbbell"}${place ? ` at ${place.name}` : ""}`,
  );

  // ── Canvas EQ2/EQ3: a machine LogIt doesn't know yet, and who decides at the top ──
  // The plan asks for more than they've ever set on a machine with no numbers: ask, once a workout.
  let unknownDismissed = $state(false);
  const bestOnMachine = $derived(Math.max(0, ...(prevSets ?? []).filter((x) => x.setType !== "warmup").map((x) => x.weight)));
  const unknownTop = $derived(
    onMachine && !unknownDismissed && !weightSource && plannedTop > 0 && bestOnMachine > 0 && plannedTop > bestOnMachine,
  );
  // Canvas EQ3 (1): what the coach picked for the top of the stack, from their program.
  const coachAtTop = $derived.by(() => {
    for (const w of coachProgram?.weeks ?? []) for (const d of w.days) for (const b of d.blocks) {
      if (b.type === "strength" && b.atTop && b.exerciseName.trim().toLowerCase() === data.exerciseName.trim().toLowerCase()) return b.atTop;
    }
    return null;
  });
  const sessionCoach = $derived($currentSession?.source?.kind === "program" && $currentSession.source.coachId ? coachFor($currentSession.source.coachId) : undefined);
  // One target effort for every set goes in the coach's strip; different ones sit under each set (R22).
  const coachRpe = $derived.by(() => {
    const r = workingSets.map((x) => x.targetRpe ?? null);
    return r.length && r[0] != null && r.every((x) => x === r[0]) ? r[0] : null;
  });
  // Coached and at the top with no way past it: weight held, reps up, and the coach told once.
  $effect(() => {
    if (!atTheTop || !sessionCoach || coachAtTop || extraLoadAnswer === undefined || extraLoadAnswer.length || !topLabel) return;
    const key = `logit:at-top-told:${sessionCoach.relationshipId}:${data.exerciseName.toLowerCase()}:${topRung}`;
    if (getAccountItem(key)) return;
    setAccountItem(key, "1");
    void sendMessage(sessionCoach.relationshipId, `${data.exerciseName}: ${topLabel}, so I'm doing more reps there for now. What should come next?`).catch(() => {});
  });
  // Forgot the pin today (canvas, plan 6.15): this session only, at the stack's top with more reps.
  const pinPlanned = $derived(atTheTop && (extraLoadAnswer ?? []).includes("pin") && $kit.includes("pin"));
  async function notToday() {
    if (topRung === null) return;
    for (const x of data.sets.filter((s) => !s.completed && s.setType !== "warmup")) {
      const reps = (x.target?.reps ?? x.reps) + 2;
      await onMutate((s: WorkoutSession) => updateSet(s, blockId, x.id, { weight: topRung!, ...(x.target ? { target: { ...x.target, weight: topRung!, reps } } : {}), withoutKit: ["pin"] }));
    }
    // Three sessions in a row without it: ask once whether they still bring one.
    const k = "logit:pin-forgotten";
    const n = Number(getAccountItem(k) ?? "0") + 1;
    setAccountItem(k, String(n));
    if (n >= 3) stillBringPin = true;
  }
  let stillBringPin = $state(false);

  function answerExtraLoad(extra: ExtraLoad[]) {
    const p = place ? placesStore.byId(place.id) : null;
    if (!p || !weightSource) return;
    if (weightSource.kind === "machine" && chosen) {
      placesStore.save({ ...p, machines: p.machines.map((m) => (m.id === chosen.id ? { ...m, extraLoad: extra } : m)) });
    } else {
      placesStore.save({ ...p, extraLoad: { ...(p.extraLoad ?? {}), dumbbells: extra } });
    }
  }

  // The folded lines (merged design): done sets, or the plan still to do (shown blue).
  const foldedSummary = $derived.by(() => {
    const unit = $profile.weightUnit;
    const done = workingSets.filter((x) => x.completed);
    if (workingSets.length && done.length === workingSets.length) return setsLine(done, unit, bodyweight);
    const todo = workingSets.filter((x) => !x.completed).map((x) => ({
      weight: x.weight || x.target?.weight || 0,
      // A planned range stays a range here, as on Home ("3 sets × 3–6 reps", not "× 3"; seen 2026-12-01).
      reps: x.reps || (x.target ? (x.target.repsMax !== undefined && x.target.repsMax !== x.target.reps ? ([x.target.reps, x.target.repsMax] as [number, number]) : x.target.reps) : 0),
    }));
    // The plan still to do, worded like every plan (concept audit #5); done sets read as logged.
    return todo.length ? planText(todo, unit, bodyweight) : "";
  });
  // Every working set hit the goal's reps: next time goes up to the goal's weight.
  const nextTime = $derived.by(() => {
    const goal = suggestion?.progressGoal;
    if (!goal || goal.weight === undefined || !workingSets.length) return null;
    const hit = workingSets.every((x) => x.completed && x.reps >= goal.reps);
    return hit ? formatLoad(goal.weight, $profile.weightUnit, bodyweight) : null;
  });

  let menuOpen = $state(false);
  let confirmRemove = $state(false);
  let restPickOpen = $state(false);
  const restNowMs = $derived.by(() => {
    const next = workingSets.find((x) => !x.completed) ?? workingSets[0];
    return next ? restForSet(next, groupRest(), $profile.restDefaults) : null;
  });
  function restLabel(ms: number): string {
    return `${Math.floor(ms / 60_000)}:${String(Math.round((ms % 60_000) / 1000)).padStart(2, "0")}`;
  }
  /** "Rest between sets": the sets still to do take it. */
  async function setRestForRemaining(ms: number) {
    await onMutate((s: WorkoutSession) => {
      let next = s;
      for (const x of data.sets) if (!x.completed) next = updateSet(next, blockId, x.id, { restDurationMs: ms });
      return next;
    });
  }
  function openSettings() {
    const id = data.exerciseId ?? exercise?.id;
    if (id) {
      detailTab = "settings";
      detailExerciseId = id;
    }
  }
  const machineValue = $derived(
    chosen ? chosen.name : place && exercise && !onMachine && exercise.equipment === "barbell"
      ? (() => { const bar = barbellFor(place, exercise.name); return bar ? `${formatLoad(bar.barKg, $profile.weightUnit, false)} bar` : null; })()
      : null,
  );
  function openMachine() {
    if (place && placeMachines.length) machinePickerOpen = true;
    else if (onMachine) { editorFrom = "card"; machineEditor = { open: true, machineId: null }; }
    else openHowTo();
  }
  const menuItems = $derived<ActionItem[]>([
    { icon: ChartLine, label: "Progress and history", onSelect: openDetail },
    { icon: ArrowLeftRight, label: "Swap for another exercise", onSelect: openSwap },
    ...(onGroup ? [{ icon: Link2, label: "Superset or circuit with…", onSelect: () => onGroup() }] : []),
    ...(canWarmup && round === undefined
      ? [{ icon: Flame, label: "Add warm-up sets", value: warmupWorkingKg > 0 ? `up to ${formatLoad(warmupWorkingKg, $profile.weightUnit, false)}` : null, disabled: warmupWorkingKg <= 0, onSelect: () => void handleAddWarmup() }]
      : []),
    { icon: Timer, label: "Rest between sets", value: restNowMs ? restLabel(restNowMs) : "Off", onSelect: () => (restPickOpen = true) },
    { icon: MachineIcon, label: onMachine ? "Machine" : "Machine or bar", value: machineValue, onSelect: openMachine },
    ...(onReorder ? [{ icon: ArrowDownUp, label: "Change the order", onSelect: onReorder }] : []),
    { icon: Trash2, label: "Remove from this workout", destructive: true, onSelect: () => (confirmRemove = true) },
  ]);

  // "Last time 59 × 10, 10, 9" under the name (X1).
  const lastTime = $derived.by(() => {
    const done = (prevSets ?? []).filter((x) => x.setType !== "warmup" && x.reps > 0 && x.completed !== false);
    if (!done.length) return "";
    const w = $profile.weightUnit;
    const same = done.every((x) => Math.abs(x.weight - done[0]!.weight) < 0.01);
    return same
      ? `Last time ${formatLoad(done[0]!.weight, w, bodyweight, { withUnit: !bodyweight })} × ${done.map((x) => x.reps).join(", ")}`
      : `Last time ${done.map((x) => `${formatLoad(x.weight, w, bodyweight, { withUnit: false })} × ${x.reps}`).join(" · ")}`;
  });

  function machineDetail(m: PlaceMachine): string {
    const u = m.unit === "lbs" ? "lb" : "kg";
    if (m.weights?.kind === "stack" && m.weights.values.length) return `stack ${m.weights.values[0]}–${m.weights.values.at(-1)} ${u}`;
    if (m.weights?.kind === "linear") return `stack ${m.weights.min}–${m.weights.max ?? "?"} ${u}`;
    return m.loading === "plates" ? "plates" : m.loading === "assisted" ? "assisted" : "";
  }

  function setGripAction(node: HTMLElement, setId: string) {
    let currentId = setId;

    function startDrag(clientY: number) {
      const sorted = [...data.sets].sort(sortByOrderIndex);
      const idx = sorted.findIndex((s) => s.id === currentId);
      if (idx === -1) return false;
      setDragId = currentId;
      setDragFromIdx = idx;
      setDragToIdx = idx;
      setDragStartY = clientY;
      return true;
    }

    function moveDrag(clientY: number) {
      if (setDragId !== currentId) return;
      const total = data.sets.length || 1;
      const rowH = setsListEl ? setsListEl.getBoundingClientRect().height / total : 44;
      const newIdx = Math.max(
        0,
        Math.min(total - 1, Math.round(setDragFromIdx + (clientY - setDragStartY) / rowH)),
      );
      if (newIdx !== setDragToIdx) setDragToIdx = newIdx;
    }

    // The set number is also a button (the set's options): a touch that didn't move is a tap.
    let touchStartY = 0;
    let touchMoved = false;
    // Dragging starts only once the finger or pointer has moved, so a plain tap stays a tap.
    function onTouchStart(e: TouchEvent) {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      touchStartY = e.touches[0]!.clientY;
      touchMoved = false;
    }
    function onTouchMove(e: TouchEvent) {
      e.preventDefault();
      const y = e.touches[0]!.clientY;
      if (!touchMoved && Math.abs(y - touchStartY) > 8) {
        touchMoved = true;
        startDrag(touchStartY);
      }
      if (setDragId === currentId) moveDrag(y);
    }
    function onTouchEnd() {
      if (!touchMoved) { node.click(); return; }
      if (setDragId === currentId) void commitSetDrag();
    }
    let mouseStartY = 0;
    let mouseDragging = false;
    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0) return;
      e.preventDefault();
      mouseStartY = e.clientY;
      mouseDragging = false;
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    }
    function onMouseMove(e: MouseEvent) {
      if (!mouseDragging) {
        if (Math.abs(e.clientY - mouseStartY) <= 6) return;
        mouseDragging = startDrag(mouseStartY);
      }
      moveDrag(e.clientY);
    }
    function onMouseUp() {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (setDragId !== currentId) return;
      void commitSetDrag();
    }

    node.addEventListener("touchstart", onTouchStart, { passive: false });
    node.addEventListener("touchmove", onTouchMove, { passive: false });
    node.addEventListener("touchend", onTouchEnd, { passive: true });
    node.addEventListener("touchcancel", onTouchEnd, { passive: true });
    node.addEventListener("mousedown", onMouseDown);

    return {
      update(newId: string) { currentId = newId; },
      destroy() {
        node.removeEventListener("touchstart", onTouchStart);
        node.removeEventListener("touchmove", onTouchMove);
        node.removeEventListener("touchend", onTouchEnd);
        node.removeEventListener("touchcancel", onTouchEnd);
        node.removeEventListener("mousedown", onMouseDown);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      },
    };
  }
</script>

<ExerciseCard
  {kitWarning}
  exerciseName={data.exerciseName}
  setCount={workingSetCount}
  {doneCount}
  {saving}
  suggestion={cardSuggestion}
  collapsed={round === undefined ? collapsed : false}
  roundView={round !== undefined}
  {hasActiveTimer}
  weightUnit={$profile.weightUnit}
  {bodyweight}
  {grouped}
  {gripAction}
  {stage}
  summary={foldedSummary}
  {nextTime}
  canWarmup={canWarmup && data.sets.length > 0}
  warmupDisabled={warmupWorkingKg <= 0}
  onAddWarmup={handleAddWarmup}
  onMenu={() => (menuOpen = true)}
  onSettings={openSettings}
  onHowTo={timesDone < 3 && showsHowTos(coachProgram) && !(showFirstSetHint && emptyBarStart) ? openHowTo : undefined}
  onToggleCollapse={() => (collapsed = !collapsed)}
  onAddSet={handleAddSet}
  onOpenDetail={openDetail}
  onDismissNudge={handleDismissNudge}
  onAcceptNudge={handleAcceptNudge}
  {lastTime}
  replan={replanLine}
  onToggleReplan={toggleReplan}
>
  {#snippet chip()}
    {#if place && chosen}
      <button type="button" onclick={() => (machinePickerOpen = true)} in:popIn
        class="flex h-9 max-w-full items-center gap-2 rounded-full bg-muted pl-2.5 pr-2 text-left text-[13px] transition-colors active:bg-muted/70"
        aria-label="Machine: {chosen.name} at {place.name}. Change">
        <Rows3 class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span class="min-w-0 truncate"><span class="font-semibold">{chosen.name}</span><span class="text-muted-foreground">{` at ${place.name}`}</span></span>
        {#if chosen.status === "out"}<span class="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-medium text-warning">Out of order</span>{/if}
        <ChevronDown class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    {:else if exercise && machineKinds.includes(exercise.equipment ?? "")}
      {#if !place && placesStore.active.length > 0}
        <button type="button" onclick={() => (whereOpen = true)} in:popIn
          class="flex h-9 max-w-full items-center gap-2 rounded-full border border-dashed border-border pl-2.5 pr-3 text-[13px] text-muted-foreground">
          <MapPin class="h-4 w-4 shrink-0" aria-hidden="true" /><span class="truncate">Which gym are you at?</span>
        </button>
      {:else}
        <button type="button" onclick={() => { editorFrom = "card"; machineEditor = { open: true, machineId: null }; }} in:popIn
          class="flex h-9 max-w-full items-center gap-2 rounded-full border border-dashed border-border pl-2.5 pr-3 text-[13px] text-muted-foreground">
          <Plus class="h-4 w-4 shrink-0" aria-hidden="true" /><span class="truncate">{place ? `Add the machine you use at ${place.name}` : "Add the machine you use"}</span>
        </button>
      {/if}
    {/if}
    {#if myGymNote}
      <div role="status" transition:reveal class="mt-2 flex flex-col gap-1 rounded-lg bg-success/10 px-3 py-2.5 text-success">
        <span class="text-sm font-semibold">Saved to {myGymNote.name}</span>
        <span class="text-[13px] leading-snug text-foreground/80">Your machines now live in a place, so the next exercise that uses this one finds it too. Train somewhere else as well? Add it whenever you like.</span>
        <span class="mt-1 flex gap-2">
          <button type="button" class="min-h-9 rounded-lg border border-success/40 bg-background px-3 text-[13px] font-semibold" onclick={() => { const id = myGymNote?.id; myGymNote = null; if (id) void goto(`/settings/places/${id}`); }}>Rename {myGymNote.name}</button>
          <button type="button" class="min-h-9 rounded-lg px-3 text-[13px] text-foreground/80" onclick={() => (myGymNote = null)}>Got it</button>
        </span>
      </div>
    {/if}
  {/snippet}
  {#snippet notice()}
    <CoachWords words={data.coach} coachName={sessionCoach?.name} rpe={coachRpe} />
    {#if data.weekPlan}
      <!-- B31: the week planner changed this lift's sets this week. -->
      <a href="/progress/weekly-sets" class="mx-3 my-1.5 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-[13px]">
        <span class="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{data.weekPlan.delta > 0 ? "+" : "−"}{Math.abs(data.weekPlan.delta)} set{Math.abs(data.weekPlan.delta) === 1 ? "" : "s"}</span>
        <span class="flex-1">Week plan: {data.weekPlan.why}</span><ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </a>
    {/if}
    {#if unknownTop}
      <!-- Canvas EQ2: a prompt, not a new screen; the machine editor they already have. -->
      <div transition:reveal class="mx-3 my-2 flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
        <p class="text-sm font-semibold">Is {formatLoad(bestOnMachine, $profile.weightUnit, false)} the most this machine goes?</p>
        <p class="text-xs text-muted-foreground">Your plan wants {formatLoad(plannedTop, $profile.weightUnit, false)}. Tell LogIt about this machine and your plan will fit it, here and next time.</p>
        <span class="flex gap-2">
          <button type="button" class="min-h-10 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground" onclick={() => { editorFrom = "card"; machineEditor = { open: true, machineId: chosen?.id ?? null }; }}>Set up this machine</button>
          <button type="button" class="min-h-10 rounded-lg px-3 text-sm" onclick={() => (unknownDismissed = true)}>Not now</button>
        </span>
      </div>
    {:else if atTheTop && topLabel && weightSource?.kind === "machine" && extraLoadAnswer === undefined}
      <div transition:reveal class="mx-3 my-2 flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
        <p class="text-sm font-semibold">{topLabel}. Can you go past it?</p>
        <button type="button" class="min-h-10 self-start rounded-lg border border-border bg-background px-3 text-sm font-medium" onclick={() => { editorFrom = "card"; machineEditor = { open: true, machineId: chosen?.id ?? null }; }}>Set up this machine</button>
      </div>
    {:else if pinPlanned}
      <div transition:reveal class="mx-3 my-1.5 flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
        <span>Past the stack with your pin.</span>
        <button type="button" class="min-h-10 rounded-lg border border-border bg-background px-3 text-xs font-medium" onclick={() => void notToday()}>Not today</button>
      </div>
    {:else if atTheTop && topLabel && sessionCoach && coachAtTop && coachAtTop.then !== "pin"}
      <!-- Canvas EQ3 (1): the coach planned for it. -->
      <p transition:reveal class="mx-3 my-1.5 rounded-lg bg-muted/40 px-3 py-2 text-xs leading-relaxed"><b class="font-semibold">{sessionCoach.name}'s plan.</b> {topLabel}: more reps up to 15, then {coachAtTop.then === "harder" ? coachAtTop.exercise : coachAtTop.then === "slower" ? "slower reps (3 seconds down, a pause)" : `${sessionCoach.name} picks what's next`}.</p>
    {:else if atTheTop && topLabel && sessionCoach && extraLoadAnswer !== undefined && !extraLoadAnswer.length}
      <!-- Canvas EQ3 (2): coached, the coach hasn't decided: weight held, reps up, coach told. -->
      <p transition:reveal class="mx-3 my-1.5 rounded-lg bg-muted/40 px-3 py-2 text-xs leading-relaxed"><b class="font-semibold">At the top.</b> {topLabel}. More reps for now; {sessionCoach.name} has been told and picks what's next.</p>
    {:else if atTheTop && topLabel}
      <AtTheTopCard heaviestLabel={topLabel} kind={weightSource?.kind === "machine" ? "machine" : "dumbbells"} answer={extraLoadAnswer} onAnswer={answerExtraLoad} onSwap={openSwap} />
    {/if}
    {#if stillBringPin}
      <div transition:reveal class="mx-3 my-2 flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
        <p class="text-sm font-semibold">Still bring a stack pin?</p>
        <span class="flex gap-2">
          <button type="button" class="min-h-10 rounded-lg border border-border bg-background px-3 text-sm" onclick={() => { stillBringPin = false; setAccountItem("logit:pin-forgotten", "0"); }}>Yes</button>
          <button type="button" class="min-h-10 rounded-lg border border-border bg-background px-3 text-sm" onclick={() => { stillBringPin = false; setAccountItem("logit:pin-forgotten", "0"); setKit($kit.filter((x) => x !== "pin")); }}>No, plan without it</button>
        </span>
      </div>
    {/if}
  {/snippet}
  {#if round !== undefined}
    <!-- One round of a group: only this exercise's set for that round. -->
    {@const roundSet = [...data.sets].sort(sortByOrderIndex)[round]}
    {#if roundSet}
      {@const workingIdx = workingSets.findIndex((w) => w.id === roundSet.id)}
      {@const roundNum = workingIdx === -1 ? 0 : workingIdx + 1}
      <SwipeRevealRow
        disabled={saving}
        actionsWidth={80}
        onDelete={() => handleDeleteSet(roundSet.id)}
        onSwipeRight={() => { if (optionsSetId === roundSet.id) optionsSetId = null; }}
        onEdit={() => openEditSet(roundSet.id, roundNum || null)}
      >
        <!-- Set rows stay usable while a change saves (changes queue): disabled, a tick right after typing a weight was lost on Android (agent round A4). -->
        <SetRow
          setNumber={roundNum}
          label={roundLabel ?? null}
          lastPrefix={roundLabel ? data.exerciseName : ""}
          setType={roundSet.setType}
          reps={roundSet.reps}
          weight={roundSet.weight}
          weightUnit={$profile.weightUnit}
          {bodyweight}
          {assisted}
          rpe={roundSet.rpe ?? null}
          prev={roundNum ? (prevLeadSets[roundNum - 1] ?? null) : null}
          target={roundSet.target ?? null}
          optionsOpen={optionsSetId === roundSet.id}
          focusReps={focusSetId === roundSet.id}
          focusWeight={focusWeightSetId === roundSet.id}
          onPickWeight={weightSource ? () => openWeightPicker(roundSet, roundNum) : undefined}
          completed={roundSet.completed ?? false}
          gripAction={noopGripAction}
          onRepsChange={(r) => handleRepsChange(roundSet.id, r)}
          onWeightChange={(w) => handleWeightChange(roundSet.id, w)}
          onComplete={() => handleComplete(roundSet.id)}
          onEffort={canRate(roundSet) ? () => toggleEffort(roundSet) : undefined}
          effortOpen={effortSetId === roundSet.id}
        />
      </SwipeRevealRow>
      {@render setExtras(roundSet, roundNum || null)}
    {/if}
  {:else if data.sets.length > 0}
    <!-- After its sets, not in the middle of them: it popped up mid-workout (round 30, Dev; call L). -->
    {#if exercise && needsSetup(exercise) && data.sets.every((x) => x.completed || x.setType === "warmup")}
      {#key exercise.id}
        <FinishSetupCard {exercise} onsaved={(updated) => (exercise = updated)} onmerged={(into) => (exercise = into)} />
      {/key}
    {/if}
    {#if showFirstSetHint}
      <div class="mx-3 my-2 flex flex-col gap-1 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5">
        {#if bodyweight}
          <p class="text-sm font-semibold">First time? Do as many good reps as you can.</p>
          <p class="text-xs text-muted-foreground">LogIt plans every set after this one from it.</p>
        {:else}
          <!-- One first-time flow for every lift (decision 2): the app moves the next set, the lifter only answers. -->
          <p class="text-sm font-semibold">{emptyBarStart ? `Start with the empty bar: ${formatWeight(emptyBarKg, $profile.weightUnit)}` : "First time: start light"}</p>
          <p class="text-xs text-muted-foreground">Do {coachReps ?? (firstTimeMin > 1 && firstTimeMin < firstTimeReps ? `${firstTimeMin}–${firstTimeReps}` : firstTimeReps)} slow reps. After each set, say how many more you could have done: 3 or more and the next set goes up; 2 or fewer, that's your weight.</p>
          <!-- Named for what it opens: on an empty-bar start the header hides its How to, so this is it; otherwise it's the weight help (21.90). -->
          <button type="button" class="mt-1 h-11 w-fit rounded-[10px] border border-border px-3.5 text-sm font-medium" aria-label={emptyBarStart ? `How to do ${data.exerciseName}` : undefined} onclick={() => (emptyBarStart ? openHowTo() : (weightHelpOpen = true))}>{emptyBarStart ? "How to" : "Finding your weight"}</button>
        {/if}
      </div>
    {/if}
    <SetsTableHeader weightUnit={$profile.weightUnit} {repRange} {assisted} />
    {@const sortedSets = [...data.sets].sort(sortByOrderIndex)}
    {@const liveSets = liveSetOrder(sortedSets)}
    {@const liveGroups = buildSetGroups(liveSets)}
    <div bind:this={setsListEl}>
      {#each liveGroups as group (group.lead?.id ?? group.drops[0]?.id)}
        <div transition:reveal>
        {#if group.lead}
          {@const lead = group.lead}
          <SwipeRevealRow
            disabled={saving}
            actionsWidth={80}
            onDelete={() => handleDeleteSet(lead.id)}
        onSwipeRight={() => { if (optionsSetId === lead.id) optionsSetId = null; }}
            onEdit={() => openEditSet(lead.id, group.leadNum)}
          >
            <SetRow
              setNumber={group.leadNum}
              setType={lead.setType}
              reps={lead.reps}
              weight={lead.weight}
              weightUnit={$profile.weightUnit}
              {bodyweight}
              {assisted}
              rpe={lead.rpe ?? null}
              targetRpe={coachRpe == null ? lead.targetRpe : undefined}
              prev={prevLeadSets[group.leadNum - 1] ?? null}
              added={lead.added ?? false}
              target={lead.target ?? null}
              optionsOpen={optionsSetId === lead.id}
              focusReps={focusSetId === lead.id}
              focusWeight={focusWeightSetId === lead.id}
              onPickWeight={weightSource ? () => openWeightPicker(lead, group.leadNum) : undefined}
              completed={lead.completed ?? false}
              disabled={setDragId !== null}
              gripAction={(node) => setGripAction(node, lead.id)}
              onRepsChange={(r) => handleRepsChange(lead.id, r)}
              onWeightChange={(w) => handleWeightChange(lead.id, w)}
              onComplete={() => handleComplete(lead.id)}
              onEffort={canRate(lead) ? () => toggleEffort(lead) : undefined}
              effortOpen={effortSetId === lead.id}
            />
          </SwipeRevealRow>
          {@render setExtras(lead, group.leadNum)}
        {/if}

        {#if group.drops.length > 0}
          <div class="ml-3 border-l-2 border-primary/30 bg-muted/20">
            {#each group.drops as drop (drop.id)}
              <SwipeRevealRow
                disabled={saving}
                actionsWidth={80}
                onDelete={() => handleDeleteSet(drop.id)}
        onSwipeRight={() => { if (optionsSetId === drop.id) optionsSetId = null; }}
                onEdit={() => openEditSet(drop.id)}
              >
                <SetRow
                  setNumber={0}
                  setType={drop.setType}
                  reps={drop.reps}
                  weight={drop.weight}
                  weightUnit={$profile.weightUnit}
                  {bodyweight}
                  {assisted}
                  rpe={drop.rpe ?? null}
                  target={drop.target ?? null}
                  optionsOpen={optionsSetId === drop.id}
                  focusReps={focusSetId === drop.id}
                  focusWeight={focusWeightSetId === drop.id}
                  onPickWeight={weightSource ? () => openWeightPicker(drop, 0) : undefined}
                  completed={drop.completed ?? false}
                  disabled={setDragId !== null}
                  gripAction={noopGripAction}
                  onRepsChange={(r) => handleRepsChange(drop.id, r)}
                  onWeightChange={(w) => handleWeightChange(drop.id, w)}
                  onComplete={() => handleComplete(drop.id)}
                />
              </SwipeRevealRow>
              {@render setExtras(drop, null)}
            {/each}
            <div class="px-3 py-1.5">
              <button type="button" class={addButton} disabled={saving} onclick={() => handleAddDrop(group.drops[group.drops.length - 1]!.id)}>
                <Plus class="h-3.5 w-3.5" /> {group.drops.at(-1)!.setType === "rest-pause" ? "Add a mini-set" : group.drops.at(-1)!.setType === "myo-reps" ? "Add a myo set" : "Add drop"}
              </button>
            </div>
          </div>
        {/if}
        </div>
      {/each}
    </div>
  {:else}
    <div class="flex flex-wrap gap-2 px-3 pt-1 pb-3">
      <button type="button" class={addButton} disabled={saving} onclick={handleAddSet}>
        <Plus class="h-3.5 w-3.5" /> Add first set
      </button>
      {#if canWarmup}
        <button type="button" class={addButton} disabled={saving || warmupWorkingKg <= 0} onclick={handleAddWarmup} transition:reveal>
          <Plus class="h-3.5 w-3.5" /> Warm-up sets
        </button>
      {/if}
    </div>
  {/if}
</ExerciseCard>

{#if optionsSet}
  <SetOptionsSheet
    open={!!optionsSet}
    onOpenChange={(v) => { if (!v) optionsSetId = null; }}
    title="{optionsNumber ? `Set ${optionsNumber}` : setTypeMeta(optionsSet.setType).label} · {data.exerciseName}"
    subtitle={optionsSet.target ? `Planned ${formatLoad(optionsSet.target.weight, $profile.weightUnit, bodyweight)} × ${optionsSet.target.reps}` : null}
    setType={optionsSet.setType}
    rpe={optionsSet.rpe}
    note={optionsSet.note}
    restMs={restFor(optionsSet) ?? undefined}
    disabled={saving}
    canMoveUp={optionsIndex > 0}
    canMoveDown={optionsIndex !== -1 && optionsIndex < data.sets.length - 1}
    onChange={(patch) => patchSet(optionsSet.id, patch)}
    onMoveUp={() => void moveSet(optionsSet.id, -1)}
    onMoveDown={() => void moveSet(optionsSet.id, 1)}
    onDelete={() => void handleDeleteSet(optionsSet.id)}
  />
{/if}

<ActionSheet
  open={menuOpen}
  onOpenChange={(v) => (menuOpen = v)}
  title={data.exerciseName}
  subtitle={[exercise?.primaryMuscles?.[0], exercise?.equipment].filter(Boolean).join(" · ") || null}
  items={menuItems}
/>

<ConfirmDialog
  title="Remove {data.exerciseName}?"
  description="Removes this exercise and all its sets from the workout."
  confirmLabel="Remove"
  {saving}
  onConfirm={onDelete}
  open={confirmRemove}
  onOpenChange={(v: boolean) => (confirmRemove = v)}
/>

<RestPickerSheet
  open={restPickOpen}
  onOpenChange={(v) => (restPickOpen = v)}
  title="Rest between sets"
  subtitle="{data.exerciseName} · the sets still to do"
  valueMs={restNowMs ?? 0}
  onSave={(ms) => void setRestForRemaining(ms)}
/>

{#if coachSwap}
  <CoachSwapSheet
    open={swapOpen}
    target={coachSwap.target}
    coach={coachSwap.coach}
    onOpenChange={(v) => (swapOpen = v)}
    onPick={handleCoachSwap}
  />
{:else}
  <SwapSheet
    open={swapOpen}
    onOpenChange={(v) => (swapOpen = v)}
    exerciseName={data.exerciseName}
    exerciseId={data.exerciseId}
    {place}
    {doneCount}
    totalCount={workingSetCount}
    canChangePlan={$currentSession?.source?.kind === "split"}
    splitId={$currentSession?.source?.kind === "split" ? $currentSession.source.parentId : undefined}
    onPick={(sel, changePlan) => handleSwap(sel, changePlan)}
  />
{/if}

{#snippet setExtras(set: SetEntry, num: number | null)}
  <div data-set-extras={set.id}>
    {#if effortSetId === set.id && optionsSetId !== set.id}
      <div transition:reveal>
        <EffortPrompt setNumber={num} value={set.rpe ?? null} onAnswer={(rpe) => onEffortAnswer(set, rpe)} />
      </div>
    {/if}
  </div>
{/snippet}

<Dialog.Root open={weightHelpOpen} onOpenChange={(v) => (weightHelpOpen = v)}>
  <Dialog.Content class="max-h-[88svh] overflow-y-auto sm:max-w-[420px]">
    <Dialog.Header><Dialog.Title>Finding your working weight</Dialog.Title><Dialog.Description class="sr-only">How to find the weight to use</Dialog.Description></Dialog.Header>
    <WorkingWeight coachName={coachProgram ? (coachFor(coachProgram.coachId)?.name ?? null) : null} />
  </Dialog.Content>
</Dialog.Root>

<ExerciseDetailSheet
  coach={coachProgram ? { name: coachFor(coachProgram.coachId)?.name ?? "Your coach", howTo: coachHowTo } : null}
  exerciseId={detailExerciseId}
  excludeSessionId={$currentSession?.id}
  onClose={() => {
    detailExerciseId = null;
    // Pick up any edits (name, how it progresses) made in the sheet.
    void loadExerciseData(data.exerciseId, data.exerciseName);
    void loadSuggestion(data.exerciseName, data.exerciseId);
  }}
  tab={detailTab}
  onMachine={(p, machineId) => {
    detailExerciseId = null;
    editorPlace = p;
    editorFrom = "exercise";
    machineEditor = { open: true, machineId };
  }}
>
  {#snippet today()}
    {#if cardSuggestion && cardSuggestion.sets.length}
      <div class="flex flex-col gap-1 rounded-xl bg-info/10 px-3.5 py-3 text-sm text-info">
        <span>Today: {cardSuggestion.label ?? `${workingSetCount || cardSuggestion.sets.length} ${(workingSetCount || cardSuggestion.sets.length) === 1 ? "set" : "sets"}`}</span>
        {#if cardSuggestion.change?.detail}<span class="text-[13px]">{cardSuggestion.change.detail}</span>{/if}
      </div>
    {/if}
  {/snippet}
</ExerciseDetailSheet>

{#if place && exercise && placeMachines.length}
  <MachinePickerSheet
    open={machinePickerOpen}
    {place}
    exerciseId={exercise.id}
    exerciseName={data.exerciseName}
    machines={placeMachines}
    currentId={chosen?.id ?? null}
    lastTimeOn={(id) => usedToday(id) ?? lastOnMachine.get(id) ?? null}
    onOpenChange={(v) => (machinePickerOpen = v)}
    onPick={(m) => { forceReplan = true; void onMutate((s: WorkoutSession) => useMachineToday(s, blockId, m.id)); }}
    onEdit={(m) => { machinePickerOpen = false; editorFrom = "picker"; machineEditor = { open: true, machineId: m.id }; }}
    onAdd={() => { machinePickerOpen = false; editorFrom = "picker"; machineEditor = { open: true, machineId: null }; }}
    onChangePlace={placesStore.active.length > 0 ? () => (whereOpen = true) : undefined}
  />
{/if}

{#if exercise}
  <MachineEditorSheet
    open={machineEditor.open}
    place={editorPlace === undefined ? place : editorPlace}
    machineId={machineEditor.machineId}
    forExercise={machineEditor.machineId ? null : { id: exercise.id, name: data.exerciseName }}
    backLabel={editorFrom === "picker" ? "Which machine?" : editorFrom === "exercise" ? data.exerciseName : "Back to the workout"}
    onOpenChange={(v) => {
      machineEditor = { ...machineEditor, open: v };
      if (v) return;
      editorPlace = undefined;
      // Closed without saving: back to where it was opened from.
      if (!editorSaved) {
        if (editorFrom === "picker") machinePickerOpen = true;
        else if (editorFrom === "exercise" && exercise) { detailTab = "howto"; detailExerciseId = exercise.id; }
      }
      editorSaved = false;
      editorFrom = "card";
    }}
    onSaved={(r) => void machineSaved(r)}
  />
{/if}

{#if whereOpen && $currentSession}
  <WhereTodaySheet session={$currentSession} changing
    onPick={(placeId) => { whereOpen = false; void onMutate((s: WorkoutSession) => ({ ...s, placeId, placeAsked: true })); }} />
{/if}

{#if weightSource && weightPick}
  <WeightPickerSheet
    open={!!weightPick}
    source={weightSource}
    title="{weightPick.number ? `Set ${weightPick.number}` : 'Warm-up'} · {data.exerciseName}"
    weightKg={weightPick.weight}
    plannedKg={weightPick.planned}
    lastKg={weightPick.last}
    unit={$profile.weightUnit}
    onOpenChange={(v) => { if (!v) weightPick = null; }}
    onPick={(kg) => { const id = weightPick?.setId; if (id) void handleWeightChange(id, kg); }}
  />
{/if}
