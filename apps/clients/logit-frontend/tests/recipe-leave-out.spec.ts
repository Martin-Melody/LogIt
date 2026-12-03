/**
 * Leaving an ingredient out when logging a recipe, and making a copy of a recipe or saved meal
 * (mock-up "Leave an ingredient out", approved 3 Dec). Martin's Overnight Oats: 970 kcal, 606
 * without the 60 g peanut butter.
 */
import { test, expect, type Page } from "@playwright/test";

const ing = (id: string, name: string, grams: number, kcal: number, p: number, c: number, f: number) =>
  ({ id, name, grams, computed: { kcal, proteinG: p, carbsG: c, fatG: f } });
const OATS = {
  id: "rcp_oats", name: "Overnight Oats", servings: 1, createdAtMs: 1, updatedAtMs: 1,
  perServing: { kcal: 970, proteinG: 46.7, carbsG: 95, fatG: 41.2 },
  ingredients: [
    ing("oat", "Progress Oatlets", 80, 297, 8.8, 51.2, 4.6),
    ing("milk", "Milk", 200, 126, 6.8, 9.4, 7),
    ing("skyr", "Skyr nature 0%", 150, 86, 14.3, 5.4, 0.8),
    ing("honey", "Honey", 15, 50, 0, 12.3, 0),
    ing("pb", "Smooth Peanut Butter", 60, 364, 15.6, 9.6, 28.2),
    ing("berry", "Mixed berries", 100, 47, 1.2, 7.1, 0.6),
  ],
};
const MEAL = {
  id: "mtpl_b", name: "Big breakfast", createdAtMs: 1, updatedAtMs: 1,
  items: [
    { name: "Toast", grams: 40, computed: { kcal: 100, proteinG: 4, carbsG: 18, fatG: 1 } },
    { name: "Peanut butter", grams: 20, computed: { kcal: 120, proteinG: 5, carbsG: 2, fatG: 10 } },
  ],
};

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-03T08:30:00"));
  await page.addInitScript(({ oats, meal }) => {
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true }));
    localStorage.setItem("logit:recipes:v1", JSON.stringify({ [oats.id]: oats }));
    localStorage.setItem("logit:mealTemplates:v1", JSON.stringify({ [meal.id]: meal }));
  }, { oats: OATS, meal: MEAL });
}

test("the oats without peanut butter: 606 kcal, said in the diary, and the ticks come back when edited", async ({ page }) => {
  await seed(page);
  await page.goto("/nutrition/log?meal=breakfast&date=2026-12-03");
  await page.getByRole("searchbox").first().fill("Overnight");
  await page.getByRole("button", { name: /Overnight Oats/ }).first().click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("checkbox", { name: "Smooth Peanut Butter" })).toBeChecked();
  await sheet.getByRole("checkbox", { name: "Smooth Peanut Butter" }).click();
  await expect(sheet).toContainText("606");
  await expect(sheet).toContainText("1 left out");
  await page.screenshot({ path: "test-results/leave-out-sheet.png" });
  await sheet.getByRole("button", { name: /^Add/ }).last().click();

  await page.goto("/nutrition?date=2026-12-03");
  await expect(page.getByText(/1 serving.*without Smooth Peanut Butter/)).toBeVisible();
  await expect(page.getByTestId("meal-breakfast")).toContainText("606 kcal");
  await page.getByText("without Smooth Peanut Butter").click();
  await expect(page.getByRole("checkbox", { name: "Smooth Peanut Butter" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Honey" })).toBeChecked();
});

test("a recipe copy opens to rename, and the original stays", async ({ page }) => {
  await seed(page);
  await page.goto("/nutrition/foods/recipe/rcp_oats");
  await page.getByRole("button", { name: "More for this recipe" }).click();
  await page.getByRole("menuitem", { name: "Make a copy" }).click();
  await expect(page.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Overnight Oats (copy)");
  await expect(page).not.toHaveURL(/rcp_oats$/);
  await page.getByRole("textbox", { name: "Recipe name" }).fill("Overnight Oats, no PB");
  await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("logit:recipes:v1")!)).map((r) => (r as { name: string }).name).sort()))
    .toEqual(["Overnight Oats", "Overnight Oats, no PB"]);
});

test("a saved meal copy can lose an item", async ({ page }) => {
  await seed(page);
  await page.goto("/nutrition/foods?tab=meals");
  await page.getByRole("button", { name: /Big breakfast/ }).click();
  await page.getByRole("button", { name: "Make a copy" }).click();
  await page.getByRole("button", { name: "Take Peanut butter out of this meal" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("logit:mealTemplates:v1")!)).map((t) => `${(t as { name: string }).name}:${(t as { items: unknown[] }).items.length}`).sort()))
    .toEqual(["Big breakfast (copy):1", "Big breakfast:2"]);
});
