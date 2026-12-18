// J4: an experienced lifter who types their best lifts instead of importing (docs/quality-plan.md; flows
// F0.2, F1.1). In lb, so the journeys cover both units: every weight planned must be one an lb bar or rack can
// make, and nothing the lifter sees may say kg.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, kgOnScreen, throughPlan } from "./support/lifter";

test("J4 experienced lifter types best lifts, in lb", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount();
  await at(page, "2026-11-29T18:00:00");
  await page.goto("/");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: /^Get stronger/ }));
  await tap(page.getByRole("button", { name: /^2\+ years/ }));
  await tap(page.getByRole("button", { name: /^Just enter my best lifts/ }));
  await tap(page.getByRole("group", { name: "Units" }).getByRole("button", { name: "lb" }));
  for (const [lift, lb, reps] of [
    ["Squat", "275", "5"],
    ["Bench Press", "205", "5"],
    ["Deadlift", "335", "3"],
    ["Overhead Press", "135", "5"],
  ]) {
    await tap(page.getByRole("textbox", { name: `${lift} weight, lb` }));
    await page.getByRole("textbox", { name: `${lift} weight, lb` }).fill(lb);
    await page.getByRole("textbox", { name: `${lift} reps` }).fill(reps);
  }
  await step("best lifts");
  await tap(page.getByRole("button", { name: "Continue" }));
  await tap(page.getByRole("button", { name: /^4 days/ }));
  await expect(page.getByRole("heading", { name: "Stronger in 4 days a week" })).toBeVisible();
  // The plan says it starts from what was typed (21.24), in lb as typed.
  await expect(page.getByText("starts lighter than your 205 lb × 5")).toBeVisible();
  await step("plan");
  await tap(page.getByRole("button", { name: "Continue" }));
  await expect(page.getByRole("heading", { name: "Train in blocks?" })).toBeVisible();
  await step("train in blocks");
  await tap(page.getByRole("button", { name: "Skip" }));
  await expect(page.getByRole("heading", { name: "Train your way" })).toBeVisible();
  await step("train your way");

  // The first workout, planned from the typed lifts in 5 lb steps (205 × 5 ≈ 239 lb max).
  await tap(page.getByRole("button", { name: "Start Upper A now" }));
  await throughPlan(journey);
  await expect(page.getByRole("button", { name: /^Why this weight\? From your best lift/ })).toBeVisible();
  for (const n of [1, 2, 3]) {
    const planned = Number(await page.getByRole("textbox", { name: `Set ${n} weight (lb)` }).getAttribute("placeholder"));
    expect(planned % 5, `bench set ${n} planned at ${planned} lb`).toBe(0);
    expect(planned).toBeGreaterThan(150);
    expect(planned).toBeLessThan(205);
  }
  await expect(page.getByRole("dialog", { name: "Tick a set when it's done" })).toHaveCount(0);
  await step("first workout");
  expect(await kgOnScreen(page)).toEqual([]);
  // Barbell Row has no best lift typed: the lifter picks a weight, as the card asks.
  await doWorkout(journey, { weights: { "Barbell Row": 135, "*": 30 }, effort: "2" });
  await step("first workout done");
  expect(await kgOnScreen(page)).toEqual([]);
  await tap(page.getByRole("button", { name: "Save workout" }));

  await expect(page.getByRole("heading", { name: "Upper A, done" })).toBeVisible();
  expect(await kgOnScreen(page)).toEqual([]);
  await step("when will you train");
  await tap(page.getByRole("button", { name: "That's my plan" }));
  await tap(page.getByRole("dialog", { name: "Keep today's progress on any phone" }).getByRole("button", { name: "Not now" }));
  await expect(page).toHaveURL(/\/$/);
  await closeTour(journey);
  await step("home");
  expect(await kgOnScreen(page)).toEqual([]);

  // Monday: week one starts. Sunday's Upper A counts, so it carries on with Lower A (decision 1).
  await at(page, "2026-11-30T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await expect(page.getByText("Week one · 0 of 4")).toBeVisible();
  expect(await kgOnScreen(page)).toEqual([]);
  await step("home monday");
  await tap(page.getByRole("button", { name: /^Start Lower A/ }));
  await throughPlan(journey);
  await expect(page).toHaveURL(/\/session\/current/);
  expect(await kgOnScreen(page)).toEqual([]);
  await step("lower a");
});
