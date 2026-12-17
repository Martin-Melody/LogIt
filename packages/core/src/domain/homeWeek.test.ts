// Round 30 call A follow-up (Nina): every part of Home reads one answer to "what's on which date" (homeWeek), so
// the Today card's today / Next / Then can never name another workout or date than the week strip.
import { describe, expect, it } from "vitest";
import { buildStarterPlan, starterPlanToSplit } from "./starterPlan";
import { addDays } from "./dateIso";
import { homeWeek, moveDayInWeek, planSplit, splitTimeline, type HomeWeek } from "./splitSchedule";
import { todayCard } from "./todayCard";
import type { WorkoutSplit } from "./WorkoutSplit";

const starter = (days: 2 | 3 | 4) =>
  ({ ...starterPlanToSplit(buildStarterPlan({ goal: "fit", experience: "new", days, equipment: "gym", minutes: 45 })), createdAtMs: 0 }) as WorkoutSplit;
const mwf = starter(3); // Full Body A / B / C: Mon, Wed, Fri
const [a, b, c] = mwf.days.filter((d) => !d.rest);
const at = (iso: string) => new Date(`${iso}T07:00:00`).getTime();
const did = (iso: string, dayId: string) => ({ startedAtMs: at(iso), source: { dayId } });
type Sessions = ReturnType<typeof did>[];

/** The invariant: the card's today, Next and Then are the strip's, workout for workout and date for date. */
function home(split: WorkoutSplit, sessions: Sessions, todayIso: string, planStartIso?: string): HomeWeek {
  const hw = homeWeek(split, sessions, todayIso, planStartIso);
  const strip = [...hw.week.slots, ...hw.nextWeek.slots]
    .filter((x) => x.dateIso > todayIso && x.dayId && (x.state === "planned" || x.state === "today"))
    .map((x) => `${x.dateIso} ${x.dayId}`);
  expect(hw.upcoming.map((e) => `${e.dateIso} ${e.day!.id}`)).toEqual(strip);
  // "N of M": M is what this week holds now; done never exceeds it.
  expect(hw.of).toBeGreaterThanOrEqual(hw.week.done);
  const card = todayCard(hw.plan, { inProgress: false });
  const todaySlot = hw.week.slots.find((x) => x.dateIso === todayIso)!;
  if (card.kind === "start") {
    expect(todaySlot).toMatchObject({ state: "today", dayId: card.day.id });
    // Never a missed workout offered as today's while the Missed box asks about one.
    expect(todaySlot.movedFromWeekday).toBeUndefined();
  } else if (card.kind === "done" || card.kind === "rest") {
    expect(card.next ? `${card.next.dateIso} ${card.next.day.id}` : undefined).toBe(strip[0]);
    expect(todaySlot.state).toBe(card.kind === "done" ? "done" : "rest");
  }
  // Start, the widgets and the split's page plan the split as it is (planSplit / splitTimeline): they read the same
  // weeks, so Start starts the card's workout (today's, else on a rest or done day the card's Next) and the
  // coming days are the strip's.
  const progress = { last: null, week: { sessions, planStartIso } };
  const p = planSplit(split, progress, todayIso);
  expect(p.laterToday.map((d) => d.id)).toEqual(hw.plan.laterToday.map((d) => d.id));
  expect(p.next && `${p.next.dateIso} ${p.next.days.map((d) => d.id)}`).toBe(hw.plan.next && `${hw.plan.next.dateIso} ${hw.plan.next.days.map((d) => d.id)}`);
  expect(p.startNext?.id).toBe(card.kind === "start" ? card.day.id : card.kind === "done" || card.kind === "rest" ? card.next?.day.id : undefined);
  const timeline = splitTimeline(split, progress, todayIso).filter((e) => e.day && !e.done && e.dateIso > todayIso);
  expect(timeline.map((e) => `${e.dateIso} ${e.day!.id}`)).toEqual(strip.filter((x) => x.slice(0, 10) <= addDays(todayIso, 6)));
  return hw;
}
const rows = (hw: HomeWeek) => hw.upcoming.slice(0, 3).map((e) => `${e.dateIso} ${e.day!.name}`);

