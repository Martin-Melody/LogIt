// The coach sandbox's sample clients: who they are, the history they start with, and what
// they do in reply to their coach. Pure functions only; sandboxDriver.ts runs them against
// the API. Everything is built with the same domain code the apps use (sessions, diary days,
// check-in answers, program-day workouts), so a change to those shapes reaches the samples
// too, and sandbox.test.ts checks the result still reads back the way the apps read it.
//
// Round 28 (Martin, 2 Dec): all three are as full as a real client a few weeks in: a program from you, workouts
// logged against it, past check-ins you reviewed and replied to, a message thread, and something waiting for you.

import type { Sharing } from "../api/coachApi";

// Everything shared (same as coachApi's SHARE_ALL; not imported so this file has no API code in it).
const SHARE_ALL: Sharing = { workouts: true, nutrition: true, bodyweight: true, habits: true, checkins: true };
import type { RemoteMessage } from "../api/messagesApi";
import {
  createCheckinSchedule, createSubmission, currentPeriodIndex, markSubmitted, periodDueMs, setAnswer,
  type CheckinQuestion, type CheckinSchedule, type CheckinSubmission,
} from "../domain/Checkin";
import { FIND_YOUR_WEIGHTS_PACK, WEIGHT_FINDER_ID, copyProgramForClient, createCoachProgram, putPhase, type CoachProgram, type ProgramDay } from "../domain/CoachProgram";
import { estimated1RM } from "../domain/oneRepMax";
import { WEEK_TYPES } from "../domain/weekTypes";
import { coreExerciseById } from "../domain/coreExercises";
import { createId } from "../domain/ids";
import { addDiaryItem, createDiaryDay, createWeightEntry, type DiaryDay, type WeightEntry } from "../domain/nutrition";
import { programDaySession } from "../domain/programDaySession";
import { sourceFromProgramDay } from "../domain/sessionHistory";
import { addExercise, addSet, getExercises, type WorkoutSession } from "../domain/workout";

export type SampleKey = "niamh" | "conor" | "dara";

export type SampleSpec = {
  key: SampleKey;
  displayName: string;
  /** Coached from the start. Niamh isn't: she asks through the coach's first invite link. */
  active: boolean;
  sharing: Sharing;
  /** Shown when the coach adds them. */
  about: string;
  /** How long they've been your client (the server dates the coaching from it). */
  sinceDaysAgo: number;
  /** Replies to what the coach wrote: the first whose pattern matches. Nothing claims a workout that didn't happen. */
  answers: { when: RegExp; say: string }[];
  /** When nothing matches, in turn. */
  replies: string[];
  /** Their answer to a free-text check-in question about the week (the latest; earlier weeks are in their story). */
  checkinNote: string;
  /** What they say to a question about pain or injuries. */
  injuryNote: string;
  /** What they say to a question about food. */
  foodNote: string;
  /** Their bodyweight now, and four weeks ago (the log runs between them). */
  weightKg: number;
  weightStartKg: number;
};

export const SAMPLE_CLIENTS: SampleSpec[] = [
  {
    key: "niamh",
    displayName: "Niamh",
    active: false,
    sharing: { ...SHARE_ALL },
    about: "29, new to coaching. Three weeks of her own training in the app. Asks to join through the first invite link you make, with her goals and an old shoulder injury, then starts the program you give her.",
    sinceDaysAgo: 0,
    answers: [
      { when: /shoulder|overhead|press|injur|pain|hurt|sore/i, say: "It only niggles at the top of an overhead press. Dumbbells and push-ups are fine." },
      { when: /goal|why|want|hope|aim/i, say: "A proper pull-up, and squatting my bodyweight by the summer." },
      { when: /food|eat|protein|calorie|diet|meal/i, say: "I don't track yet, but I'm happy to start. I'm probably low on protein." },
      { when: /start|program|plan|monday|week/i, say: "Brilliant, I'll start Monday!" },
      { when: /check-?in/i, say: "Will do, Sunday evening suits me." },
    ],
    replies: ["Thank you! Excited to get started.", "Will do, thanks!", "Makes sense, thanks for explaining."],
    checkinNote: "Loved the first week. A bit sore after the squats but fine now.",
    injuryNote: "Left shoulder, from years of camogie. Fine unless I press overhead with a bar.",
    foodNote: "Breakfast and lunch are good, dinner's whatever's quick.",
    weightKg: 63.2,
    weightStartKg: 63.8,
  },
  {
    key: "conor",
    displayName: "Conor",
    active: true,
    sharing: { ...SHARE_ALL },
    about: "31, your client for 4 weeks, in week 4 of Upper / Lower strength: a week finding his weights, then Linear, a lighter week to finish. His copy swaps squats for leg press (left knee). Wants to drop 3 kg for a wedding in March; his latest check-in and a question are waiting for you.",
    sinceDaysAgo: 26,
    answers: [
      { when: /knee|stairs|squat|pain|hurt|sore|physio/i, say: "Stairs are fine now. It's only deep squats that set it off, so leg press from this week suits me." },
      { when: /pint|drink|wedding|alcohol|beer/i, say: "Ha, noted. A few and back on track Monday." },
      { when: /food|eat|protein|calorie|kcal|diet|meal|lunch/i, say: "Around 2,200 most days. Protein's the hard bit at lunch, I'll add a shake." },
      { when: /check-?in/i, say: "Will do, Sunday evening as usual." },
      { when: /program|plan|block|swap|leg press|deload|next week/i, say: "Sounds good, I'll do that from Monday." },
      { when: /weight|scale|kg/i, say: "Down about 2 kg since I started, a bit slower this week." },
    ],
    replies: ["Thanks, makes sense.", "Grand, will do.", "Sounds good, talk Sunday."],
    checkinNote: "Knee's much better without the squats, and leg press feels solid.",
    injuryNote: "Left knee, patellar tendon. Saw a physio in October; deep squats set it off.",
    foodNote: "Mostly on track, one takeaway at the weekend.",
    weightKg: 82.4,
    weightStartKg: 84.3,
  },
  {
    key: "dara",
    displayName: "Dara",
    active: true,
    sharing: { workouts: true, nutrition: false, bodyweight: false, habits: false, checkins: true },
    about: "26, back after a summer off, in the last week of Back to training. Shares workouts and check-ins but not food or weight, so you see the privacy switches from your side. Missed this week's check-in, and asked about a swap.",
    sinceDaysAgo: 26,
    answers: [
      { when: /goblet|swap|leg press|instead|machine/i, say: "Perfect, goblets it is. Thanks!" },
      { when: /check-?in|missed|forgot|nudge|reminder/i, say: "Sorry, Sunday got away from me. Sending it now." },
      { when: /next|block|after|program|plan/i, say: "I'd love another block. Could it be 3 days a week this time?" },
      { when: /food|eat|weight|scale|diet/i, say: "I'd rather keep food and weight to myself for now, if that's OK." },
    ],
    replies: ["Cheers!", "Will do.", "Grand, thanks."],
    checkinNote: "Good week, legs were wrecked after Tuesday though.",
    injuryNote: "Nothing, all good.",
    foodNote: "I'd rather not say.",
    weightKg: 71.8,
    weightStartKg: 71.8,
  },
];

