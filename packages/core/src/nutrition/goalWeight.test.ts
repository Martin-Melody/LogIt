import { describe, expect, it } from "vitest";
import { goalWeightByIso, withGoalWeight } from "./goalWeight";
import { defaultNutritionGoal } from "../domain/nutrition";

const today = "2026-12-01";

describe("withGoalWeight (round 30, call D)", () => {
  it("sets a goal weight with no nutrition goal yet, leaving sex, birth date and height unasked", () => {
    const g = withGoalWeight(null, 85, { currentKg: 88.4, todayIso: today });
    expect(g).toMatchObject({ targetWeightKg: 85, goalType: "lose", targetRateKgPerWeek: 0.5 });
    expect(g.birthDateIso).toBeUndefined();
    expect(g.sexUnset).toBe(true);
    expect(g.heightCm).toBeUndefined();
  });

  it("works out the pace from a date, within safe limits", () => {
    // 3.4 kg over 12 weeks: about 0.28 a week.
    expect(withGoalWeight(null, 85, { currentKg: 88.4, byIso: "2027-02-23", todayIso: today }).targetRateKgPerWeek).toBe(0.28);
    expect(withGoalWeight(null, 70, { currentKg: 88.4, byIso: "2026-12-15", todayIso: today }).targetRateKgPerWeek).toBe(1);
    expect(withGoalWeight(null, 95, { currentKg: 88.4, byIso: "2026-12-15", todayIso: today })).toMatchObject({ goalType: "gain", targetRateKgPerWeek: 0.5 });
  });

  it("keeps the pace already set for that direction, and the rest of the goal", () => {
    const own = { ...defaultNutritionGoal(), goalType: "lose" as const, targetRateKgPerWeek: 0.3, heightCm: 180, birthDateIso: "1990-01-01" };
    expect(withGoalWeight(own, 80, { currentKg: 88, todayIso: today })).toMatchObject({ targetRateKgPerWeek: 0.3, heightCm: 180, birthDateIso: "1990-01-01" });
  });

  it("is maintain at the goal, and clears", () => {
    expect(withGoalWeight(null, 88.3, { currentKg: 88.4, todayIso: today })).toMatchObject({ goalType: "maintain", targetRateKgPerWeek: 0 });
    expect(withGoalWeight({ ...defaultNutritionGoal(), targetWeightKg: 85 }, null, { currentKg: 88, todayIso: today }).targetWeightKg).toBeUndefined();
  });
});

describe("goalWeightByIso", () => {
  it("is the date the person gave, and nothing when they left it blank (round 30, Tom)", () => {
    const withDate = withGoalWeight(null, 85, { currentKg: 88.4, byIso: "2027-02-23", todayIso: today });
    expect(goalWeightByIso(withDate)).toBe("2027-02-23");
    const blank = withGoalWeight(null, 90, { currentKg: 95, todayIso: today });
    expect(blank.targetRateKgPerWeek).toBe(0.5);
    expect(goalWeightByIso(blank)).toBeNull();
    expect(goalWeightByIso(withGoalWeight(withDate, 85, { currentKg: 88.4, todayIso: today }))).toBeNull();
  });
});
