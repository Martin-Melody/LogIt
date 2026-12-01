// J6: a day of food against targets (docs/quality-plan.md). Someone who wants to lose fat sets a goal, logs a
// weight, then a breakfast they create, a quick-add lunch and the same breakfast again as a saved meal for
// dinner. The day's totals must agree with what was logged on every screen that shows them.
//
// Not covered: searching the bundled food database (it's phone-only SQLite; in a browser search falls back to
// the server and Open Food Facts) and barcode scanning. Those need the emulator.
import { test, expect } from "./support/journey";
import { at, closeTour, phoneUnit } from "./support/lifter";

test("J6 a day of food against targets", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount("/foods/search");
  // Food search asks the server and Open Food Facts (blocked by CORS in a browser) even without an account.
  journey.allowFailures("openfoodfacts.org");
  await at(page, "2026-11-29T08:00:00");
  await page.goto("/");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: /^Lose fat/ }));
  await tap(page.getByRole("button", { name: /^Under 2 years/ }));
  await tap(page.getByRole("button", { name: "Start fresh" }));
  await tap(page.getByRole("button", { name: /^3 days/ }));
  await tap(page.getByRole("button", { name: "I'll start later" }));
  await expect(page).toHaveURL(/\/$/);
  await closeTour(journey);

  // Goal: the goal from onboarding is already picked; the targets need sex, age, height and today's weight,
  // all on this one screen (decision 4).
  await tap(page.getByRole("button", { name: "More", exact: true }));
  await tap(page.getByRole("button", { name: "Nutrition", exact: true }));
  await step("nutrition, no goal");
  await tap(page.getByRole("link", { name: /^Set a goal/ }));
  await expect(page.getByRole("button", { name: "Lose fat" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^From your plan: “Lose fat, keep my strength”/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Female", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Male", exact: true })).toHaveAttribute("aria-pressed", "false");
  await step("goal");
  await tap(page.getByRole("button", { name: "Female", exact: true }));
  await tap(page.getByRole("spinbutton", { name: "month," }).or(page.getByRole("spinbutton", { name: "day," })).first());
  // The phone's units: cm and kg, or inches and lb under a US locale (the same person either way).
  const imperial = phoneUnit() === "lb";
  await page.keyboard.type(imperial ? "04151996" : "15041996");
  const height = page.getByRole("textbox", { name: imperial ? "Height (in)" : "Height (cm)" });
  await tap(height);
  await height.fill(imperial ? "65" : "165");
  const bodyweight = page.getByRole("textbox", { name: imperial ? "Weight today (lb)" : "Weight today (kg)" });
  await tap(bodyweight);
  await bodyweight.fill(imperial ? "158.7" : "72");
  await expect(page.getByRole("region", { name: "Your targets" })).toContainText(/1,6\d\d kcal/);
  await step("goal filled in");
  await tap(page.getByRole("button", { name: "Save goal" }));
  // "Calories left …", or "Over by …" past the goal.
  const today = page.getByRole("link", { name: /goal − [\d,]+ eaten/ });
  await expect(today).toContainText(/goal − 0 eaten/);
  // 1,682 from 165 cm and 72 kg; the inch and lb version rounds a kcal or two either way.
  const goal = Number((await today.textContent())!.match(/([\d,]+) goal/)![1]!.replace(",", ""));
  if (imperial) expect(Math.abs(goal - 1682)).toBeLessThanOrEqual(5);
  else expect(goal).toBe(1682);
  const n = (x: number) => x.toLocaleString("en-GB");
  await step("targets");

  // Breakfast: a food of their own, per serving.
  await tap(page.getByRole("link", { name: "Add food to Breakfast" }));
  await tap(page.getByRole("searchbox", { name: "Search foods" }));
  await page.getByRole("searchbox", { name: "Search foods" }).fill("overnight oats");
  await tap(page.getByRole("button", { name: "Create food" }));
  const food = page.getByRole("dialog", { name: "New food" });
  await tap(food.getByRole("radio", { name: "Per serving" }));
  for (const [field, value] of [["1 serving = g", "300"], ["Energy", "400"], ["Fat", "9"], ["Carbohydrate", "50"], ["Protein", "30"]]) {
    await tap(food.getByRole("textbox", { name: field, exact: true }));
    await food.getByRole("textbox", { name: field, exact: true }).fill(value);
  }
  await step("new food");
  await tap(food.getByRole("button", { name: "Save" }));
  await expect(page.getByText(`Calories ${n(goal - 400)} kcal left`)).toBeVisible();
  await step("amount");
  await tap(page.getByRole("button", { name: "Add to Breakfast" }));
  await tap(page.getByRole("banner").getByRole("button", { name: "Close" }));
  await expect(today).toContainText(`${n(goal)} goal − 400 eaten`);

  // ...and kept as a meal for later.
  await tap(page.getByRole("button", { name: "Breakfast options" }));
  await tap(page.getByRole("button", { name: /^Save as a meal/ }));
  await step("save as a meal");
  const save = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Save" }) }).last();
  if (await save.getByRole("textbox").count()) await save.getByRole("textbox").first().fill("Oats");
  await tap(save.getByRole("button", { name: "Save" }));

  // Lunch: quick add.
  await at(page, "2026-11-29T13:00:00");
  await tap(page.getByRole("link", { name: "Add food to Lunch" }));
  await tap(page.getByRole("button", { name: "Quick add" }));
  await step("quick add");
  const quick = page.getByRole("dialog").last();
  for (const [field, value] of [[/calories|kcal|energy/i, "600"], [/protein/i, "45"], [/carb/i, "60"], [/fat/i, "20"]] as const) {
    const box = quick.getByRole("textbox", { name: field }).or(quick.getByRole("spinbutton", { name: field })).first();
    await tap(box);
    await box.fill(value);
  }
  await tap(quick.getByRole("button", { name: /^Add/ }));
  await page.getByRole("banner").getByRole("button", { name: "Close" }).click().catch(() => {});
  await expect(today).toContainText(`${n(goal)} goal − 1,000 eaten`);

  // Dinner: the saved meal.
  await at(page, "2026-11-29T19:00:00");
  await tap(page.getByRole("link", { name: "Add food to Dinner" }));
  await tap(page.getByRole("tab", { name: "Meals" }));
  await step("meals");
  // One tap logs the whole meal.
  await tap(page.getByRole("button", { name: /Oats|overnight oats/ }).first());
  await page.getByRole("banner").getByRole("button", { name: "Close" }).click().catch(() => {});

  // The day: 400 + 600 + 400 kcal, P 30 + 45 + 30, C 50 + 60 + 50, F 9 + 20 + 9.
  await expect(today).toContainText(`${n(goal)} goal − 1,400 eaten`);
  await expect(today).toContainText(/Protein\s*105\/130/);
  await expect(today).toContainText(/Carbs\s*160\/165/);
  await expect(today).toContainText(/Fat\s*38\/56/);
  await expect(page.getByRole("button", { name: /^Breakfast 400 kcal/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Lunch 600 kcal/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Dinner 400 kcal/ })).toBeVisible();
  await step("the day");
});