export const sampleSpec = (key: string) => SAMPLE_CLIENTS.find((s) => s.key === key);

// ── Time ────────────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const HOUR = 3_600_000;

function isoDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The Monday `weeksBack` weeks before this week's Monday. */
function mondayBefore(now: number, weeksBack: number): number {
  const today = startOfDay(now);
  const sinceMonday = (new Date(today).getDay() + 6) % 7;
  return today - (sinceMonday + 7 * weeksBack) * DAY;
}

// ── Programs and workouts ──────────────────────────────────────────────────

type Lift = { id: string; sets: number; reps: number; startKg: number; stepKg: number };
type DayPlan = { name: string; weekday: number; lifts: Lift[] };
type ProgramPlan = {
  name: string; description: string; weeks: number; days: DayPlan[];
  /** Week 1 finds their weights (LogIt's Weight finder), and the program plans from what it found. */
  findWeek?: boolean;
  /** A lighter week (half the sets) at this week number. */
  deloadWeek?: number;
  archived?: boolean;
};
/** A client's copy of one of your programs: started `weeksBack` weeks before this week's Monday. */
type Assigned = { template: string; weeksBack: number; swap?: { fromWeek: number; day: string; from: string; to: Lift }; handoffWeek?: number };

const L = (id: string, sets: number, reps: number, startKg: number, stepKg = 2.5): Lift => ({ id, sets, reps, startKg, stepKg });

/** Your program library: templates you've built, one archived (round 28: phases, templates changed for one client). */
const TEMPLATES: Record<string, ProgramPlan> = {
  upperLower: {
    name: "Upper / Lower strength", description: "Three days: upper, lower, upper. A week finding weights, four building, a lighter week.",
    weeks: 6, findWeek: true, deloadWeek: 6,
    days: [
      { name: "Upper A", weekday: 1, lifts: [L("core_bench_press", 3, 8, 75), L("core_barbell_row", 3, 10, 62.5), L("core_overhead_press", 3, 8, 42.5, 1.25), L("core_lat_pulldown", 3, 12, 57.5)] },
      { name: "Lower", weekday: 3, lifts: [L("core_squat", 3, 6, 100), L("core_romanian_deadlift", 3, 8, 82.5), L("core_leg_press", 3, 12, 150, 5)] },
      { name: "Upper B", weekday: 5, lifts: [L("core_incline_dumbbell_press", 3, 10, 26, 2), L("core_seated_cable_row", 3, 12, 55), L("core_lateral_raise", 3, 15, 8, 1), L("core_tricep_pushdown", 3, 12, 27.5)] },
    ],
  },
  fullBody: {
    name: "Beginner full body", description: "Three full-body days for someone new to a plan. Finds their weights in week 1.",
    weeks: 4, findWeek: true,
    days: [
      { name: "Full Body A", weekday: 1, lifts: [L("core_goblet_squat", 3, 10, 16, 2), L("core_dumbbell_bench_press", 3, 10, 12, 1), L("core_seated_cable_row", 3, 12, 35)] },
      { name: "Full Body B", weekday: 3, lifts: [L("core_romanian_deadlift", 3, 10, 30), L("core_lat_pulldown", 3, 10, 35), L("core_hip_thrust", 3, 10, 40)] },
      { name: "Full Body C", weekday: 5, lifts: [L("core_leg_press", 3, 12, 60, 5), L("core_incline_dumbbell_press", 3, 10, 10, 1), L("core_face_pull", 3, 15, 12.5)] },
    ],
  },
  backToTraining: {
    name: "Back to training", description: "Two full-body days to ease back in after time off.",
    weeks: 4,
    days: [
      { name: "Full Body A", weekday: 2, lifts: [L("core_goblet_squat", 3, 10, 20, 2), L("core_dumbbell_bench_press", 3, 10, 16, 2), L("core_lat_pulldown", 3, 12, 45), L("core_leg_curl", 3, 12, 30)] },
      { name: "Full Body B", weekday: 4, lifts: [L("core_leg_press", 3, 12, 100, 5), L("core_seated_cable_row", 3, 12, 40), L("core_hip_thrust", 3, 10, 60), L("core_face_pull", 3, 15, 15)] },
    ],
  },
  summer: {
    name: "Summer at home", description: "Dumbbells and bodyweight while the gym was out of reach. Finished.",
    weeks: 4, archived: true,
    days: [
      { name: "Home A", weekday: 2, lifts: [L("core_goblet_squat", 3, 12, 12, 2), L("core_dumbbell_bench_press", 3, 12, 10, 1), L("core_hip_thrust", 3, 12, 20)] },
      { name: "Home B", weekday: 4, lifts: [L("core_romanian_deadlift", 3, 12, 20), L("core_incline_dumbbell_press", 3, 12, 8, 1), L("core_lateral_raise", 3, 15, 4, 1)] },
    ],
  },
};

