import { describe, expect, it } from "vitest";
import {
  canLeaveOut, copyMealTemplate, copyRecipe, createMealTemplate, createRecipe, leftOutLabel, loggedItemFromFood, loggedItemFromRecent,
  recentFoodsFromDays, recipeAsFood, recipeWithout, recomputeRecipe, type DiaryDay, type Recipe,
} from "./nutrition";

// Martin's Overnight Oats on the lab (3 Dec): one serving, 970 kcal; 606 without the 60 g peanut butter.
function oats(extra: Partial<Recipe> = {}): Recipe {
  const r = createRecipe("Overnight Oats", 1);
  r.ingredients = [
    { id: "oat", name: "Progress Oatlets", grams: 80, computed: { kcal: 297, proteinG: 8.8, carbsG: 51.2, fatG: 4.6 } },
    { id: "milk", name: "Milk", grams: 200, computed: { kcal: 126, proteinG: 6.8, carbsG: 9.4, fatG: 7 } },
    { id: "skyr", name: "Skyr nature 0%", grams: 150, computed: { kcal: 86, proteinG: 14.3, carbsG: 5.4, fatG: 0.8 } },
    { id: "honey", name: "Honey", grams: 15, computed: { kcal: 50, proteinG: 0, carbsG: 12.3, fatG: 0 } },
    { id: "pb", name: "Smooth Peanut Butter", grams: 60, computed: { kcal: 364, proteinG: 15.6, carbsG: 9.6, fatG: 28.2 } },
    { id: "berry", name: "Mixed berries", grams: 100, computed: { kcal: 47, proteinG: 1.2, carbsG: 7.1, fatG: 0.6 } },
  ];
  return recomputeRecipe({ ...r, ...extra });
}

describe("leaving an ingredient out", () => {
  it("takes its share off a serving: the oats without peanut butter are 606 kcal", () => {
    const food = recipeAsFood(recipeWithout(oats(), ["pb"]));
    const item = loggedItemFromFood(food, "breakfast", 100, "1 serving");
    expect(item.computed).toEqual({ kcal: 606, proteinG: 31.1, carbsG: 85.4, fatG: 13 });
    expect(recipeAsFood(oats()).per100g.kcal).toBe(970);
  });

  it("a weighed serving gets lighter by what's left out", () => {
    const r = recipeWithout(oats({ cookedWeightG: 605 }), ["pb"]);
    expect(r.cookedWeightG).toBe(545);
  });

  it("only for recipes in servings with more than one ingredient", () => {
    expect(canLeaveOut(oats())).toBe(true);
    expect(canLeaveOut(oats({ portionMode: "weight", cookedWeightG: 605 }))).toBe(false);
    expect(canLeaveOut({ ...oats(), ingredients: oats().ingredients.slice(0, 1) })).toBe(false);
  });

  it("says what was left out", () => {
    expect(leftOutLabel([{ id: "pb", name: "Smooth Peanut Butter" }])).toBe("without Smooth Peanut Butter");
    expect(leftOutLabel([{ id: "a", name: "Honey" }, { id: "b", name: "Milk" }, { id: "c", name: "Skyr" }])).toBe("without Honey, Milk and Skyr");
    expect(leftOutLabel(undefined)).toBe("");
  });

  it("the oats with and without peanut butter are separate recents, and re-log as they were", () => {
    const r = oats();
    const whole = { id: "1", ...loggedItemFromFood(recipeAsFood(r), "breakfast", 100, "1 serving") };
    const without = { id: "2", ...loggedItemFromFood(recipeAsFood(recipeWithout(r, ["pb"])), "breakfast", 100, "1 serving"), leftOut: [{ id: "pb", name: "Smooth Peanut Butter" }] };
    const day = { dateIso: "2026-12-03", items: [whole, without] } as unknown as DiaryDay;
    const recents = recentFoodsFromDays([day]);
    expect(recents).toHaveLength(2);
    const again = loggedItemFromRecent(recents.find((x) => x.leftOut)!, "breakfast");
    expect(again).toMatchObject({ computed: { kcal: 606 }, leftOut: [{ id: "pb" }] });
  });
});

describe("making a copy", () => {
  it("a recipe copy has its own id and name, the same ingredients, no pot cooked", () => {
    const r = oats({ cookedOn: "2026-12-01" });
    const c = copyRecipe(r);
    expect(c.id).not.toBe(r.id);
    expect(c.name).toBe("Overnight Oats (copy)");
    expect(c.ingredients.map((i) => i.name)).toEqual(r.ingredients.map((i) => i.name));
    expect(c.cookedOn).toBeUndefined();
    expect(c.perServing.kcal).toBe(970);
  });

  it("a saved meal copy too", () => {
    const t = createMealTemplate("Breakfast", [{ name: "Toast", grams: 40, computed: { kcal: 100, proteinG: 4, carbsG: 18, fatG: 1 } }]);
    const c = copyMealTemplate(t);
    expect(c.id).not.toBe(t.id);
    expect(c.name).toBe("Breakfast (copy)");
    expect(c.items).toEqual(t.items);
  });
});
