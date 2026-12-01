// J12: the check-in loop, for real (docs/quality-plan.md; flows F4.4, F5.5). Ava fills in Pat's weekly check-in on
// her phone, in pounds; Pat reads it on the web, in kilos, and answers; Ava sees the answer where she sent it.
// (J8 is the same review followed by a program change; J10 is the review on the coach's phone.)
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, coachedClient, createCoach, sendCheckinForm, sendProgram } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J12 the check-in loop", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  await sendProgram(coach, ava.username);
  await sendCheckinForm(coach, ava.username);

  // Ava's phone (set up in the US: pounds). Home says the check-in is waiting.
  journey.allowFailures("/sync/");
  const phone = await journey.phone("Ava", { locale: "en-US" });
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  await expect(phone.page.getByText("Weekly check-in").first()).toBeVisible({ timeout: 15_000 });
  await phone.step("home");
  await phone.tap(phone.page.getByRole("button", { name: "Fill in" }));
  const said = "Squats felt heavy on Monday, bench went well. Slept badly Thursday.";
  await phone.tap(phone.page.getByRole("textbox", { name: /How did training go this week/ }));
  await phone.page.getByRole("textbox", { name: /How did training go this week/ }).fill(said);
  await expect(phone.page.getByRole("main")).toContainText("lb");
  await phone.tap(phone.page.getByRole("spinbutton", { name: "Bodyweight" }));
  await phone.page.getByRole("spinbutton", { name: "Bodyweight" }).fill("160");
  await phone.tap(phone.page.getByRole("button", { name: "6", exact: true }));
  await phone.step("filled in");
  await phone.tap(phone.page.getByRole("button", { name: "Submit to coach" }));
  await expect(phone.page.getByText("Check-in sent to your coach")).toBeVisible();
  await phone.step("sent");

  // Pat, on the web: Today says so; the answers are in kilos.
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Ava Client sent a check-in")).toBeVisible();
  await step("coaching today");
  await tap(page.getByRole("link", { name: "Review" }));
  const review = page.getByRole("main").last();
  await expect(review.getByText(said)).toBeVisible();
  // In her answers, and in "Ava's week" too once her phone has synced the weigh-in (21.95).
  await expect(review.getByText("72.6 kg").first()).toBeVisible();
  await expect(review.getByText("6 / 10")).toBeVisible();
  await step("review");
  const answer = "Sleep matters more than the squat this week. Keep Monday as planned.";
  await tap(page.getByRole("textbox", { name: "Reply to Ava" }));
  await page.getByRole("textbox", { name: "Reply to Ava" }).fill(answer);
  await tap(page.getByRole("button", { name: "Send and mark reviewed" }));
  await expect(page.getByRole("tab", { name: "To review · 0" })).toBeVisible();
  await step("reviewed");

  // Ava's phone: the answer, on her check-in and in the conversation.
  await phone.page.goto("/checkins");
  const sent = phone.page.getByRole("button", { name: /^Week of / }).first();
  await expect(sent).toContainText("Reviewed");
  // Sent on the day it was due: not "1 day late" (21.70).
  await expect(sent).not.toContainText("late");
  await phone.step("check-ins");
  await phone.tap(sent);
  const mine = phone.page.getByRole("main");
  await expect(mine).toContainText(`Pat Coach's reply: "${answer}"`);
  // Her own answers stay in her unit.
  await expect(mine).toContainText("160.0 lb");
  await phone.step("Pat's answer on the check-in");
  await phone.tap(phone.page.getByRole("button", { name: "Open messages" }).or(phone.page.getByRole("link", { name: "Open messages" })));
  await expect(phone.page.getByText(answer)).toBeVisible();
  await expect(phone.page.getByText(/Check-in · Weekly check-in/)).toBeVisible();
  await phone.step("Pat's answer in the conversation");
});
