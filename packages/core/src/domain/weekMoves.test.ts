// Round 30 call A: what's today and what's next on a weekday split. A missed day still moves on (decision 1,
// D2), and the lifter can skip or move one day for one week, change days from next week, and see next week.
import { describe, expect, it } from "vitest";
import { buildStarterPlan, starterPlanToSplit } from "./starterPlan";
import { planNextWeek, planWeek } from "./weekPlan";
import { duplicateDay, moveDayInWeek, planSplit, setDayWeekday } from "./splitSchedule";

// Full Body A / B / C on Mon, Wed, Fri. 2026-12-14 is a Monday.
const mwf = { ...starterPlanToSplit(buildStarterPlan({ goal: "fit", experience: "new", days: 3, equipment: "gym", minutes: 45 })), createdAtMs: 0 };
const [a, b, c] = mwf.days.filter((d) => !d.rest);
const MON = "2026-12-14";
const NEXT_MON = "2026-12-21";
const at = (iso: string) => new Date(`${iso}T07:00:00`).getTime();
const did = (iso: string, dayId: string) => ({ startedAtMs: at(iso), source: { dayId } });
const names = (p: ReturnType<typeof planWeek>) => p.slots.map((s) => (s.state === "rest" ? "-" : `${s.dayName}:${s.state}`));

describe("a missed day", () => {
  it("moves to today and says where it was (Day B · was Wed)", () => {
    const p = planWeek(mwf, [did(MON, a!.id)], "2026-12-17");
    expect(names(p)).toEqual(["Full Body A:done", "-", "-", "Full Body B:today", "Full Body C:planned", "-", "-"]);
    expect(p.slots[3]!.movedFromWeekday).toBe(3);
  });

  it("skipped: the week keeps its shape and today is a rest day again", () => {
    const skipped = moveDayInWeek(mwf, b!.id, MON, null);
    const p = planWeek(skipped, [did(MON, a!.id)], "2026-12-17");
    expect(names(p)).toEqual(["Full Body A:done", "-", "-", "-", "Full Body C:planned", "-", "-"]);
    expect(p.skipped).toEqual([{ dayId: b!.id, dayName: "Full Body B", weekday: 3 }]);
    expect(p.planned).toBe(2);
    expect(planSplit(skipped, { last: null }, "2026-12-17").restToday).toBe(true);
  });

  it("a skip is for that week only", () => {
    const skipped = moveDayInWeek(mwf, b!.id, MON, null);
    expect(names(planWeek(skipped, [], NEXT_MON))).toEqual(["Full Body A:today", "-", "Full Body B:planned", "-", "Full Body C:planned", "-", "-"]);
  });
});

describe("moving a day within the week", () => {
  it("puts it on the new weekday that week, and today's card follows", () => {
    const moved = moveDayInWeek(mwf, b!.id, MON, 4);
    expect(names(planWeek(moved, [did(MON, a!.id)], "2026-12-16"))).toEqual(["Full Body A:done", "-", "-", "Full Body B:planned", "Full Body C:planned", "-", "-"]);
    // Without the moved week (a split set up by hand): the calendar with the move.
    expect(planSplit(moved, { last: null }, "2026-12-17").laterToday.map((d) => d.id)).toEqual([b!.id]);
    expect(planSplit(moved, { last: null }, "2026-12-16").restToday).toBe(true);
  });

  it("isn't missed when the day it left goes by", () => {
    const moved = moveDayInWeek(mwf, b!.id, MON, 6);
    const p = planWeek(moved, [did(MON, a!.id), did("2026-12-18", c!.id)], "2026-12-19");
    expect(p.moves).toEqual([]);
    expect(p.slots[5]).toMatchObject({ dayId: b!.id, state: "today" });
  });

  it("an old week's move is let go", () => {
    const later = moveDayInWeek(moveDayInWeek(mwf, b!.id, "2026-11-30", 4), b!.id, MON, null);
    expect(later.days.find((d) => d.id === b!.id)!.weekMoves).toEqual([{ week: MON, to: null }]);
  });

  it("a day listed out of weekday order stays on its own weekday (Monday's workout isn't laid on Saturday)", () => {
    const swapped = { ...mwf, days: mwf.days.map((d) => (d.id === a!.id ? { ...d, weekday: 5 } : d.id === c!.id ? { ...d, weekday: 1 } : d)) };
    expect(names(planWeek(swapped, [], MON))).toEqual(["Full Body C:today", "-", "Full Body B:planned", "-", "Full Body A:planned", "-", "-"]);
  });
});

// Only around the plan's start (decision 1): once it has run a week, weekdays win (Martin, 17 Dec).
describe("a week that carries on (plan made last Sunday and A done then: B Mon, C Wed, A Fri)", () => {
  const START = "2026-12-13";
  const sunday = [did("2026-12-13", a!.id)];
  const shown = (s: typeof mwf, today = MON) => names(planWeek(s, sunday, today, START)).map((n) => n.split(":")[0]!.replace("Full Body ", ""));

  it("carries on", () => expect(shown(mwf)).toEqual(["B", "-", "C", "-", "A", "-", "-"]));

  it("moving a day moves that day, and the others stay where they were shown", () => {
    expect(shown(moveDayInWeek(mwf, b!.id, MON, 2))).toEqual(["-", "B", "C", "-", "A", "-", "-"]);
    expect(shown(moveDayInWeek(mwf, b!.id, MON, 4))).toEqual(["-", "-", "C", "B", "A", "-", "-"]);
  });

  it("skipping a day leaves the others where they were shown", () => {
    const p = planWeek(moveDayInWeek(mwf, b!.id, MON, null), sunday, MON, START);
    expect(names(p).map((n) => n.split(":")[0])).toEqual(["-", "-", "Full Body C", "-", "Full Body A", "-", "-"]);
    // "Put it back" goes back to where it was shown, not its usual Wednesday.
    expect(p.skipped).toEqual([{ dayId: b!.id, dayName: "Full Body B", weekday: 1 }]);
    expect(shown(moveDayInWeek(mwf, b!.id, MON, p.skipped[0]!.weekday))).toEqual(["B", "-", "C", "-", "A", "-", "-"]);
  });

  it("a move onto its usual weekday is a move (B skipped frees nothing; C skipped frees Wednesday for B)", () => {
    const s = moveDayInWeek(moveDayInWeek(mwf, c!.id, MON, null), b!.id, MON, 3);
    expect(shown(s)).toEqual(["-", "-", "B", "-", "A", "-", "-"]);
  });

  it("a weekday changed from next week still keeps this week's shape", () => {
    expect(shown(setDayWeekday(mwf, c!.id, 6, MON))).toEqual(["B", "-", "C", "-", "A", "-", "-"]);
  });
});