const ASSIGNED: Partial<Record<SampleKey, Assigned>> = {
  // Week 4 of 6: found his weights in week 1 (you checked them in week 2); squats swapped for leg press from week 4.
  conor: { template: "upperLower", weeksBack: 3, handoffWeek: 2, swap: { fromWeek: 4, day: "Lower", from: "core_squat", to: L("core_leg_press", 3, 10, 160, 5) } },
  // The last of 4 weeks.
  dara: { template: "backToTraining", weeksBack: 3 },
};

/** Weeks before the coaching started: their own training, no program. */
const OWN_TRAINING: Partial<Record<SampleKey, { fromDaysAgo: number; toDaysAgo: number; weekdays: number[]; days: DayPlan[] }>> = {
  // Niamh's three weeks on her own before she asks (she shares them once she joins).
  niamh: {
    fromDaysAgo: 21, toDaysAgo: 2, weekdays: [1, 3, 5],
    days: [
      { name: "Full body", weekday: 0, lifts: [L("core_goblet_squat", 3, 10, 14, 2), L("core_dumbbell_bench_press", 3, 10, 10, 1), L("core_seated_cable_row", 3, 12, 30), L("core_lat_pulldown", 3, 10, 30)] },
    ],
  },
  // Conor's first days with you, before the block started.
  conor: {
    fromDaysAgo: 26, toDaysAgo: 1, weekdays: [1, 3, 5],
    days: [
      { name: "Upper", weekday: 0, lifts: [L("core_bench_press", 3, 8, 72.5), L("core_barbell_row", 3, 10, 60), L("core_overhead_press", 3, 8, 42.5)] },
      { name: "Lower", weekday: 0, lifts: [L("core_squat", 3, 6, 97.5), L("core_romanian_deadlift", 3, 8, 80), L("core_leg_press", 3, 12, 140)] },
    ],
  },
};

const kgAt = (lift: Lift, week: number) => Math.round((lift.startKg + lift.stepKg * week) / 0.5) * 0.5;

/** One of your templates as a program: the same days every week, week 1's weights typed, Linear +2.5 kg, its phases. */
function buildTemplate(plan: ProgramPlan): CoachProgram {
  const days: ProgramDay[] = plan.days.map((d, i) => ({
    id: createId("pday"), orderIndex: i, name: d.name, weekday: d.weekday,
    blocks: d.lifts.map((l, j) => liftBlock(l, j)),
  })) as ProgramDay[];
  let p: CoachProgram = {
    ...createCoachProgram(plan.name),
    description: plan.description,
    lengthWeeks: plan.weeks,
    rule: { kind: "linear", stepKg: 2.5 },
    archived: !!plan.archived,
    weeks: Array.from({ length: plan.weeks }, (_, w) => ({
      id: createId("pweek"), weekNumber: w + 1,
      days: structuredClone(days).map((d) => ({ ...d, id: `${d.id}_w${w + 1}` })),
      ...(plan.deloadWeek === w + 1 ? { type: { kind: "deload" as const, setsTimes: WEEK_TYPES.deload.setsTimes, progression: "pauses" as const } } : {}),
    })),
  } as CoachProgram;
  if (plan.findWeek) p = putPhase(p, { id: createId("phase"), name: "Find your weights", weeks: { from: 1, to: 1 }, findsWeights: true, blockPluginId: WEIGHT_FINDER_ID, pack: FIND_YOUR_WEIGHTS_PACK });
  return p;
}

function liftBlock(l: Lift, j: number) {
  return {
    type: "strength" as const, id: createId("pblock"), orderIndex: j,
    exerciseName: coreExerciseById(l.id)!.name, exerciseId: l.id,
    sets: Array.from({ length: l.sets }, (_, k) => ({ id: createId("pset"), orderIndex: k, setType: "normal" as const, reps: l.reps, weight: l.startKg, restSec: 120 })),
  };
}

/** The client's copy: started on a past Monday, with any swap you made for them, and the found weights you checked. */
function assign(plan: ProgramPlan, template: CoachProgram, a: Assigned, now: number): { copy: CoachProgram; startMs: number } {
  const startMs = mondayBefore(now, a.weeksBack);
  let copy = copyProgramForClient(template, { mode: "fixed-date", startDateMs: startMs });
  if (a.swap) {
    const swap = a.swap;
    copy = { ...copy, weeks: copy.weeks.map((w) => w.weekNumber < swap.fromWeek ? w : {
      ...w,
      days: w.days.map((d) => d.name !== swap.day ? d : {
        ...d,
        blocks: d.blocks.map((b) => (b.type === "strength" && b.exerciseId === swap.from ? { ...liftBlock(swap.to, b.orderIndex), note: "Instead of squats while the knee settles." } : b)),
      }),
    }) } as CoachProgram;
  }
  const find = copy.phases?.find((p) => p.findsWeights);
  if (find && a.handoffWeek) {
    const e1rm: Record<string, number> = {};
    for (const d of plan.days) for (const l of d.lifts) e1rm[coreExerciseById(l.id)!.name] = Math.round(estimated1RM(l.startKg, l.reps));
    copy = { ...copy, handoffs: [{ phaseId: find.id, checkedAtMs: startMs + 7 * DAY + 9 * HOUR, e1rm }] };
  }
  return { copy, startMs };
}