describe("Nina: A done Monday, B and C missed, Saturday (Full Body A/B/C Mon/Wed/Fri)", () => {
  const MON = "2026-12-21", SAT = "2026-12-26", NEXT_MON = "2026-12-28";
  const done = [did(MON, a!.id)];

  it("asks about B first; today is a rest day, not C moved onto it; B still opens next week", () => {
    const hw = home(mwf, done, SAT, MON);
    expect(hw.missed.map((m) => [m.dayName, m.movedFromWeekday])).toEqual([["Full Body B", 3], ["Full Body C", 5]]);
    expect([hw.week.done, hw.of]).toEqual([1, 3]);
    expect(todayCard(hw.plan, { inProgress: false }).kind).toBe("rest");
    expect(rows(hw)).toEqual(["2026-12-28 Full Body B", "2026-12-30 Full Body C", "2027-01-01 Full Body A"]);
  });

  it("Skip B: C is asked about next, and nothing else changes", () => {
    const skipB = moveDayInWeek(mwf, b!.id, MON, null);
    const hw = home(skipB, done, SAT, MON);
    expect(hw.missed.map((m) => m.dayName)).toEqual(["Full Body C"]);
    expect(rows(hw)).toEqual(["2026-12-28 Full Body B", "2026-12-30 Full Body C", "2027-01-01 Full Body A"]);
    const skipC = moveDayInWeek(skipB, c!.id, MON, null);
    const after = home(skipC, done, SAT, MON);
    expect(after.missed).toEqual([]);
    expect(rows(after)).toEqual(rows(hw));
  });

  it("moving next week's B to Thursday moves it on the strip and on the card", () => {
    const split = moveDayInWeek(moveDayInWeek(moveDayInWeek(mwf, b!.id, MON, null), c!.id, MON, null), b!.id, NEXT_MON, 4);
    const hw = home(split, done, SAT, MON);
    expect(rows(hw)).toEqual(["2026-12-30 Full Body C", "2026-12-31 Full Body B", "2027-01-01 Full Body A"]);
  });

  it("Do it today: B done, C tomorrow, next week starts with A", () => {
    const hw = home(mwf, [...done, did(SAT, b!.id)], SAT, MON);
    expect(hw.missed).toEqual([]);
    expect(todayCard(hw.plan, { inProgress: false }).kind).toBe("done");
    expect(rows(hw)).toEqual(["2026-12-27 Full Body C", "2026-12-28 Full Body A", "2026-12-30 Full Body B"]);
  });
});

