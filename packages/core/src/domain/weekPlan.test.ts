import { describe, expect, it } from "vitest";
import { buildStarterPlan, starterPlanToSplit } from "./starterPlan";
import { planWeek, weekChipLabel, weekPlanLine } from "./weekPlan";
import { dayOfWeek } from "./dateIso";

// Upper / Lower on Mon, Tue, Thu, Fri (canvas O8). 2026-11-16 is a Monday.
const split = { ...starterPlanToSplit(buildStarterPlan({ goal: "both", experience: "under2", days: 4, equipment: "gym", minutes: 45 })), createdAtMs: 0 };
const [upA, loA, upB, loB] = split.days;
const at = (iso: string, hour = 7) => new Date(`${iso}T${String(hour).padStart(2, "0")}:00:00`).getTime();
const did = (iso: string, dayId?: string) => ({ startedAtMs: at(iso), source: dayId ? { dayId } : null });
const names = (p: ReturnType<typeof planWeek>) => p.slots.map((s) => (s.state === "rest" ? "-" : `${s.dayName ?? "?"}:${s.state}`));

describe("this week of a weekday plan", () => {
  it("on plan: done, today and the rest where they belong", () => {
    expect(dayOfWeek("2026-11-17")).toBe(2);
    const p = planWeek(split, [did("2026-11-16", upA!.id)], "2026-11-17");
    expect(names(p)).toEqual(["Upper A:done", "Lower A:today", "-", "Upper B:planned", "Lower B:planned", "-", "-"]);
    expect(p).toMatchObject({ done: 1, planned: 4, remaining: 3, daysLeft: 6, moves: [], leftOver: [] });
    expect(weekPlanLine(p, 2)).toBe("Three to go, six days left.");
  });

  it("a missed day moves the rest forward in order (Lower A is today instead)", () => {
    const p = planWeek(split, [did("2026-11-16", upA!.id)], "2026-11-18");
    expect(names(p)).toEqual(["Upper A:done", "-", "Lower A:today", "Upper B:planned", "Lower B:planned", "-", "-"]);
    expect(p.slots[2]!.movedFromWeekday).toBe(2);
    expect(p.moves).toEqual([{ dayId: loA!.id, dayName: "Lower A", fromWeekday: 2, toWeekday: 3 }]);
    expect(weekPlanLine(p, 3)).toBe("Tuesday's workout moved to today. Three to go, five days left.");
    // After "Make it 3 this week": two more for this week's three.
    expect(weekPlanLine(p, 3, 3)).toBe("Tuesday's workout moved to today. Two to go, five days left.");
  });

  it("two missed days push the last workouts into the weekend, and what can't fit is said kindly", () => {
    const p = planWeek(split, [did("2026-11-16", upA!.id)], "2026-11-19");
    expect(names(p)).toEqual(["Upper A:done", "-", "-", "Lower A:today", "Upper B:planned", "Lower B:planned", "-"]);
    const late = planWeek(split, [], "2026-11-21");
    expect(late.leftOver.map((d) => d.dayName)).toEqual(["Upper B", "Lower B"]);
    expect(weekPlanLine(late, 6)).toContain("Upper B and Lower B won't fit this week.");
  });

  it("training on a rest day counts and today's slot moves on", () => {
    const p = planWeek(split, [did("2026-11-16", upA!.id), did("2026-11-18", loA!.id)], "2026-11-18");
    expect(names(p)).toEqual(["Upper A:done", "-", "Lower A:done", "Upper B:planned", "Lower B:planned", "-", "-"]);
    expect(p.done).toBe(2);
    void upB; void loB;
  });

  it("a plan started mid-week: today, then its own days, in order, without calling anything moved", () => {
    // Mon/Tue/Thu/Fri joined on Wednesday: today, Thursday and Friday; Lower B isn't asked for (no Saturday).
    const p = planWeek(split, [], "2026-11-18", "2026-11-18");
    expect(names(p)).toEqual(["-", "-", "Upper A:today", "Lower A:planned", "Upper B:planned", "-", "-"]);
    expect(p.moves).toEqual([]);
    expect(weekPlanLine(p, 3)).toBe("Three to go, five days left.");
  });

  it("Mon/Wed/Fri joined on Wednesday, Full Body A done: B is Friday, not tomorrow (round 27, J1 and J4)", () => {
    const mwf = { ...starterPlanToSplit(buildStarterPlan({ goal: "fit", experience: "new", days: 3, equipment: "gym", minutes: 45 })), createdAtMs: 0 };
    const [a, b] = mwf.days.filter((d) => !d.rest);
    const p = planWeek(mwf, [did("2026-11-18", a!.id)], "2026-11-18", "2026-11-18");
    expect(p.slots.map((x) => x.state)).toEqual(["rest", "rest", "done", "rest", "planned", "rest", "rest"]);
    expect(p.slots[4]!.dayId).toBe(b!.id);
    expect(p.onSchedule).toBe(2);
    expect(weekPlanLine(p, 3)).toBe("One to go, five days left.");
  });

  it("a Thursday start on Mon/Wed/Fri asks for what fits its days, and never names a day before it (round 10)", () => {
    const mwf = { ...starterPlanToSplit(buildStarterPlan({ goal: "fit", experience: "new", days: 3, equipment: "gym", minutes: 45 })), createdAtMs: 0 };
    expect(mwf.days.filter((d) => !d.rest).map((d) => d.weekday)).toEqual([1, 3, 5]);
    const [a, b] = mwf.days.filter((d) => !d.rest);
    // Full Body A done on the day they joined: Friday is left on their days, not Thu + Fri + Sat.
    const thu = planWeek(mwf, [did("2026-11-26", a!.id)], "2026-11-26", "2026-11-26");
    expect(thu.onSchedule).toBe(2);
    expect(thu.slots.map((x) => x.state)).toEqual(["rest", "rest", "rest", "done", "planned", "rest", "rest"]);
    // Friday skipped: on Saturday B is today, not "moved", and nothing is pushed onto Sunday.
    const sat = planWeek(mwf, [did("2026-11-26", a!.id)], "2026-11-28", "2026-11-26");
    expect(sat.slots[5]).toMatchObject({ dayId: b!.id, state: "today" });
    expect(sat.slots[5]!.movedFromWeekday).toBeUndefined();
    expect(weekPlanLine(sat, 6)).toBe("One to go, two days left.");
  });

  it("on a device without the saved start, the split's own date stands in (made Saturday, nothing moved)", () => {
    const madeSat = { ...split, createdAtMs: at("2026-11-21", 19) };
    const p = planWeek(madeSat, [], "2026-11-21");
    expect(p.moves).toEqual([]);
    expect(weekPlanLine(p, 6)).not.toContain("moved");
  });

  it("a plan made on Sunday doesn't call its weekday workouts left over (bug hunt 12.3)", () => {
    const mwf = { ...starterPlanToSplit(buildStarterPlan({ goal: "fit", experience: "new", days: 3, equipment: "gym", minutes: 45 })), createdAtMs: at("2026-11-22", 10) };
    const p = planWeek(mwf, [], "2026-11-22");
    expect(p.leftOver).toEqual([]);
    expect(p.remaining).toBe(1);
    expect(weekPlanLine(p, 0)).toBe("One to go, today left.");
  });

  it("last week's workouts don't count", () => {
    expect(planWeek(split, [did("2026-11-13", upA!.id)], "2026-11-16").done).toBe(0);
  });

  it("a workout before the week counts: the week carries on after it, on the plan's weekdays (decision 1)", () => {
    // Upper A on Sunday 15th: Monday is Lower A, not Upper A again; Upper A comes round last.
    const p = planWeek(split, [did("2026-11-15", upA!.id)], "2026-11-16");
    expect(names(p)).toEqual(["Lower A:today", "Upper B:planned", "-", "Lower B:planned", "Upper A:planned", "-", "-"]);
    expect(p.done).toBe(0);
    expect(p.moves).toEqual([]);
  });

  it("a week opens with the workout after the last one done (the order moves on; round 30 replaced O8's clean start)", () => {
    const p = planWeek(split, [did("2026-11-14", loA!.id)], "2026-11-16");
    expect(names(p)[0]).toBe("Upper B:today");
  });

  it("all done", () => {
    const all = [did("2026-11-16", upA!.id), did("2026-11-17", loA!.id), did("2026-11-19", upB!.id), did("2026-11-20", loB!.id)];
    const p = planWeek(split, all, "2026-11-20");
    expect(p.remaining).toBe(0);
    expect(weekPlanLine(p, 5)).toBe("All done this week.");
  });
});

