// J3: an experienced lifter imports six weeks from Strong and trains their first week in LogIt
// (docs/quality-plan.md; flows F0.3, F1.1). The first weights must come from the import, not from zero.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, kgOnScreen, switchToLb } from "./support/lifter";
import { onboardWithStrongImport } from "./support/onboarding";
import type { Page } from "@playwright/test";

// Twice: a kg lifter's Strong export, and an lb lifter's (the same weeks in lb, 5 lb steps).
for (const unit of ["kg", "lb"] as const) {
const lb = unit === "lb";
const u = lb ? "lbs?" : "kg";
const noKg = async (page: Page) => {
  if (lb) expect.soft(await kgOnScreen(page), `kg on screen at ${new URL(page.url()).pathname}`).toEqual([]);
};
test(lb ? "J3-lb experienced lifter imports Strong in lb and trains a week" : "J3 experienced lifter imports Strong and trains a week", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount();
  await at(page, "2026-11-29T18:00:00");
  // Known: the import's lb doesn't become the lifter's unit (bug hunt 21.48), so they switch in Settings.
  test.fail(lb, "21.48: kg after an lb import");
  await onboardWithStrongImport(journey, unit);

  // Sunday: they start the next day of their split straight away (in lb, after finding the setting).
  if (lb) {
    await tap(page.getByRole("button", { name: "I'll start later" }));
    await closeTour(journey);
    await switchToLb(journey);
    // Sunday isn't a day of their split: they start on Monday.
    await at(page, "2026-11-30T18:00:00");
    await page.goto("/");
    await closeTour(journey);
    await tap(page.getByRole("button", { name: /^Start Push/ }));
    await tap(page.getByRole("button", { name: "Start workout" }));
  } else {
    await tap(page.getByRole("button", { name: "Start Push now" }));
  }
  await expect(page).toHaveURL(/\/session\/current/);
  // Last time in Strong: bench 72.5 × 5 ×3.
  await expect(page.getByRole("button", { name: /^Bench Press — open details/ })).toContainText(new RegExp(`Last time ${lb ? 160 : 72.5} ${u} × 5, 5, 5`));
  await expect(page.getByRole("textbox", { name: `Set 1 weight (${lb ? "lbs" : "kg"})` })).toHaveAttribute("placeholder", lb ? "160" : "72.5");
  await noKg(page);
  await expect(page.getByRole("dialog", { name: "Tick a set when it's done" })).toBeVisible();
  await step("first workout");
  await doWorkout(journey, { effort: "1" });
  await step("first workout done");
  await tap(page.getByRole("button", { name: "Save workout" }));

  // The days came from the history, so it goes straight Home (no "When will you train?").
  await expect(page).toHaveURL(/\/$/);
  await step("home");

  // Wednesday Legs, Friday Pull: Squat and Deadlift carry on from the import.
  for (const [day, name, lift, last] of [
    ["2026-12-02T18:00:00", "Legs", "Squat", lb ? "230 lbs? × 5, 5, 5" : "105 kg × 5, 5, 5"],
    ["2026-12-04T18:00:00", "Pull", "Deadlift", lb ? "275 lbs? × 5" : "125 kg × 5"],
  ] as const) {
    await at(page, day);
    await page.goto("/");
    await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
    await step(`home ${day.slice(0, 10)}`);
    await closeTour(journey);
    await tap(page.getByRole("button", { name: `Start ${name}` }));
    await expect(page.getByRole("heading", { name: "Today's plan" })).toBeVisible();
    await step(`today's plan ${name}`);
    await tap(page.getByRole("button", { name: "Start workout" }));
    await expect(page.getByRole("button", { name: new RegExp(`^${lift} — open details`) })).toContainText(new RegExp(`Last time ${last}`));
    await noKg(page);
    await doWorkout(journey, { effort: "1" });
    await tap(page.getByRole("button", { name: "Save workout" }));
    await page.waitForURL((u) => !u.pathname.startsWith("/session"));
    await step(`after ${name}`);
    await noKg(page);
  }
});
}
