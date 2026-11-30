// J7: a client from the coach's code to week 1 of the program (docs/quality-plan.md; flows F0.5, F4.3). The
// client does everything on the phone; the coach's side (say yes, send a program) is done on the server.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, phoneUnit } from "./support/lifter";
import { acceptRequest, createCoach, newName, sendProgram } from "./support/coach";

test("J7 client: coach's code to week 1", async ({ journey }) => {
  const { page, step, tap } = journey;
  // A Free account syncs from its phone (the native app). This is the phone app in a browser, which the
  // server treats as the web, where Free has no sync: the first sync after sign-in tries and gets 403s.
  journey.allowFailures("/sync/");
  const coach = await createCoach("Pat Coach");
  const me = newName("ava");
  await at(page, "2026-11-29T18:00:00");

  await page.goto("/");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: "I have a coach" }));
  await step("connect with your coach");
  await tap(page.getByRole("button", { name: "Create a free account" }));
  for (const [field, value] of [["Username", me], ["Email", `${me}@journey.test`], ["Password", "journey-pass-123"], ["Confirm password", "journey-pass-123"]]) {
    await tap(page.getByRole("textbox", { name: field, exact: true }));
    await page.getByRole("textbox", { name: field, exact: true }).fill(value);
  }
  await step("create account");
  await tap(page.getByRole("button", { name: "Create account" }).last());

  await tap(page.getByRole("textbox", { name: "Coach's code" }));
  await page.getByRole("textbox", { name: "Coach's code" }).fill(coach.code);
  await tap(page.getByRole("button", { name: "Connect" }));
  const ask = page.getByRole("dialog", { name: "Ask Pat to coach you" });
  await tap(ask.getByRole("textbox", { name: "What do you want from coaching?" }));
  await ask.getByRole("textbox", { name: "What do you want from coaching?" }).fill("Get strong for my first meet");
  await tap(ask.getByRole("radio", { name: "Under a year" }));
  await tap(ask.getByRole("radio", { name: "3", exact: true }));
  await tap(ask.getByRole("radio", { name: "No", exact: true }));
  await step("the coach's questions");
  await tap(ask.getByRole("button", { name: "Send to Pat" }));
  await expect(page.getByText("You asked Pat to coach you")).toBeVisible();
  await step("request sent");

  // Pat says yes and sends week 1.
  await acceptRequest(coach, me);
  await sendProgram(coach, me);

  await page.goto("/");
  await closeTour(journey);
  await step("home with a coach");
  await expect(page.getByText("Strength block 1").first()).toBeVisible();
  await expect(page.getByText("From Pat Coach · 1 week")).toBeVisible();
  await tap(page.getByRole("button", { name: "Start the program" }));
  await step("program started");

  // Monday: the coach's Lower day, with the coach's numbers and words.
  await at(page, "2026-11-30T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await expect(page.getByRole("heading", { name: "Lower", exact: true }).first()).toBeVisible();
  await step("home monday");
  await tap(page.getByRole("button", { name: /^Start Lower/ }));
  if (await page.getByRole("heading", { name: "Today's plan" }).isVisible().catch(() => false)) await tap(page.getByRole("button", { name: "Start workout" }));
  await expect(page).toHaveURL(/\/session\/current/);
  await expect(page.getByText("Brace, then sit between your hips.")).toBeVisible();
  // The coach's 60 kg, in the client's own unit (lb under a US locale).
  const lb = phoneUnit() === "lb";
  await expect(page.getByRole("textbox", { name: `Set 1 weight (${lb ? "lb" : "kg"})` })).toHaveValue(lb ? "132.5" : "60");
  // The coach set the weight: no first-time help that contradicts it (decision 3).
  await expect(page.getByText("First time: start light")).toHaveCount(0);
  // Their first workout in LogIt: the tour opens a moment after the screen.
  await expect(page.getByRole("dialog", { name: "Tick a set when it's done" })).toBeVisible();
  await step("lower");
  await doWorkout(journey, { effort: "2" });
  await step("lower done");
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Thursday: Upper, then the week is done.
  await at(page, "2026-12-03T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await expect(page.getByRole("heading", { name: "Upper", exact: true }).first()).toBeVisible();
  await expect(page.getByText(/1 of 2 this week/)).toBeVisible();
  await step("home thursday");
  await tap(page.getByRole("button", { name: /^Start Upper/ }));
  if (await page.getByRole("heading", { name: "Today's plan" }).isVisible().catch(() => false)) await tap(page.getByRole("button", { name: "Start workout" }));
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));
  await page.goto("/");
  await closeTour(journey);
  // The program is over, so the first-week how-tos make way for what's next.
  await expect(page.getByRole("heading", { name: "How-tos for your first week" })).toHaveCount(0);
  // Its one week all done: the program is over, and Home says what's next (decision 8).
  await expect(page.getByRole("heading", { name: "Strength block 1 is done" })).toBeVisible();
  await expect(page.getByText("Pat will send what’s next.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Carry on with Strength block 1/ })).toBeVisible();
  await step("week 1 done");
});