describe("the card and the strip agree", () => {
  const MON = "2026-12-14";

  it("a 2-day split: B missed Thursday is next Monday's", () => {
    const two = starter(2);
    const [x, y] = two.days.filter((d) => !d.rest);
    const hw = home(two, [did(MON, x!.id)], "2026-12-18");
    expect(hw.missed.map((m) => m.dayId)).toEqual([y!.id]);
    expect(rows(hw)).toEqual(["2026-12-21 Full Body B", "2026-12-24 Full Body A"]);
  });

  it("a 4-day split: one missed, today's own workouts keep their days", () => {
    const four = starter(4);
    const [ua] = four.days.filter((d) => !d.rest);
    const hw = home(four, [did(MON, ua!.id)], "2026-12-16");
    expect(hw.missed.map((m) => m.dayName)).toEqual(["Lower A"]);
    expect(rows(hw)).toEqual(["2026-12-17 Upper B", "2026-12-18 Lower B", "2026-12-21 Upper A"]);
  });

  it("a workout done a day early", () => {
    const hw = home(mwf, [did(MON, a!.id), did("2026-12-15", b!.id)], "2026-12-16");
    expect(hw.missed).toEqual([]);
    expect(rows(hw)).toEqual(["2026-12-18 Full Body C", "2026-12-21 Full Body A", "2026-12-23 Full Body B"]);
  });

  it("a day skipped this week opens next week (the order moves on)", () => {
    const hw = home(moveDayInWeek(mwf, c!.id, MON, null), [did(MON, a!.id)], "2026-12-16");
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { id: b!.id } });
    expect(rows(hw)).toEqual(["2026-12-21 Full Body C", "2026-12-23 Full Body A", "2026-12-25 Full Body B"]);
  });

  it("Sunday: an extra A done, next week carries on with B", () => {
    const hw = home(mwf, [did(MON, a!.id), did("2026-12-16", b!.id), did("2026-12-18", c!.id), did("2026-12-20", a!.id)], "2026-12-20");
    expect(rows(hw)).toEqual(["2026-12-21 Full Body B", "2026-12-23 Full Body C", "2026-12-25 Full Body A"]);
  });

  it("a week that ends on A shows next week carrying on before it's over, not only once it is", () => {
    // Last week ended with an extra A on Sunday, so this week is B, C, A.
    const hw = home(mwf, [did("2026-12-13", a!.id), did(MON, b!.id)], "2026-12-16");
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { id: c!.id } });
    expect(rows(hw)).toEqual(["2026-12-18 Full Body A", "2026-12-21 Full Body B", "2026-12-23 Full Body C"]);
  });

  it("A missed Monday, today Tuesday: the card and Start offer Tuesday's own workout, Missed asks about Monday's", () => {
    const four = starter(4);
    const hw = home(four, [], "2026-12-15");
    expect(hw.missed.map((m) => m.dayName)).toEqual(["Upper A"]);
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { name: "Lower A" } });
    expect(planSplit(four, { last: null, week: { sessions: [] } }, "2026-12-15").startNext?.name).toBe("Lower A");
  });

  it("a split set up by hand (days listed out of weekday order, a day on Sunday)", () => {
    const day = (id: string, orderIndex: number, weekday: number) => ({ id, orderIndex, name: id, weekday, blocks: [] });
    const own = { id: "own", name: "PPL", archived: false, createdAtMs: 0, updatedAtMs: 0, schedule: "weekdays",
      days: [day("Push", 0, 1), day("Legs", 1, 0), day("Pull", 2, 3)] } as unknown as WorkoutSplit;
    // Push done Monday, Pull missed Wednesday; Thursday: Missed Pull, today a rest day, Sunday's Legs next.
    const hw = home(own, [did(MON, "Push")], "2026-12-17");
    expect(hw.missed.map((m) => m.dayName)).toEqual(["Pull"]);
    expect(rows(hw)[0]).toBe("2026-12-20 Legs");
    home(own, [did(MON, "Push"), did("2026-12-17", "Pull")], "2026-12-17");
    home(own, [], "2026-12-20");
  });
});

describe("Nora: the week ends with a workout still due, and next week was moved against the plan", () => {
  const MON = "2026-12-21", SAT = "2026-12-26", NEXT_MON = "2026-12-28", TUE = "2026-12-29";
  const did2 = [did(MON, a!.id), did(SAT, b!.id)];
  // Saturday, B done ("Do it today"): C is tomorrow; next week shown as it will be once C is done.
  const moved = moveDayInWeek(mwf, c!.id, NEXT_MON, 2);

  it("Saturday: 2 of 3, C tomorrow; next week A Mon, C moved to Tue, B Wed", () => {
    const hw = home(mwf, did2, SAT, MON);
    expect([hw.week.done, hw.of]).toEqual([2, 3]);
    expect(rows(home(moved, did2, SAT, MON))).toEqual(["2026-12-27 Full Body C", "2026-12-28 Full Body A", "2026-12-29 Full Body C"]);
  });

  it("Sunday not trained: the undone C opens the new week, her move to Tuesday kept on C, and Home says it carried over", () => {
    const hw = home(moved, did2, TUE, MON);
    expect(hw.missed).toEqual([]);
    expect(hw.week.carriedOver.map((x) => x.dayName)).toEqual(["Full Body C"]);
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { id: c!.id } });
    expect(rows(hw)).toEqual(["2026-12-30 Full Body A", "2027-01-01 Full Body B", "2027-01-04 Full Body C"]);
    expect([hw.week.done, hw.of]).toEqual([0, 3]);
  });

  it("without the move: C on Monday, A Wednesday, B Friday", () => {
    const hw = home(mwf, did2, NEXT_MON, MON);
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { id: c!.id } });
    expect(hw.week.carriedOver.map((x) => x.dayName)).toEqual(["Full Body C"]);
    expect(rows(hw)).toEqual(["2026-12-30 Full Body A", "2027-01-01 Full Body B", "2027-01-04 Full Body C"]);
  });

  it("a full week done carries nothing over", () => {
    const hw = home(mwf, [...did2, did("2026-12-27", c!.id)], NEXT_MON, MON);
    expect(hw.week.carriedOver).toEqual([]);
    expect(todayCard(hw.plan, { inProgress: false })).toMatchObject({ kind: "start", day: { id: a!.id } });
  });
});
