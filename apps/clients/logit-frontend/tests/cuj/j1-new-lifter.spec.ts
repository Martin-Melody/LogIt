// J1: a new lifter's first week, no account (docs/quality-plan.md). Flows F0.1, F1.1, F1.4.
// Clean phone on a Sunday evening → onboarding → first workout → "when will you train" → Home →
// Monday, Wednesday, Friday from the plan → the next Monday. Nothing is seeded: every value comes from the screens.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout } from "./support/lifter";

test("J1 new lifter's first week, no account", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount();
  await at(page, "2026-11-29T18:00:00");

  await page.goto("/");
  await step("welcome");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: /^Build muscle/ }));
  await tap(page.getByRole("button", { name: /^Just starting/ }));
  await tap(page.getByRole("button", { name: /^3 days/ }));
  await expect(page.getByRole("heading", { name: "Bigger in 3 days a week" })).toBeVisible();
  await step("plan");

  // The first workout: empty bar on the barbell lifts, dumbbells picked by the lifter.
  await tap(page.getByRole("button", { name: "Start Full Body A now" }));
  await expect(page.getByText("Start with the empty bar: 20 kg")).toBeVisible();
  // The tour opens a moment after the workout does; a new lifter reads it, then closes it.
  await expect(page.getByRole("dialog", { name: "Tick a set when it's done" })).toBeVisible();
  await step("first workout");
  await doWorkout(journey, { weights: { "Lateral Raise": 6, "Bicep Curl": 10 }, effort: "2" });
  await step("first workout done");
  await tap(page.getByRole("button", { name: "Save workout" }));

  await expect(page.getByRole("heading", { name: "Full Body A, done" })).toBeVisible();
  await step("when will you train");
  await tap(page.getByRole("button", { name: "That's my plan" }));
  await tap(page.getByRole("dialog", { name: "Don't lose today's progress" }).getByRole("button", { name: "Not now" }));
  await expect(page).toHaveURL(/\/$/);
  await step("home after the first workout");

  // Mon, Wed, Fri from the plan. Home shows the day's workout with weights from what was done before.
  const week = [
    ["2026-11-30T18:00:00", "Full Body A"],
    ["2026-12-02T18:00:00", "Full Body B"],
    ["2026-12-04T18:00:00", "Full Body C"],
  ] as const;
  for (const [day, name] of week) {
    await at(page, day);
    await page.goto("/");
    await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
    await step(`home ${day.slice(0, 10)}`);
    await closeTour(journey);
    await tap(page.getByRole("button", { name: `Start ${name}` }));
    await expect(page.getByRole("heading", { name: "Today's plan" })).toBeVisible();
    await step(`today's plan ${name}`);
    await tap(page.getByRole("button", { name: "Start workout" }));
    // First time on a lift (Deadlift on B…): the lifter picks a weight, as the card asks.
    await doWorkout(journey, { weights: { Deadlift: 40, "*": 10 }, effort: "2" });
    await tap(page.getByRole("button", { name: "Save workout" }));
    await page.waitForURL((u) => !u.pathname.startsWith("/session"));
    await step(`after ${name}`);

    if (name === "Full Body B") {
      // Workout 3 without an account: the offer to save comes back once, counting all three.
      await expect(page.getByRole("heading", { name: "3 workouts on this phone only" })).toBeVisible();
      await tap(page.getByRole("button", { name: "Not now" }));
    }
    if (name === "Full Body C") {
      await expect(page.getByRole("heading", { name: "You're someone who trains 3 days a week." })).toBeVisible();
      await tap(page.getByRole("button", { name: "Onto week 2" }));
    }
    await expect(page).toHaveURL(/\/$/);
  }

  // The next Monday: a new week of three, the streak, and Squat a little heavier than the empty bar.
  await at(page, "2026-12-07T08:00:00");
  await page.goto("/");
  await expect(page.getByText("This week · 0 of 3")).toBeVisible();
  await expect(page.getByText("1-week streak").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Full Body A", exact: true }).first()).toBeVisible();
  await step("next monday");
});