describe("a workout a day early (journey J3: Push Mon / Legs Wed / Pull Fri, Push done Sunday 29 Nov)", () => {
  const push = did("2026-11-29", a!.id);

  it("Wednesday is Legs on its own day: nothing was missed", () => {
    const p = planWeek(mwf, [push], "2026-12-02", "2026-11-29");
    expect(p.slots[2]).toMatchObject({ dayId: b!.id, state: "today" });
    expect(p.slots[2]!.movedFromWeekday).toBeUndefined();
    expect(p.moves).toEqual([]);
    // Pull stays on its Friday; Push comes round again after it.
    expect(p.slots[4]).toMatchObject({ dayId: c!.id, state: "planned" });
    expect(p.slots.findIndex((x) => x.dayId === a!.id)).toBe(5);
  });

  it("Friday is Pull, after Legs on Wednesday", () => {
    const p = planWeek(mwf, [push, did("2026-12-02", b!.id)], "2026-12-04", "2026-11-29");
    expect(p.slots[4]).toMatchObject({ dayId: c!.id, state: "today" });
    expect(p.slots[4]!.movedFromWeekday).toBeUndefined();
    expect(p.moves).toEqual([]);
  });

  it("Monday still carries on (Legs, not Push again), and a day really gone by is missed", () => {
    expect(planWeek(mwf, [push], "2026-11-30", "2026-11-29").slots[0]).toMatchObject({ dayId: b!.id, state: "today" });
    // Thursday: Legs's own Wednesday went by without it.
    const p = planWeek(mwf, [push], "2026-12-03", "2026-11-29");
    expect(p.slots[3]).toMatchObject({ dayId: b!.id, state: "today" });
    expect(p.slots[3]!.movedFromWeekday).toBe(3);
  });
});

describe("changing a day's weekday", () => {
  it("from next week: this week stays as it was", () => {
    const changed = setDayWeekday(mwf, c!.id, 6, "2026-12-17");
    expect(changed.days.find((d) => d.id === c!.id)!.weekday).toBe(6);
    expect(names(planWeek(changed, [did(MON, a!.id), did("2026-12-16", b!.id)], "2026-12-17"))[4]).toBe("Full Body C:planned");
    expect(names(planWeek(changed, [], NEXT_MON))[5]).toBe("Full Body C:planned");
  });

  it("a day new to the week, from next week: not asked for this week", () => {
    const noDay = { ...mwf, days: mwf.days.map((d) => (d.id === c!.id ? { ...d, weekday: undefined } : d)) };
    const changed = setDayWeekday(noDay, c!.id, 6, "2026-12-17");
    expect(planWeek(changed, [], "2026-12-17").slots[5]!.state).toBe("rest");
    expect(planWeek(changed, [], NEXT_MON).slots[5]!.dayId).toBe(c!.id);
  });

  it("this week: straight away", () => {
    const changed = setDayWeekday(mwf, c!.id, 6);
    expect(planWeek(changed, [did(MON, a!.id), did("2026-12-16", b!.id)], "2026-12-17").slots[5]!.dayId).toBe(c!.id);
  });
});

describe("next week", () => {
  it("each day on its weekday while this week still has workouts to do; nothing in it is today", () => {
    const p = planNextWeek(mwf, [did(MON, a!.id)], "2026-12-16");
    expect(names(p)).toEqual(["Full Body A:planned", "-", "Full Body B:planned", "-", "Full Body C:planned", "-", "-"]);
  });

  it("an extra workout on Sunday changes nothing: next week is on its weekdays (weekdays win)", () => {
    const p = planNextWeek(mwf, [did(MON, a!.id), did("2026-12-16", b!.id), did("2026-12-18", c!.id), did("2026-12-20", a!.id)], "2026-12-20");
    expect(p.slots[0]!.dayId).toBe(a!.id);
  });

  it("a move next week shows there, and on the card's next date", () => {
    const moved = moveDayInWeek(mwf, a!.id, NEXT_MON, 2);
    const done = [did(MON, a!.id), did("2026-12-16", b!.id), did("2026-12-18", c!.id)];
    expect(names(planNextWeek(moved, done, "2026-12-19"))).toEqual(["-", "Full Body A:planned", "Full Body B:planned", "-", "Full Body C:planned", "-", "-"]);
    expect(planSplit(moved, { last: null, week: { sessions: done } }, "2026-12-19").next?.dateIso).toBe("2026-12-22");
  });
});

describe("duplicating a day (round 30, Rory)", () => {
  it("the copy takes the next free weekday, not the same one", () => {
    const { copy } = duplicateDay(mwf, a!.id);
    expect(copy!.weekday).toBe(2);
  });
});
