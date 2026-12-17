// A plan with two workouts on one weekday (Martin's: Push and Mobility on Monday, 17 Dec 2026). The week used to
// hold one workout a day, so seven workouts were spread over seven days and one landed on Sunday.
import { describe, expect, it } from "vitest";
import { homeWeek } from "./splitSchedule";
import { planWeek, slotEntries } from "./weekPlan";
import type { WorkoutSplit } from "./WorkoutSplit";

const day = (id: string, name: string, weekday: number, orderIndex: number) => ({ id, name, weekday, orderIndex, blocks: [] });
const split = {
  id: "s", name: "Martin - PPL", schedule: "weekdays", createdAtMs: 0, updatedAtMs: 0,
  days: [day("push1", "Push", 1, 0), day("mob1", "Mobility", 1, 1), day("back1", "Back & Biceps", 2, 2), day("mob2", "Mobility", 3, 3),
    day("back2", "Back & Biceps", 4, 4), day("push2", "Push", 5, 5), day("mob3", "Mobility", 6, 6)],
} as unknown as WorkoutSplit;
const did = (iso: string, dayId: string, hour = 7) => ({ startedAtMs: new Date(`${iso}T${String(hour).padStart(2, "0")}:00:00`).getTime(), source: { dayId } });
// The week before, all done: this week starts at the top of the plan.
const lastWeek = [did("2026-12-07", "push1"), did("2026-12-07", "mob1", 9), did("2026-12-08", "back1"), did("2026-12-09", "mob2"),
  did("2026-12-10", "back2"), did("2026-12-11", "push2"), did("2026-12-12", "mob3")];
const MON = "2026-12-14";
const ids = (w: ReturnType<typeof planWeek>) => w.slots.map((x) => slotEntries(x).map((e) => `${e.dayId}:${e.state}`).join("+") || "rest");

describe("two workouts on one weekday", () => {
  it("keeps both on Monday and leaves Sunday free", () => {
    const hw = homeWeek(split, lastWeek, MON);
    expect(ids(hw.week)).toEqual(["push1:today+mob1:today", "back1:planned", "mob2:planned", "back2:planned", "push2:planned", "mob3:planned", "rest"]);
    expect(hw.plan.laterToday.map((d) => d.id)).toEqual(["push1", "mob1"]);
    expect(hw.of).toBe(7);
    expect(hw.missed).toEqual([]);
    expect(hw.week.moves).toEqual([]);
    // Next week is the same shape, nothing "moved along".
    expect(ids(hw.nextWeek)).toEqual(["push1:planned+mob1:planned", "back1:planned", "mob2:planned", "back2:planned", "push2:planned", "mob3:planned", "rest"]);
    expect(hw.nextWeek.slots.some((x) => slotEntries(x).some((e) => e.movedFromWeekday !== undefined))).toBe(false);
  });

  it("one done: the other is still today's, and the count is workouts, not days", () => {
    const hw = homeWeek(split, [...lastWeek, did(MON, "push1")], MON);
    expect(ids(hw.week)[0]).toBe("mob1:today+push1:done");
    expect(hw.plan.doneToday.map((d) => d.id)).toEqual(["push1"]);
    expect(hw.plan.laterToday.map((d) => d.id)).toEqual(["mob1"]);
    expect(hw.week.done).toBe(1);
    expect(hw.of).toBe(7);
    expect(ids(hw.week)[1]).toBe("back1:planned");
  });

  it("both done: Monday is done twice over and Tuesday is untouched", () => {
    const hw = homeWeek(split, [...lastWeek, did(MON, "push1"), did(MON, "mob1", 9)], MON);
    expect(ids(hw.week).slice(0, 2)).toEqual(["push1:done+mob1:done", "back1:planned"]);
    expect(hw.week.done).toBe(2);
    expect(hw.of).toBe(7);
    expect(hw.plan.next?.days.map((d) => d.id)).toEqual(["back1"]);
  });

  it("the whole week done is 7 of 7", () => {
    const week = lastWeek.map((s) => ({ ...s, startedAtMs: s.startedAtMs + 7 * 86_400_000 }));
    const hw = homeWeek(split, [...lastWeek, ...week], "2026-12-19");
    expect(hw.week.done).toBe(7);
    expect(hw.of).toBe(7);
  });

  it("only one of Monday's two done by Tuesday: the other is asked about, and Tuesday keeps its own", () => {
    const hw = homeWeek(split, [...lastWeek, did(MON, "push1")], "2026-12-15");
    expect(hw.missed.map((m) => m.dayId)).toEqual(["mob1"]);
    expect(hw.plan.laterToday.map((d) => d.id)).toEqual(["back1"]);
  });
});

// Martin's real weeks: last Saturday's Mobility not done, Monday's second workout (added since) not done.
describe("a missed workout doesn't shift the plan's weekdays", () => {
  const real = [did("2026-12-07", "push1"), did("2026-12-08", "back1"), did("2026-12-09", "mob2"), did("2026-12-10", "back2"), did("2026-12-11", "push2"),
    did("2026-12-14", "push1"), did("2026-12-15", "back1"), did("2026-12-16", "mob2"), did("2026-12-17", "back2")];

  it("Thursday done: Friday is Push, Saturday Mobility, Sunday rest, and Monday's Mobility is asked about", () => {
    const hw = homeWeek(split, real, "2026-12-17");
    expect(ids(hw.week)).toEqual(["push1:done", "back1:done", "mob2:done", "back2:done", "push2:planned", "mob3:planned", "rest"]);
    expect(hw.missed.map((m) => m.dayId)).toEqual(["mob1"]);
    expect(hw.week.leftOver).toEqual([]);
    expect(hw.of).toBe(7);
    expect(ids(hw.nextWeek)).toEqual(["push1:planned+mob1:planned", "back1:planned", "mob2:planned", "back2:planned", "push2:planned", "mob3:planned", "rest"]);
  });

  it("Friday, Monday's Mobility done as an extra: Push is still Friday's, Saturday and Sunday unchanged", () => {
    const hw = homeWeek(split, [...real, did("2026-12-18", "mob1")], "2026-12-18");
    expect(hw.missed).toEqual([]);
    expect(hw.plan.laterToday.map((d) => d.id)).toEqual(["push2"]);
    expect(ids(hw.week).slice(4)).toEqual(["push2:today+mob1:done", "mob3:planned", "rest"]);
  });

  it("last Saturday missed, new week: Monday is Monday's workouts", () => {
    const hw = homeWeek(split, real.slice(0, 5), "2026-12-14");
    expect(ids(hw.week)[0]).toBe("push1:today+mob1:today");
    expect(ids(hw.week)[5]).toBe("mob3:planned");
  });
});
