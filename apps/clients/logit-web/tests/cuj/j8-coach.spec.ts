// J8: a coach reviews a check-in and changes the program, on the web (docs/quality-plan.md; flows F5.5, F5.4).
// The client (made on the server) sent a check-in; the coach reads it next to the client's numbers, replies,
// then changes next week's squat. The client's copy of the program must change.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientProgram, coachedClient, createCoach, sendCheckin, sendCheckinForm, sendProgram } from "../../../logit-frontend/tests/cuj/support/coach";

test("J8 coach reviews a check-in and changes the program", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const client = await coachedClient(coach);
  await sendProgram(coach, client.username);
  const form = await sendCheckinForm(coach, client.username);
  await sendCheckin(client, form);

  await page.goto("/login");
  await tap(page.getByLabel("Username or email"));
  await page.getByLabel("Username or email").fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByLabel("Password").fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await step("signed in");
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Ava Client sent a check-in")).toBeVisible();
  await step("coaching today");
  // A reload keeps them signed in without a 401 first (bug hunt 21.33).
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today" }).first()).toBeVisible();
  await tap(page.getByRole("link", { name: "Review" }));
  const review = page.getByRole("main");
  await expect(review.getByText("72.4 kg")).toBeVisible();
  await expect(review.getByText("Squats felt heavy on Monday, bench went well.")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Ava's week" })).toBeVisible();
  await step("review");
  await tap(page.getByRole("textbox", { name: "Reply to Ava" }));
  await page.getByRole("textbox", { name: "Reply to Ava" }).fill("Good week. Squats drop to 57.5 kg next week, then we build back up.");
  await tap(page.getByRole("button", { name: "Send and mark reviewed" }));
  await expect(page.getByRole("tab", { name: "To review · 0" })).toBeVisible();
  await step("reviewed");

  // Her program: Monday's squat goes down.
  await tap(page.getByRole("link", { name: "Clients", exact: true }).first());
  await tap(page.getByRole("link", { name: /^Ava Client/ }).first());
  await tap(page.getByRole("tab", { name: "Training" }));
  await expect(page.getByRole("heading", { name: "Strength block 1 · their copy" })).toBeVisible();
  await step("client page");
  await tap(page.getByRole("link", { name: "Edit their copy" }).first());
  await step("their copy");
  // The plan table: week 1's squat cell, typed with the new weight; the other weeks follow it.
  // Enter types into the cell itself (a click opens its Sets / Reps / kg box).
  await page.getByRole("button", { name: /^Squat, week 1:/ }).press("Enter");
  await page.getByRole("textbox", { name: "Squat, week 1" }).fill("3x5 @57.5");
  await page.getByRole("textbox", { name: "Squat, week 1" }).press("Enter");
  await tap(page.getByRole("button", { name: "Show" }));
  await tap(page.getByRole("option", { name: "What you typed" }));
  await expect(page.getByRole("button", { name: "Squat, week 1: 3 × 5 @ 57.5 kg" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await step("squat changed");

  // What her phone pulls next: every Monday squat set at 57.5 kg.
  await expect
    .poll(async () => {
      const [program] = await clientProgram(client);
      const squatBlock = program?.weeks[0]?.days[0]?.blocks.find((b) => b.exerciseName === "Squat");
      return squatBlock?.sets.map((x) => (x as { weight?: number }).weight);
    })
    .toEqual([57.5, 57.5, 57.5]);
});
