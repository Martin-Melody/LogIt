import { describe, expect, it } from "vitest";
import { createCheckinSchedule, addQuestion, currentPeriodIndex } from "../domain/Checkin";
import { createCoachProgram, setProgramStart, type CoachProgram } from "../domain/CoachProgram";
import { coreExerciseById } from "../domain/coreExercises";
import { dayTotals } from "../domain/nutrition";
import { getExercises } from "../domain/workout";
import { planSampleActions, sampleHistory, sampleLibrary, sampleStory, answerCheckin, sampleSpec, FIRST_WORKOUT_AFTER_MS, REPLY_AFTER_MS, type SampleState } from "./sandbox";

const NOW = new Date(2026, 10, 16, 12, 0, 0).getTime(); // a Monday

function programWithOneDay(): CoachProgram {
  const p = createCoachProgram("Beginner full body");
  const day = {
    id: "day1", orderIndex: 0, name: "Full body A",
    blocks: [{
      type: "strength" as const, id: "b1", orderIndex: 0, exerciseName: "Squat", exerciseId: "core_squat",
      sets: [1, 2, 3].map((i) => ({ id: `s${i}`, orderIndex: i, setType: "normal" as const, reps: 5, weight: 40 })),
    }],
  };
  return { ...p, weeks: [{ ...p.weeks[0], days: [day] }] };
}

function state(patch: Partial<SampleState>): SampleState {
  return {
    key: "conor", status: "Active", activeLinkCodes: [], programs: [], sessions: [], schedules: [],
    submissions: [], thread: [], coachId: "coach-1", ...patch,
  };
}

describe("sample history", () => {
  it("gives Conor his story: a block in week 3, workouts against it, food, a falling weight, check-ins and a thread", () => {
    const st = sampleStory("conor", NOW);
    expect(st.sessions.length).toBeGreaterThanOrEqual(9);
    for (const s of st.sessions) {
      const exercises = getExercises(s);
      expect(exercises.length).toBeGreaterThan(0);
      for (const e of exercises) {
        expect(coreExerciseById(e.exerciseId!), e.exerciseName).toBeTruthy();
        expect(e.sets.every((set) => set.completed && set.reps > 0 && set.weight > 0)).toBe(true);
      }
      expect(s.startedAtMs).toBeLessThan(NOW);
    }
    // Most workouts are the program's days, against his copy.
    const fromProgram = st.sessions.filter((s) => s.source?.kind === "program");
    expect(fromProgram.length).toBeGreaterThanOrEqual(5);
    expect(fromProgram.every((s) => s.source?.parentId === st.program!.copy.id)).toBe(true);
    expect(st.program!.copy.startDateMs).toBeLessThan(NOW - 14 * 86_400_000);
    // The knee: the last squat set came up short in week 2 (from a Thursday on, the latest Lower has no squats).
    const squats = fromProgram.filter((s) => s.name === "Lower").flatMap(getExercises).filter((e) => e.exerciseName === "Squat");
    expect(squats.some((e) => e.sets.at(-1)!.reps < e.sets[0]!.reps)).toBe(true);
    // Varied food, each day over 1,500 kcal, a falling weight.
    expect(new Set(st.days.map((d) => dayTotals(d).kcal)).size).toBeGreaterThan(4);
    for (const d of st.days) expect(dayTotals(d).kcal).toBeGreaterThan(1500);
    expect(st.weights.at(0)!.weightKg).toBeGreaterThan(st.weights.at(-1)!.weightKg);
    // Three check-ins: two reviewed with a reply, the latest waiting; and a question waiting in the thread.
    expect(st.checkins.map((c) => !!c.review)).toEqual([true, true, false]);
    expect(st.checkins.every((c) => c.submission.submittedAtMs! < NOW)).toBe(true);
    expect(st.thread.at(-1)!.from).toBe("client");
    expect(st.thread.filter((m) => m.checkinReplyTo)).toHaveLength(2);
  });

  it("puts Conor on a copy of a 6-week template: finding weights in week 1 (checked), leg press for squats from week 4", () => {
    const { program, sessions } = sampleStory("conor", NOW);
    const { template, copy } = program!;
    expect(template.phases?.find((p) => p.findsWeights)?.weeks).toEqual({ from: 1, to: 1 });
    expect(template.weeks[5]!.type?.kind).toBe("deload");
    expect(copy.sourceProgramId).toBe(template.id);
    expect(copy.handoffs?.[0]?.e1rm?.["Bench Press"]).toBeGreaterThan(80);
    const lower = (w: number) => copy.weeks[w - 1]!.days.find((d) => d.name === "Lower")!.blocks.map((b) => (b as { exerciseName: string }).exerciseName);
    expect(lower(3)).toContain("Squat");
    expect(lower(4)).not.toContain("Squat");
    // Week 1's sets climb, each with how hard it felt.
    const first = sessions.find((s) => s.source?.kind === "program")!;
    const bench = getExercises(first)[0]!;
    expect(bench.sets.map((x) => x.weight)).toEqual([...bench.sets.map((x) => x.weight)].sort((a, b) => a - b));
    expect(bench.sets[0]!.weight).toBeLessThan(bench.sets.at(-1)!.weight);
    expect(bench.sets.every((x) => x.rpe)).toBe(true);
  });

  it("adds a template for Niamh and an archived one to your library", () => {
    const lib = sampleLibrary();
    expect(lib.map((p) => [p.name, p.archived])).toEqual([["Beginner full body", false], ["Summer at home", true]]);
  });

  it("gives Dara a block ending this week, workouts only, a missed check-in and a question; Niamh her own three weeks", () => {
    const dara = sampleStory("dara", NOW);
    expect(dara.sessions.length).toBeGreaterThanOrEqual(5);
    expect(dara.days).toEqual([]);
    expect(dara.weights).toEqual([]);
    expect(dara.checkins).toHaveLength(2); // period 2 missed
    expect(dara.thread.at(-1)!.from).toBe("client");
    const niamh = sampleStory("niamh", NOW);
    expect(niamh.sessions.length).toBeGreaterThanOrEqual(6);
    expect(niamh.sessions.every((s) => !s.source)).toBe(true);
    expect(niamh.days.length).toBeGreaterThan(5);
    expect(niamh.program).toBeNull();
    expect(niamh.thread).toEqual([]);
    expect(sampleHistory("niamh", NOW).sessions.length).toBe(niamh.sessions.length);
  });
});