/** Your templates that no sample is on: one to give Niamh, and an archived one (added once, with the samples). */
export function sampleLibrary(): CoachProgram[] {
  return [buildTemplate(TEMPLATES.fullBody!), buildTemplate(TEMPLATES.summer!)];
}

/** A finished workout of `lifts` at `week`'s weights, with how hard the last set of each felt. */
function workout(name: string, lifts: Lift[], week: number, startedAtMs: number, opts: { shortLast?: string; rpe?: number; finding?: boolean } = {}): WorkoutSession {
  let s: WorkoutSession = { id: createId("sess"), startedAtMs, endedAtMs: startedAtMs + (45 + lifts.length * 4) * 60_000, blocks: [], name };
  for (const lift of lifts) {
    const ex = coreExerciseById(lift.id);
    if (!ex) continue;
    s = addExercise(s, { exerciseName: ex.name, exerciseId: ex.id });
    const entryId = getExercises(s).at(-1)!.id;
    const kg = kgAt(lift, week);
    // Finding weights: each set heavier (80%, 90%, then the weight), how hard each felt answered every set.
    const ramp = [0.8, 0.9, 1];
    for (let i = 0; i < lift.sets; i++) {
      const last = i === lift.sets - 1;
      const short = last && opts.shortLast === lift.id;
      const w = opts.finding ? Math.round((kg * ramp[Math.min(i, 2)]!) / 2.5) * 2.5 || kg : kg;
      s = addSet(s, entryId, { reps: short ? lift.reps - 2 : lift.reps, weight: w });
      if (last || opts.finding) {
        const block = s.blocks.find((b) => b.id === entryId)!;
        const data = block.data as { sets: { rpe?: number | null }[] };
        data.sets[data.sets.length - 1]!.rpe = opts.finding ? [6, 7, 8][Math.min(i, 2)]! : short ? 10 : (opts.rpe ?? 8);
      }
    }
  }
  return completeAllSets(s);
}

function completeAllSets(s: WorkoutSession): WorkoutSession {
  return {
    ...s,
    blocks: s.blocks.map((b) =>
      b.type === "strength"
        ? { ...b, data: { ...(b.data as object), sets: ((b.data as { sets: { reps: number }[] }).sets ?? []).map((set) => ({ ...set, completed: true })) } }
        : b,
    ),
  };
}

// ── Food and weight ─────────────────────────────────────────────────────────

type Meal = { meal: "breakfast" | "lunch" | "dinner" | "snack"; name: string; grams: number; kcal: number; p: number; c: number; f: number; hour: number };
const M = (meal: Meal["meal"], hour: number, name: string, grams: number, kcal: number, p: number, c: number, f: number): Meal => ({ meal, hour, name, grams, kcal, p, c, f });

/** A week of Conor's eating: roughly 2,000–2,400 kcal, one takeaway, a skipped snack. */
const CONOR_WEEK: Meal[][] = [
  [M("breakfast", 7.5, "Porridge with berries", 350, 420, 16, 68, 9), M("lunch", 13, "Chicken and rice", 450, 690, 52, 80, 14), M("snack", 16, "Greek yoghurt", 200, 190, 20, 8, 8), M("dinner", 19, "Beef chilli", 500, 760, 48, 70, 28)],
  [M("breakfast", 7.5, "Scrambled eggs on toast", 300, 480, 28, 36, 24), M("lunch", 13, "Tuna salad wrap", 320, 520, 38, 46, 18), M("snack", 16.5, "Protein shake", 330, 220, 30, 10, 5), M("dinner", 19.5, "Salmon, potatoes and broccoli", 520, 690, 42, 58, 30)],
  [M("breakfast", 7.5, "Porridge with berries", 350, 420, 16, 68, 9), M("lunch", 12.5, "Chicken caesar salad", 380, 560, 44, 18, 34), M("dinner", 19, "Turkey mince pasta", 520, 740, 50, 86, 18), M("snack", 21, "Protein shake", 330, 220, 30, 10, 5)],
  [M("breakfast", 8, "Overnight oats", 300, 410, 22, 58, 10), M("lunch", 13, "Chicken and rice", 450, 690, 52, 80, 14), M("snack", 16, "Banana", 120, 105, 1, 27, 0), M("dinner", 19, "Chicken stir-fry with noodles", 480, 650, 44, 72, 16)],
  [M("breakfast", 7.5, "Scrambled eggs on toast", 300, 480, 28, 36, 24), M("lunch", 13, "Leftover stir-fry", 400, 540, 36, 60, 14), M("snack", 16, "Greek yoghurt", 200, 190, 20, 8, 8), M("dinner", 20, "Chicken curry takeaway with rice", 650, 1050, 46, 110, 44)],
  [M("breakfast", 10, "Full Irish", 450, 820, 42, 40, 54), M("dinner", 18.5, "Steak, chips and salad", 550, 880, 52, 70, 40), M("snack", 21, "Protein shake", 330, 220, 30, 10, 5)],
  [M("breakfast", 9, "Pancakes with yoghurt", 300, 520, 26, 70, 14), M("lunch", 13.5, "Roast chicken dinner", 550, 760, 56, 64, 26), M("snack", 17, "Apple and peanut butter", 200, 290, 8, 30, 16)],
];

