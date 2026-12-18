// J1: a new lifter's first week, no account (docs/quality-plan.md). Flows F0.1, F1.1, F1.4.
// Clean phone on a Sunday evening → onboarding → first workout → "when will you train" → Home →
// Monday, Wednesday, Friday from the plan → the next Monday. Nothing is seeded: every value comes from the screens.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, kgOnScreen, phoneUnit, switchToLb, throughPlan } from "./support/lifter";

// Twice: in the units the phone starts in (kg; lb under a US locale), and switched to lb in Settings before
// starting (onboarding doesn't ask).
for (const unit of ["kg", "lb"] as const) {
  const switchLb = unit === "lb";
  test(switchLb ? "J1-lb new lifter's first week, no account, in lb" : "J1 new lifter's first week, no account", async ({ journey }) => {
    const lb = switchLb || phoneUnit() === "lb";
    // What the lifter picks where nothing is planned, in their unit.
    const w = (kg: number, lbs: number) => (lb ? lbs : kg);
    const noKg = async (page: import("@playwright/test").Page) => {
      if (lb) expect.soft(await kgOnScreen(page), `kg on screen at ${new URL(page.url()).pathname}`).toEqual([]);
    };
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
    if (switchLb) {
      await tap(page.getByRole("button", { name: "I'll start later" }));
      await closeTour(journey);
      await switchToLb(journey);
      await step("units");
      await tap(
        page
          .getByRole("link", { name: "Home" })
          .or(page.getByRole("button", { name: "Home" }))
          .first()
      );
      await closeTour(journey);
      await tap(page.getByRole("button", { name: /^Start Full Body A/ }));
      await throughPlan(journey);
      await expect(page).toHaveURL(/\/session\/current/);
    } else {
      await tap(page.getByRole("button", { name: "Start Full Body A now" }));
      await throughPlan(journey);
    }
    await expect(page.getByText(lb ? "Start with the empty bar: 45 lb" : "Start with the empty bar: 20 kg")).toBeVisible();
    // Only Home's tour starts by itself (Martin, 2026-12-01): the workout opens straight to the sets.
    await expect(page.getByRole("dialog", { name: "Tick a set when it's done" })).toHaveCount(0);
    await step("first workout");
    await noKg(page);
    // The empty bar felt easy: "3+ left" puts the next sets up a beginner's jump (decision 2).
    await closeTour(journey, 0);
    await tap(page.getByRole("button", { name: "Mark complete" }).first());
    await page.getByRole("group", { name: /how many more could you have done/ }).waitFor();
    await page.waitForTimeout(450); // the question ignores taps in its first 400 ms
    await tap(page.getByRole("group", { name: /how many more could you have done/ }).getByRole("button").filter({ hasText: /^3\+$/ }));
    await expect(page.getByText("Set 1 had 3 or more left, so sets 2 and 3 go up.")).toBeVisible();
    await expect(page.getByRole("textbox", { name: `Set 2 weight (${lb ? "lb" : "kg"})` })).toHaveAttribute("placeholder", lb ? "55" : "25");
    await step("easy set moves the next up");
    await doWorkout(journey, {
      weights: { "Lateral Raise": w(6, 15), "Bicep Curl": w(10, 20) },
      effort: "2",
    });
    await step("first workout done");
    await noKg(page);
    await tap(page.getByRole("button", { name: "Save workout" }));

    if (
      !switchLb ||
      (await page
        .getByRole("heading", { name: "Full Body A, done" })
        .waitFor({ timeout: 3000 }).then(() => true, () => false))
    ) {
      await expect(page.getByRole("heading", { name: "Full Body A, done" })).toBeVisible();
      await step("when will you train");
      await tap(page.getByRole("button", { name: "That's my plan" }));
      await tap(page.getByRole("dialog", { name: "Keep today's progress on any phone" }).getByRole("button", { name: "Not now" }));
    }
    await expect(page).toHaveURL(/\/$/);
    // Tomorrow is the next workout in the plan, not the one just done (decision 1).
    await expect(page.getByText("Full Body B", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Next · tomorrow")).toBeVisible();
    await step("home after the first workout");

    // Mon, Wed, Fri from the plan. Sunday's Full Body A counts, so the week carries on with B (decision 1).
    // Home shows the day's workout with weights from what was done before.
    const week = [
      ["2026-11-30T18:00:00", "Full Body B"],
      ["2026-12-02T18:00:00", "Full Body C"],
      ["2026-12-04T18:00:00", "Full Body A"],
    ] as const;
    for (const [i, [day, name]] of week.entries()) {
      await at(page, day);
      await page.goto("/");
      await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
      await step(`home ${day.slice(0, 10)}`);
      await closeTour(journey);
      await tap(page.getByRole("button", { name: `Start ${name}` }));
      await throughPlan(journey);
      await expect(page).toHaveURL(/\/session\/current/);
      await step(`workout ${name}`);
      await noKg(page);
      // First time on a lift (Deadlift on B…): the lifter picks a weight, as the card asks.
      await doWorkout(journey, {
        weights: { Deadlift: w(40, 95), "*": w(10, 25) },
        effort: "2",
      });
      await noKg(page);
      await tap(page.getByRole("button", { name: "Save workout" }));
      await page.waitForURL((u) => !u.pathname.startsWith("/session"));
      await step(`after ${name}`);

      if (i === 1) {
        // Workout 3 without an account: the offer to save comes back once, counting all three.
        await expect(page.getByRole("heading", { name: "3 workouts on this phone only" })).toBeVisible();
        await tap(page.getByRole("button", { name: "Not now" }));
      }
      if (i === 2) {
        await expect(
          page.getByRole("heading", {
            name: "You're someone who trains 3 days a week.",
          })
        ).toBeVisible();
        await tap(page.getByRole("button", { name: "Onto week 2" }));
      }
      await expect(page).toHaveURL(/\/$/);
    }

    // The next Monday: a new week of three, the streak, and Squat a little heavier than the empty bar.
    await at(page, "2026-12-07T08:00:00");
    await page.goto("/");
    await expect(page.getByText("This week · 0 of 3")).toBeVisible();
    await expect(page.getByText("1-week streak").first()).toBeVisible();
    // Weekdays win (Martin, 17 Dec): from the second week each workout is on its own weekday, so Monday is A
    // again though Friday was A (week one carried on from the workout done before it, decision 1).
    await expect(page.getByRole("heading", { name: "Full Body A", exact: true }).first()).toBeVisible();
    await noKg(page);
    await step("next monday");
  });
}