describe("what a sample client does", () => {
  it("Niamh asks through the coach's first working link, and does nothing else until accepted", () => {
    expect(planSampleActions(state({ key: "niamh", status: "None", activeLinkCodes: ["K7Q2-MX9A"] }), NOW))
      .toEqual([{ kind: "request", code: "K7Q2-MX9A" }]);
    expect(planSampleActions(state({ key: "niamh", status: "None" }), NOW)).toEqual([]);
    // Asked: she waits for the coach, then takes the offer.
    expect(planSampleActions(state({ key: "niamh", status: "Pending" }), NOW)).toEqual([]);
    expect(planSampleActions(state({ key: "niamh", status: "Pending", openOfferId: "o1" }), NOW)).toEqual([{ kind: "take", offerId: "o1" }]);
    expect(planSampleActions(state({ key: "niamh", status: "Pending", activeLinkCodes: ["X"] }), NOW)).toEqual([]);
    // Conor is never the one who asks.
    expect(planSampleActions(state({ key: "conor", status: "None", activeLinkCodes: ["X"] }), NOW)).toEqual([]);
  });

  it("starts a program they're given and logs its first day once", () => {
    const program = programWithOneDay();
    // Started now, the first day is logged a minute later, not the same second (round 28).
    expect(planSampleActions(state({ programs: [program] }), NOW).map((a) => a.kind)).toEqual(["start"]);
    const actions = planSampleActions(state({ programs: [{ ...program, startedAtMs: NOW - FIRST_WORKOUT_AFTER_MS }] }), NOW);
    expect(actions.map((a) => a.kind)).toEqual(["log"]);
    const log = actions[0] as Extract<(typeof actions)[number], { kind: "log" }>;
    expect(log.session.source).toMatchObject({ kind: "program", parentId: program.id, dayId: "day1", coachId: "coach-1" });
    expect(getExercises(log.session)[0].sets.map((s) => [s.reps, s.weight, s.completed])).toEqual([[5, 40, true], [5, 40, true], [5, 40, true]]);

    const started = { ...program, startedAtMs: NOW - 1000 };
    expect(planSampleActions(state({ programs: [started], sessions: [log.session] }), NOW)).toEqual([]);
  });

  it("waits for a program set to start on a later date", () => {
    const later = setProgramStart(programWithOneDay(), { mode: "fixed-date", startDateMs: NOW + 3 * 86_400_000 });
    expect(planSampleActions(state({ programs: [later] }), NOW)).toEqual([]);
  });

  it("fills in a check-in once per period, answering every question it can", () => {
    let schedule = createCheckinSchedule();
    schedule = addQuestion({ ...schedule, anchorMs: NOW - 86_400_000 }, { prompt: "Progress photo", type: "photo" });
    const actions = planSampleActions(state({ schedules: [schedule] }), NOW);
    expect(actions.map((a) => a.kind)).toEqual(["submit"]);
    const sub = (actions[0] as Extract<(typeof actions)[number], { kind: "submit" }>).submission;
    expect(sub.submittedAtMs).toBeTruthy();
    expect(sub.answers).toHaveLength(3); // text, weight, scale; the photo is left blank
    expect(sub.answers.find((a) => a.text)?.text).toBe(sampleSpec("conor")!.checkinNote);

    const period = currentPeriodIndex(schedule, NOW)!;
    const done = answerCheckin(sampleSpec("conor")!, schedule, period);
    expect(planSampleActions(state({ schedules: [schedule], submissions: [done] }), NOW)).toEqual([]);
  });

  it("replies after a few seconds, to what the coach asked, else with the next usual reply", () => {
    const coachMsg = (at: number, body = "Thanks for the update.") => ({ messageId: `c${at}`, body, createdAtMs: at, readAtMs: null, mine: false });
    const mine = (at: number) => ({ messageId: `m${at}`, body: "ok", createdAtMs: at, readAtMs: null, mine: true });
    const conor = sampleSpec("conor")!;
    expect(planSampleActions(state({ thread: [coachMsg(NOW - 1000)] }), NOW)).toEqual([]);
    expect(planSampleActions(state({ thread: [coachMsg(NOW - REPLY_AFTER_MS)] }), NOW)).toEqual([{ kind: "reply", body: conor.replies[0] }]);
    expect(planSampleActions(state({ thread: [coachMsg(NOW - 60_000), mine(NOW - 50_000), coachMsg(NOW - 40_000)] }), NOW))
      .toEqual([{ kind: "reply", body: conor.replies[1] }]);
    // Asked about the knee: he answers that, and doesn't claim a workout he hasn't done (round 28).
    const [knee] = planSampleActions(state({ thread: [coachMsg(NOW - 10_000, "How's the knee on the stairs?")] }), NOW);
    expect(knee).toEqual({ kind: "reply", body: expect.stringContaining("Stairs are fine") });
    expect(planSampleActions(state({ thread: [coachMsg(NOW - 60_000), mine(NOW - 50_000)] }), NOW)).toEqual([]);
  });

  it("files a running week's check-in near its due date, not the moment it opens, and a missed one after a nudge", () => {
    const schedule = { ...createCheckinSchedule(), anchorMs: NOW - 15 * 86_400_000 }; // period 2 due in 6 days
    const prev = answerCheckin(sampleSpec("dara")!, schedule, 0, NOW);
    // Period 1 (due yesterday) missed, period 2 just opened: nothing until the coach writes.
    expect(planSampleActions(state({ key: "dara", schedules: [schedule], submissions: [prev] }), NOW)).toEqual([]);
    const nudge = { messageId: "n", body: "Hey, missed your check-in?", createdAtMs: NOW - 10_000, readAtMs: null, mine: false };
    const acts = planSampleActions(state({ key: "dara", schedules: [schedule], submissions: [prev], thread: [nudge] }), NOW);
    expect(acts.find((a) => a.kind === "submit")).toMatchObject({ submission: { periodIndex: 1 } });
  });
});

describe("sampleAnswers", () => {
  it("answers every question the coach asks", async () => {
    const { sampleAnswers } = await import("./sandbox");
    const a = sampleAnswers([
      { id: "goal", label: "What do you want?", kind: "text", options: null },
      { id: "days", label: "Days", kind: "choice", options: ["2", "3", "4"] },
      { id: "health", label: "Injuries", kind: "text", options: null },
    ]);
    expect(a).toEqual({ goal: expect.stringContaining("pull-up"), days: "3", health: expect.stringContaining("shoulder") });
  });
});