/** Niamh logs some days, simpler food: around 1,700 kcal, light on protein (what she told the coach). */
const NIAMH_WEEK: Meal[][] = [
  [M("breakfast", 8, "Granola and milk", 250, 380, 12, 56, 12), M("lunch", 13, "Soup and brown bread", 450, 420, 14, 60, 12), M("dinner", 19, "Chicken fajitas", 450, 640, 36, 64, 24), M("snack", 16, "Banana", 120, 105, 1, 27, 0)],
  [M("breakfast", 8, "Toast with peanut butter", 120, 360, 12, 34, 18), M("lunch", 13, "Ham salad sandwich", 250, 430, 22, 46, 16), M("dinner", 19.5, "Pasta with pesto", 400, 620, 18, 82, 24)],
];

function diaryDay(dayMs: number, meals: Meal[]): DiaryDay {
  let day = { ...createDiaryDay(isoDate(dayMs)), createdAtMs: dayMs + 8 * HOUR, updatedAtMs: dayMs + 21 * HOUR };
  for (const m of meals) {
    day = addDiaryItem(day, { meal: m.meal, name: m.name, grams: m.grams, computed: { kcal: m.kcal, proteinG: m.p, carbsG: m.c, fatG: m.f }, loggedAtMs: dayMs + m.hour * HOUR });
  }
  return { ...day, updatedAtMs: dayMs + 21 * HOUR };
}

/** Their weight on a day: a straight line from four weeks ago to now, with a morning wobble. */
export function weightOn(spec: SampleSpec, dayMs: number, now: number): number {
  const back = Math.max(0, (startOfDay(now) - startOfDay(dayMs)) / DAY);
  const trend = spec.weightKg + ((spec.weightStartKg - spec.weightKg) * Math.min(back, 28)) / 28;
  const wobble = [0, 0.3, -0.2, 0.1, -0.3, 0.2, -0.1][Math.round(back) % 7]!;
  return Math.round((trend + wobble) * 10) / 10;
}

// ── Check-ins and messages ──────────────────────────────────────────────────

type PastCheckin = { period: number; late?: boolean; note: string; energy: number; review?: { reply: string; afterHours: number } };

/** The weekly form's history: periods 0 and 1 reviewed with your reply, period 2 (due yesterday) waiting. */
const PAST_CHECKINS: Partial<Record<SampleKey, PastCheckin[]>> = {
  conor: [
    { period: 0, note: "Finding my weights was good, bench felt strong. Squats a bit stiff on the knee but OK.", energy: 7, review: { reply: "Great start, Conor. I've checked the weights you found: weeks 2 to 5 build from them. Squats to parallel for now.", afterHours: 14 } },
    { period: 1, note: "Knee was sore again after Wednesday's squats, I dropped the last set. Could I swap them for leg press for a while?", energy: 6, review: { reply: "Yes: from week 4 your Lower day has leg press instead of squats. Stop at parallel until then, and tell me how the stairs feel.", afterHours: 18 } },
    { period: 2, note: "First week without squats coming up. Knee's better, only a bit stiff on the stairs.", energy: 7 },
  ],
  dara: [
    { period: 0, note: "Great to be back. Sore for days after the first one!", energy: 6, review: { reply: "Welcome back! Soreness settles after week 2. Keep the weights where they are this week.", afterHours: 20 } },
    { period: 1, note: "Good week, legs were wrecked after Tuesday though.", energy: 7, review: { reply: "Nice work. Add 2 kg to the goblet squat on Tuesday if all 10s feel solid.", afterHours: 12 } },
  ],
};

type ThreadLine = { from: "coach" | "client"; daysAgo: number; hour: number; body: string };

const THREADS: Partial<Record<SampleKey, ThreadLine[]>> = {
  conor: [
    { from: "coach", daysAgo: 24, hour: 18, body: "Welcome aboard, Conor! Have a look at what you've logged so far and I'll have your first block ready for Monday." },
    { from: "client", daysAgo: 24, hour: 19, body: "Thanks! For the record: 31, 180 cm, lifting about 3 years. I want to drop 3 kg for a wedding in March without losing strength. Left knee is the only issue (patellar tendon, physio in October)." },
    { from: "coach", daysAgo: 23, hour: 9, body: "Perfect, that's really useful. We'll keep squats to parallel and build from there. Keep your walks and the Saturday 5k, easy pace." },
    { from: "client", daysAgo: 14, hour: 9, body: "Squats felt off on the left knee again this morning, I dropped the last set." },
    { from: "coach", daysAgo: 14, hour: 12, body: "Good call. Stop at parallel for now; put it in your check-in and we'll decide on Sunday." },
    // Waiting for you.
    { from: "client", daysAgo: 0, hour: -3, body: "Also, is it OK to have a few pints at the wedding on Saturday? Ha" },
  ],
  dara: [
    { from: "coach", daysAgo: 26, hour: 18, body: "Welcome back, Dara! The first block is two full-body days a week to ease you in." },
    { from: "client", daysAgo: 26, hour: 19, body: "Cheers! 26, finally back after the summer off. Tuesdays and Thursdays after work suit me best." },
    { from: "coach", daysAgo: 25, hour: 9, body: "Perfect, that's how it's set up. Food and weight stay private unless you choose to share them." },
    // Waiting for you.
    { from: "client", daysAgo: 1, hour: 20, body: "The leg press is always taken on Thursday evenings. OK if I do goblet squats there instead?" },
  ],
};

