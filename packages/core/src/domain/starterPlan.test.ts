import { describe, expect, it } from "vitest";
import { CORE_EXERCISES } from "./coreExercises";
import {
  buildStarterPlan, otherPlanKinds, planKindFor, repRangesFor, starterPlanToSplit, starterRepRanges,
  type PlanEquipment, type PlanLength, type DaysPerWeek, type StarterAnswers,
} from "./starterPlan";

const base: StarterAnswers = { goal: "both", experience: "under2", days: 4, equipment: "gym", minutes: 45 };
const names = new Set(CORE_EXERCISES.map((e) => e.name));

describe("the plan onboarding builds", () => {
  it("4 days for 'both' is Upper / Lower on Mon Tue Thu Fri, big lifts 5–8 and the rest 8–12 (canvas O3)", () => {
    const plan = buildStarterPlan(base);
    expect(plan.name).toBe("Upper / Lower");
    expect(plan.days.map((d) => [d.name, d.weekday])).toEqual([["Upper A", 1], ["Lower A", 2], ["Upper B", 4], ["Lower B", 5]]);
    expect(plan.days[0]!.exercises.map((e) => [e.name, e.sets, e.repRange.join("–")])).toEqual([
      ["Bench Press", 3, "5–8"],
      ["Barbell Row", 3, "5–8"],
      ["Incline Dumbbell Press", 3, "8–12"],
      ["Lat Pulldown", 3, "8–12"],
      ["Bicep Curl", 2, "8–12"],
    ]);
    expect(plan.days[0]!.minutes).toBeGreaterThanOrEqual(40);
    expect(plan.days[0]!.minutes).toBeLessThanOrEqual(55);
  });

  it("someone just starting begins barbell lifts with the empty bar, deadlifts aside (decision D3)", () => {
    const plan = buildStarterPlan({ goal: "fit", experience: "new", days: 3, equipment: "gym", minutes: 45 });
    const all = plan.days.flatMap((d) => d.exercises);
    const squat = all.find((e) => e.id === "core_squat");
    expect(squat?.startKg).toBe(20);
    expect(all.find((e) => e.id === "core_deadlift")?.startKg).toBeUndefined();
    expect(starterPlanToSplit(plan).days[0]!.blocks.find((b) => b.type === "strength" && b.exerciseName === "Squat")).toMatchObject({ targets: { weight: 20, emptyBar: true } });
    const under2 = buildStarterPlan({ goal: "fit", experience: "under2", days: 3, equipment: "gym", minutes: 45 });
    expect(under2.days.flatMap((d) => d.exercises).some((e) => e.startKg)).toBe(false);
  });

  it("picks the plan from the days", () => {
    expect([2, 3, 4, 5].map((d) => planKindFor(d as DaysPerWeek))).toEqual(["fullbody2", "fullbody3", "upperlower4", "ulppl5"]);
    expect(buildStarterPlan({ ...base, days: 5 }).days.map((d) => d.weekday)).toEqual([1, 2, 4, 5, 6]);
  });

  it("only ever uses exercises from the library, with their ids, for every equipment and length", () => {
    for (const equipment of ["gym", "home", "dumbbells"] as PlanEquipment[]) {
      for (const minutes of [30, 45, 60] as PlanLength[]) {
        for (const days of [2, 3, 4, 5] as DaysPerWeek[]) {
          const plan = buildStarterPlan({ ...base, equipment, minutes, days });
          for (const day of plan.days) {
            expect(day.exercises.length).toBeGreaterThanOrEqual(4);
            expect(new Set(day.exercises.map((e) => e.name)).size).toBe(day.exercises.length);
            for (const ex of day.exercises) {
              expect(names.has(ex.name), ex.name).toBe(true);
              expect(ex.id).toBeTruthy();
            }
          }
        }
      }
    }
  });

  it("dumbbells only swaps the barbell and machine lifts", () => {
    const plan = buildStarterPlan({ ...base, equipment: "dumbbells" });
    const all = plan.days.flatMap((d) => d.exercises.map((e) => e.name));
    expect(all).toContain("Dumbbell Bench Press");
    expect(all).not.toContain("Bench Press");
    expect(all).not.toContain("Leg Press");
    expect(all).not.toContain("Lat Pulldown");
  });

  it("a shorter workout drops exercises from the end; someone just starting gets at most five", () => {
    expect(buildStarterPlan({ ...base, minutes: 30 }).days[0]!.exercises).toHaveLength(4);
    expect(buildStarterPlan({ ...base, minutes: 60 }).days[0]!.exercises).toHaveLength(6);
    expect(buildStarterPlan({ ...base, minutes: 60, experience: "new" }).days[0]!.exercises).toHaveLength(5);
  });

  it("the goal sets the rep ranges", () => {
    expect(repRangesFor("strength").main).toEqual([3, 6]);
    expect(repRangesFor("muscle").main).toEqual([8, 12]);
    expect(buildStarterPlan({ ...base, goal: "strength" }).days[0]!.exercises[0]!.repRange).toEqual([3, 6]);
  });

  it("other plans come closest in days first", () => {
    expect(otherPlanKinds("upperlower4").map((p) => p.kind)).toEqual(["fullbody3", "ppl3", "ulppl5", "fullbody2"]);
  });

  it("becomes a split on a weekday schedule with sets, and one rep range per exercise", () => {
    const plan = buildStarterPlan(base);
    const split = starterPlanToSplit(plan);
    expect(split.schedule).toBe("weekdays");
    expect(split.days.map((d) => d.weekday)).toEqual([1, 2, 4, 5]);
    expect(split.days[0]!.blocks[0]).toMatchObject({ type: "strength", exerciseName: "Bench Press", targets: { sets: 3 } });
    const ranges = starterRepRanges(plan);
    expect(new Set(ranges.map((r) => r.name)).size).toBe(ranges.length);
    expect(ranges.find((r) => r.name === "Bench Press")?.repRange).toEqual([5, 8]);
  });

  it("powerlifting (F1): squat, bench and deadlift each twice in 3 days, heavy whatever the goal, no curls", () => {
    const plan = buildStarterPlan({ ...base, goal: "muscle", experience: "compete", days: 3 }, "powerlifting");
    expect(plan.name).toBe("Powerlifting");
    expect(plan.days.map((d) => [d.name, d.weekday])).toEqual([["Squat & bench", 1], ["Deadlift & bench", 3], ["Squat & deadlift", 5]]);
    const all = plan.days.flatMap((d) => d.exercises);
    for (const lift of ["Squat", "Bench Press", "Deadlift"]) expect(all.filter((e) => e.name === lift)).toHaveLength(2);
    expect(all.find((e) => e.name === "Squat")!.repRange).toEqual([3, 6]);
    expect(all.find((e) => e.name === "Barbell Row")!.repRange).toEqual([10, 15]);
    expect(all.some((e) => /curl/i.test(e.name))).toBe(false);
    expect(plan.days.every((d) => ["Squat", "Bench Press", "Deadlift"].includes(d.exercises[0]!.name))).toBe(true);
    expect(otherPlanKinds("upperlower4").some((k) => k.kind === "powerlifting")).toBe(false);
  });

  it("puts the plan on the days picked, one plan day per day (F1)", () => {
    const pl = buildStarterPlan({ ...base, experience: "compete", weekdays: [6, 1, 3, 5] }, "powerlifting");
    expect(pl.daysPerWeek).toBe(4);
    expect(pl.days.map((d) => [d.name, d.weekday])).toEqual([["Squat & bench", 1], ["Deadlift & press", 3], ["Bench & squat", 5], ["Deadlift & bench", 6]]);
    const ul = buildStarterPlan({ ...base, weekdays: [1, 3, 5] }, "upperlower4");
    expect(ul.days.map((d) => [d.name, d.weekday])).toEqual([["Upper A", 1], ["Lower A", 3], ["Upper B", 5]]);
    expect(starterPlanToSplit(ul).days.map((d) => d.weekday)).toEqual([1, 3, 5]);
  });
});
