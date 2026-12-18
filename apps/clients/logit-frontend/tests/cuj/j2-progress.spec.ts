// J2: progress you can trust (docs/quality-plan.md; flows F2.1, F2.3). Six weeks from Strong with known
// numbers, then a workout with a record and a short set. Every screen that shows a lift's best, estimate or
// record must agree with the sets and with each other, a record shows once on the right set, and a short set
// re-plans the rest until the lifter keeps the plan.
//
// Bench in the file: 60 kg × 5 ×3 on 19 Oct, +2.5 kg a week, 72.5 × 5 ×3 on 23 Nov. Estimates are Epley
// (weight × (1 + reps / 30)) shown to the app's 0.25 kg: 72.5 × 5 → 84.58 → "84.5 kg"; 75 × 5 → "87.5 kg".
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, throughPlan } from "./support/lifter";
import { onboardWithStrongImport } from "./support/onboarding";
import type { Page } from "@playwright/test";

async function openBench(page: Page, tap: (l: ReturnType<Page["locator"]>) => Promise<void>) {
  await tap(page.getByRole("button", { name: "More", exact: true }));
  await tap(page.getByRole("button", { name: "Progress", exact: true }));
  await tap(page.getByRole("tab", { name: "Exercises" }));
  await tap(page.getByRole("button", { name: /^Bench Press / }));
  await tap(page.getByRole("link", { name: "View details" }));
  await expect(page.getByRole("heading", { name: "Bench Press", level: 1 })).toBeVisible();
}

test("J2 progress you can trust", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount();
  await at(page, "2026-11-29T18:00:00");
  await onboardWithStrongImport(journey);
  await tap(page.getByRole("button", { name: "I'll start later" }));
  await expect(page).toHaveURL(/\/$/);
  await closeTour(journey);

  // Before training in LogIt: the imported numbers, the same on every line of the page.
  await openBench(page, tap);
  await expect(page.getByText("Best set")).toBeVisible();
  const facts = page.locator("dl");
  await expect(facts).toContainText("72.5 kg × 5");
  await expect(facts).toContainText("about 85 kg for one rep");
  await expect(facts).toContainText("6 workouts");
  await expect(page.getByText(/Heaviest 72\.5 kg/)).toBeVisible();
  await expect(page.getByRole("region", { name: "History" }).getByRole("link")).toHaveCount(6);
  await step("bench before");

  // Monday: Push. Bench set 1 is a record (75 × 5); set 2 is two reps short at the planned weight, so set 3 is
  // made lighter; the lifter keeps the plan instead. How hard it was is only asked after the last set (decision 7).
  const ask = page.getByTestId("effort-prompt");
  await at(page, "2026-11-30T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: "Start Push" }));
  // Today's plan, then the workout; its tour opens a moment after.
  await throughPlan(journey);
  await expect(page).toHaveURL(/\/session\/current/);
  await closeTour(journey, 3000);

  const weight = (n: number) => page.getByRole("textbox", { name: `Set ${n} weight (kg)` });
  const reps = (n: number) => page.getByRole("spinbutton", { name: `Set ${n} reps` });
  await tap(weight(1));
  await weight(1).fill("75");
  await reps(1).fill("5");
  await tap(page.getByRole("button", { name: "Mark complete" }).first());
  await tap(reps(2));
  await reps(2).fill("3");
  await tap(page.getByRole("button", { name: "Mark complete" }).first());
  await expect(ask).toHaveCount(0);
  await expect(page.getByText("Set 2 was 2 reps short, so set 3 is lighter.")).toBeVisible();
  await expect(weight(3)).toHaveAttribute("placeholder", "67.5");
  await step("short set re-planned");
  await tap(page.getByRole("button", { name: "Keep the plan" }));
  await expect(weight(3)).toHaveAttribute("placeholder", "72.5");
  await expect(page.getByText("so set 3 is lighter")).toHaveCount(0);
  await step("plan kept");

  await doWorkout(journey, { effort: "1" });
  // The record shows once, on the set that made it.
  await expect(page.getByText("Bench Press Weight PR")).toHaveCount(1);
  // The same estimate the exercise page shows (it counts the rep left in the tank), not this set's alone.
  await expect(page.getByText("5 reps @ 75 kg · strength estimate about 90 kg")).toBeVisible();
  await step("finish with a record");
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // After: the record everywhere, and the short set doesn't drag the estimate down.
  await closeTour(journey);
  await openBench(page, tap);
  await expect(facts).toContainText("75 kg × 5");
  // 75 × 5 with one left in the tank: the estimate the next plan uses.
  await expect(facts).toContainText("about 90 kg for one rep");
  await expect(facts).toContainText("7 workouts");
  await expect(page.getByText(/Heaviest 75 kg/)).toBeVisible();
  await expect(page.getByRole("region", { name: "History" }).getByRole("link")).toHaveCount(7);
  await step("bench after");
});