// ── The starting story ──────────────────────────────────────────────────────

export type SampleHistory = { sessions: WorkoutSession[]; days: DiaryDay[]; weights: WeightEntry[] };

export type SampleStory = SampleHistory & {
  /** Yours (`template`, unassigned) and their copy, started on a past Monday. */
  program: { template: CoachProgram; copy: CoachProgram } | null;
  /** Yours and their copy of the weekly check-in, anchored so period 2 was due yesterday. */
  form: { template: CheckinSchedule; copy: CheckinSchedule } | null;
  /** Their past check-ins, each with your review (time and reply) when you've done it. */
  checkins: { submission: CheckinSubmission; review: { atMs: number; reply: string } | null }[];
  /** The conversation before today, oldest first. */
  thread: { from: "coach" | "client"; body: string; atMs: number; checkinReplyTo?: CheckinSubmission }[];
};

/** Everything a sample starts with, built fresh each time the sandbox is added (dates follow today). */
export function sampleStory(key: SampleKey, now: number): SampleStory {
  const spec = sampleSpec(key)!;
  const today = startOfDay(now);
  const sessions: WorkoutSession[] = [];
  const days: DiaryDay[] = [];
  const weights: WeightEntry[] = [];

  // Your program for them, if they're on one.
  const a = ASSIGNED[key];
  const plan = a ? TEMPLATES[a.template]! : null;
  let program: SampleStory["program"] = null;
  let programStart = Infinity;
  if (a && plan) {
    const template = buildTemplate(plan);
    const { copy, startMs } = assign(plan, template, a, now);
    program = { template, copy };
    programStart = startMs;
  }

  // Their own training before that.
  const own = OWN_TRAINING[key];
  if (own) {
    let n = 0;
    for (let back = own.fromDaysAgo; back >= own.toDaysAgo; back--) {
      const dayMs = today - back * DAY;
      if (!own.weekdays.includes(new Date(dayMs).getDay()) || back === 9 || dayMs >= programStart) continue; // one missed day
      const p = own.days[n % own.days.length]!;
      sessions.push(workout(p.name, p.lifts, Math.floor((own.fromDaysAgo - back) / 7), dayMs + 18.5 * HOUR, { rpe: 7 }));
      n++;
    }
  }

  // The workouts logged against your program, day by day up to yesterday.
  if (program && plan && a) {
    for (let dayMs = programStart; dayMs < today; dayMs += DAY) {
      const week = Math.floor((dayMs - programStart) / (7 * DAY)); // 0-based
      const day = plan.days.find((d) => d.weekday === new Date(dayMs).getDay());
      if (!day) continue;
      // Conor missed a Friday in week 2; Dara a Thursday in week 2.
      if (key === "conor" && week === 1 && day.weekday === 5) continue;
      if (key === "dara" && week === 1 && day.weekday === 4) continue;
      const copyDay = program.copy.weeks[week]!.days.find((d) => d.name === day.name)!;
      // The copy's own lifts that week (a swap shows), at the template's weights for the week.
      const lifts = copyDay.blocks.flatMap((b) => {
        if (b.type !== "strength") return [];
        const planned = day.lifts.find((l) => l.id === b.exerciseId) ?? (a.swap && a.swap.to.id === b.exerciseId ? a.swap.to : null);
        return planned ? [planned] : [];
      });
      const finding = !!plan.findWeek && week === 0;
      const s = workout(day.name, lifts, finding ? 0 : Math.max(0, week - (plan.findWeek ? 1 : 0)), dayMs + (key === "conor" ? 7.5 : 18.5) * HOUR, {
        finding,
        shortLast: key === "conor" && day.name === "Lower" && week === 1 ? "core_squat" : undefined,
        rpe: week >= 2 ? 9 : 8,
      });
      sessions.push({ ...s, source: sourceFromProgramDay(program.copy, copyDay, programDaySession(copyDay)) });
    }
  }

  // Food and weight, where they share them.
  const menu = key === "conor" ? CONOR_WEEK : key === "niamh" ? NIAMH_WEEK : null;
  if (menu && spec.sharing.nutrition) {
    for (let back = 27; back >= 1; back--) {
      const dayMs = today - back * DAY;
      if (key === "conor" && back === 5) continue; // a day not logged
      if (key === "niamh" && (back > 21 || back % 3 === 0)) continue; // she logs some days
      days.push(diaryDay(dayMs, menu[(new Date(dayMs).getDay() + 6) % 7 % menu.length]!));
    }
  }
  if (spec.sharing.bodyweight) {
    for (let back = 27; back >= 1; back--) {
      if (key === "niamh" ? back % 4 !== 1 : back % 3 === 2) continue;
      const dayMs = today - back * DAY;
      weights.push({ ...createWeightEntry(isoDate(dayMs), weightOn(spec, dayMs, now)), createdAtMs: dayMs + 7 * HOUR, updatedAtMs: dayMs + 7 * HOUR });
    }
  }

  // Your weekly check-in and their answers.
  const past = PAST_CHECKINS[key];
  let form: SampleStory["form"] = null;
  const checkins: SampleStory["checkins"] = [];
  if (past) {
    const template = createCheckinSchedule();
    const anchorMs = today - 22 * DAY + 20 * HOUR; // period 2 due yesterday evening, period 3 runs now
    const copy = { ...template, id: createId("ckin"), sourceId: template.id, own: false, cadence: "weekly" as const, anchorMs };
    form = { template, copy };
    for (const p of past) {
      const dueMs = periodDueMs(copy, p.period);
      const sentMs = dueMs - 2 * HOUR;
      let sub = { ...createSubmission(copy, p.period), createdAtMs: sentMs };
      for (const q of copy.questions) {
        const a = answerFor(spec, q, p.note, p.energy, weightOn(spec, sentMs, now));
        if (a) sub = setAnswer(sub, q.id, a);
      }
      sub = { ...markSubmitted(sub), submittedAtMs: sentMs, updatedAtMs: sentMs };
      checkins.push({ submission: sub, review: p.review ? { atMs: sentMs + p.review.afterHours * HOUR, reply: p.review.reply } : null });
    }
  }

  // The conversation: your replies to the check-ins sit in it too, as they would.
  const thread: SampleStory["thread"] = (THREADS[key] ?? []).map((l) => ({ from: l.from, body: l.body, atMs: today - l.daysAgo * DAY + l.hour * HOUR }));
  for (const c of checkins) if (c.review) thread.push({ from: "coach", body: c.review.reply, atMs: c.review.atMs, checkinReplyTo: c.submission });
  thread.sort((a, b) => a.atMs - b.atMs);

  return { sessions, days, weights, program, form, checkins, thread: thread.filter((l) => l.atMs < now) };
}