describe("Today's plan follows the moved week (canvas O8)", () => {
  it("a missed Tuesday is asked about on Wednesday (Home's Missed box), not put on Wednesday's card", async () => {
    // Round 30 call A: Start offers what Home's card does (the next workout on a rest day); "Do it today" starts Lower A.
    const { planSplit, splitTimeline } = await import("./splitSchedule");
    const progress = { last: null, week: { sessions: [did("2026-11-16", upA!.id)] } };
    expect(planSplit(split, progress, "2026-11-18").startNext?.name).toBe("Upper B");
    const timeline = splitTimeline(split, progress, "2026-11-18");
    expect(timeline.slice(0, 4).map((e) => [e.dateIso, e.day?.name ?? "rest"])).toEqual([
      ["2026-11-18", "rest"], ["2026-11-19", "Upper B"], ["2026-11-20", "Lower B"], ["2026-11-21", "rest"],
    ]);
    // Next week is back on the plan's own days.
    expect(timeline.at(-1)).toMatchObject({ dateIso: "2026-11-24" });
    expect(timeline.at(-1)!.day?.name).toBe("Lower A");
  });

  it("a workout on Sunday before the plan's first week: tomorrow is the day after it, not it again (decision 1)", async () => {
    const { planSplit } = await import("./splitSchedule");
    const progress = { last: null, week: { sessions: [did("2026-11-15", upA!.id)] } };
    const plan = planSplit(split, progress, "2026-11-15");
    expect(plan.next).toMatchObject({ dateIso: "2026-11-16" });
    expect(plan.next!.days[0]!.name).toBe("Lower A");
  });

  it("a workout done today counts as done even when it wasn't started from the plan screen", async () => {
    const { planSplit, splitTimeline } = await import("./splitSchedule");
    const progress = { last: null, week: { sessions: [did("2026-11-17", upA!.id)] } };
    const plan = planSplit(split, progress, "2026-11-17");
    expect(plan.doneToday.map((d) => d.name)).toEqual(["Upper A"]);
    expect(plan.laterToday).toEqual([]);
    expect(plan.startNext?.name).toBe("Lower A");
    expect(splitTimeline(split, progress, "2026-11-17")[0]).toMatchObject({ done: true });
  });

  it("without the week, each workout stays on its weekday (splits people set up themselves)", async () => {
    const { planSplit } = await import("./splitSchedule");
    expect(planSplit(split, { last: null }, "2026-11-18").startNext?.name).toBe("Upper B");
  });
});

describe("week strip chips (bug hunt 8.3)", () => {
  it("drops the words every day shares: Full Body A / B / C are A, B, C", () => {
    const week = ["Full Body A", "Full Body B", "Full Body C"];
    expect(week.map((n) => weekChipLabel(n, week))).toEqual(["A", "B", "C"]);
  });
  it("keeps what tells days apart when they differ", () => {
    const week = ["Upper A", "Lower A", "Upper B"];
    expect(week.map((n) => weekChipLabel(n, week))).toEqual(["Up A", "Lo A", "Up B"]);
    expect(weekChipLabel("Push", ["Push", "Pull"])).toBe("Push");
  });
});