/** The history the sample's own app pushes (workouts, food, weight). */
export function sampleHistory(key: SampleKey, now: number): SampleHistory {
  const { sessions, days, weights } = sampleStory(key, now);
  return { sessions, days, weights };
}

// ── What a sample does next ─────────────────────────────────────────────────

/** Everything the driver read for one sample client. */
export type SampleState = {
  key: SampleKey;
  /** The sandbox's view: "None" until Niamh asks, then "Pending", "Active". */
  status: string;
  /** The coach's invite links that work right now. */
  activeLinkCodes: string[];
  /** As the sample: programs assigned to them (with the client-side start time). */
  programs: (CoachProgram & { startedAtMs?: number | null })[];
  sessions: WorkoutSession[];
  schedules: CheckinSchedule[];
  submissions: CheckinSubmission[];
  /** Their thread with the coach, oldest first; `mine` = sent by the sample. */
  thread: RemoteMessage[];
  /** While asking: the coach's offer they can take now (a sample never pays). */
  openOfferId?: string | null;
  coachId: string;
};

export type SampleAction =
  | { kind: "request"; code: string }
  | { kind: "start"; programId: string; startedAtMs: number }
  | { kind: "log"; session: WorkoutSession }
  | { kind: "submit"; submission: CheckinSubmission }
  | { kind: "reply"; body: string }
  | { kind: "take"; offerId: string };

/**
 * A sample's answers to the coach's questions when asking (canvas P2): Niamh says who she is, what she wants,
 * when she trains and what hurts, matched to each question; a sensible pick for choices.
 */
export function sampleAnswers(questions: { id: string; label: string; kind: "text" | "choice"; options: string[] | null }[]): Record<string, string> {
  const niamh = sampleSpec("niamh")!;
  const said: [RegExp, string][] = [
    [/injur|health|condition|pain|medical|hurt/i, niamh.injuryNote],
    [/age|old|born/i, "29"],
    [/experience|how long|lifting|training (history|background)|before/i, "About four months on my own, three days a week. Before that, years of camogie."],
    [/days|often|when|available|schedule|time/i, "Monday, Wednesday and Friday evenings, about an hour."],
    [/equipment|gym|where|kit/i, "A big commercial gym in town, everything I need."],
    [/food|diet|eat|nutrition/i, niamh.foodNote],
    [/goal|want|why|hope|achieve|aim/i, "A proper pull-up, squatting my bodyweight by the summer, and learning to train without guessing."],
  ];
  const out: Record<string, string> = {};
  for (const q of questions) {
    if (q.kind === "choice" && q.options?.length) out[q.id] = q.options[Math.min(1, q.options.length - 1)]!;
    else out[q.id] = said.find(([re]) => re.test(q.label))?.[1] ?? said.at(-1)![1];
  }
  return out;
}

/** How long after the coach acts a sample answers: soon enough to watch, not instant. */
export const REPLY_AFTER_MS = 4_000;
/** How long after starting a program a sample logs its first day (not the same second). */
export const FIRST_WORKOUT_AFTER_MS = 60_000;

export function planSampleActions(state: SampleState, now: number): SampleAction[] {
  const spec = sampleSpec(state.key);
  if (!spec) return [];
  const actions: SampleAction[] = [];

  if (state.status === "None") {
    if (spec.key === "niamh" && state.activeLinkCodes.length > 0) actions.push({ kind: "request", code: state.activeLinkCodes[0] });
    return actions;
  }
  // Asked: the coach answers with an offer, which a sample takes at once (canvas C2 in practice).
  if (state.status === "Pending") {
    if (state.openOfferId) actions.push({ kind: "take", offerId: state.openOfferId });
    return actions;
  }
  if (state.status !== "Active") return actions;

  for (const program of state.programs) {
    if (program.archived) continue;
    // A program set to start on a later date waits for that date, as it would for a real client.
    if (program.startMode === "fixed-date" && (program.startDateMs ?? 0) > now) continue;
    const firstDay = program.weeks[0]?.days.slice().sort((a, b) => a.orderIndex - b.orderIndex)[0];
    const started = program.startMode === "fixed-date" || program.startedAtMs != null;
    if (!started) actions.push({ kind: "start", programId: program.id, startedAtMs: now });
    const logged = state.sessions.some((s) => s.source?.kind === "program" && s.source.parentId === program.id);
    const startedAt = program.startMode === "fixed-date" ? (program.startDateMs ?? 0) : (program.startedAtMs ?? now);
    if (!logged && started && now - startedAt >= FIRST_WORKOUT_AFTER_MS && firstDay && firstDay.blocks.length > 0) {
      actions.push({ kind: "log", session: firstWorkout(program, firstDay, state, now) });
    }
  }

  const coachSince = (ms: number) => state.thread.some((m) => !m.mine && m.createdAtMs > ms);
  for (const schedule of state.schedules) {
    if (schedule.archived || schedule.questions.length === 0) continue;
    const period = currentPeriodIndex(schedule, now);
    if (period == null) continue;
    const sent = (p: number) => state.submissions.some((s) => s.scheduleId === schedule.id && s.periodIndex === p && s.submittedAtMs);
    const fresh = !state.submissions.some((s) => s.scheduleId === schedule.id);
    // A new form is answered straight away (the guides wait for it); a running one near its due date, and a
    // missed one once the coach nudges (Dara, round 28). Answering every week the moment it opened filed a
    // second check-in on top of the one waiting.
    if (!sent(period) && (fresh || periodDueMs(schedule, period) - now < 2 * DAY)) {
      actions.push({ kind: "submit", submission: answerCheckin(spec, schedule, period, now) });
    } else if (period > 0 && !sent(period - 1) && coachSince(periodDueMs(schedule, period - 1))) {
      actions.push({ kind: "submit", submission: answerCheckin(spec, schedule, period - 1, now) });
    }
  }

  const last = state.thread.at(-1);
  if (last && !last.mine && now - last.createdAtMs >= REPLY_AFTER_MS) {
    actions.push({ kind: "reply", body: replyTo(spec, last.body, state.thread.filter((m) => m.mine).length) });
  }
  return actions;
}

/** What they say back: an answer to what you asked, else the next of their usual replies. */
export function replyTo(spec: SampleSpec, coachSaid: string, sentSoFar: number): string {
  return spec.answers.find((a) => a.when.test(coachSaid))?.say ?? spec.replies[sentSoFar % spec.replies.length]!;
}

/** The first day of a program, done: the coach's weights, else what they lifted before, else a light start. */
function firstWorkout(program: CoachProgram & { startedAtMs?: number | null }, day: ProgramDay, state: SampleState, now: number): WorkoutSession {
  const planned = programDaySession(day);
  const lastKg = (name: string) => {
    for (const s of [...state.sessions].sort((a, b) => b.startedAtMs - a.startedAtMs)) {
      const ex = getExercises(s).find((e) => e.exerciseName.toLowerCase() === name.toLowerCase());
      const w = ex?.sets.find((x) => x.weight > 0)?.weight;
      if (w) return w;
    }
    return null;
  };
  const filled: WorkoutSession = {
    ...planned,
    blocks: planned.blocks.map((b) => {
      if (b.type !== "strength") return b;
      const data = b.data as { exerciseName: string; sets: { weight: number; reps: number; rpe?: number | null }[] };
      const guess = lastKg(data.exerciseName) ?? (/dumbbell|goblet/i.test(data.exerciseName) ? 10 : /barbell|bench|squat|deadlift|row|press/i.test(data.exerciseName) ? 30 : 25);
      return { ...b, data: { ...data, sets: data.sets.map((x, i) => ({ ...x, weight: x.weight > 0 ? x.weight : guess, reps: x.reps > 0 ? x.reps : 8, ...(i === data.sets.length - 1 ? { rpe: 8 } : {}) })) } };
    }),
  };
  return completeAllSets({
    ...filled,
    startedAtMs: now - 50 * 60_000,
    endedAtMs: now,
    source: sourceFromProgramDay({ id: program.id, name: program.name, coachId: state.coachId }, day, planned),
  });
}

/** An answer to one question, from the week they had. */
function answerFor(spec: SampleSpec, q: CheckinQuestion, note: string, energy: number, weightKg: number) {
  switch (q.type) {
    case "scale": {
      const min = q.scaleMin ?? 1;
      const max = q.scaleMax ?? 10;
      return { number: /energy/i.test(q.prompt) ? Math.min(max, Math.max(min, energy)) : Math.round(min + (max - min) * 0.6) };
    }
    case "number": return { number: 7 };
    case "weight": return { number: weightKg };
    case "measurement": return { number: spec.key === "conor" ? 88 : spec.key === "niamh" ? 71 : 79 };
    case "boolean": return { bool: true };
    case "choice": return q.options?.length ? { text: q.options[0]! } : undefined;
    case "text":
      if (/pain|injur|hurt|sore|niggle/i.test(q.prompt)) return { text: spec.injuryNote };
      if (/food|eat|diet|nutrition|meal/i.test(q.prompt)) return { text: spec.foodNote };
      if (/sleep/i.test(q.prompt)) return { text: "About 7 hours most nights." };
      if (/next|focus|goal/i.test(q.prompt)) return { text: spec.key === "conor" ? "Keep the knee happy and keep the weight coming down." : "Keep turning up twice a week." };
      return { text: note };
    default: return undefined; // a photo question is left blank
  }
}

export function answerCheckin(spec: SampleSpec, schedule: CheckinSchedule, period: number, now = Date.now()): CheckinSubmission {
  let sub = createSubmission(schedule, period);
  for (const q of schedule.questions) {
    const a = answerFor(spec, q, spec.checkinNote, 6, weightOn(spec, now, now));
    if (a) sub = setAnswer(sub, q.id, a);
  }
  return markSubmitted(sub);
}

