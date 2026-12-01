// J10: a coach's day on the phone (docs/quality-plan.md; flow F5.5 on the phone). Pat set up on the web (J9) and
// opens the phone between sessions: Needs you says Ava sent her check-in, Ben wrote, and Ben's check-in is late.
// Pat reviews and answers Ava, replies to Ben, nudges him, and looks at a client, all without the web. The clients'
// side is done on the server; their phones are J7 and J12.
import { test, expect } from "./support/journey";
import { closeTour } from "./support/lifter";
import { clientMessage, clientSignsIn, coachInbox, coachedClient, createCoach, sendCheckin, sendCheckinForm, sendProgram } from "./support/coach";

test("J10 a coach's day on the phone", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  await sendProgram(coach, ava.username);
  await sendCheckin(ava, await sendCheckinForm(coach, ava.username));
  const ben = await coachedClient(coach, "Ben Client");
  await sendProgram(coach, ben.username);
  await sendCheckinForm(coach, ben.username, 10);
  await clientMessage(ben, "Can I swap Thursday's session to Friday this week?");

  // First time on the phone: Pat coaches and doesn't want a plan of their own here.
  await page.goto("/");
  await tap(page.getByRole("button", { name: "I already have an account" }));
  await tap(page.getByRole("textbox", { name: "Username or email" }));
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("textbox", { name: "Password" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }).last());
  await tap(page.getByRole("button", { name: "I coach people" }));
  await step("coach from your pocket");
  await tap(page.getByRole("switch", { name: "I train too" }));
  await tap(page.getByRole("button", { name: "Set up my coaching" }));

  // Needs you: the same three things the web's Today shows.
  const needs = page.getByRole("region", { name: "Needs you" });
  await expect(needs.getByText("Ben Client messaged you")).toBeVisible();
  await expect(needs.getByText("Ben Client's check-in is 3 days late")).toBeVisible();
  await expect(needs.getByText("Check-ins · 1")).toBeVisible();
  await step("needs you");

  // Ava's check-in: read it, answer, done.
  await tap(needs.getByRole("button", { name: "Look" }));
  const look = page.getByRole("dialog", { name: "Ava · Weekly check-in" });
  await expect(look).toContainText("Squats felt heavy on Monday");
  // In the coach's unit: a US phone says 159.6 lb.
  await expect(look).toContainText(/72\.4 kg|159\.6 lb/);
  await step("Ava's check-in");
  await tap(look.getByRole("textbox", { name: "Reply to Ava" }));
  await look.getByRole("textbox", { name: "Reply to Ava" }).fill("Good week. Keep squats where they are on Monday.");
  await tap(look.getByRole("button", { name: "Mark reviewed" }));
  await expect(look).toBeHidden();
  await expect(needs.getByText("Check-ins · 1")).toBeHidden();
  await step("reviewed");

  // Ben: reply to the question.
  await tap(needs.getByRole("link", { name: /^Ben Client messaged you/ }));
  await expect(page.getByText("Can I swap Thursday's session to Friday this week?")).toBeVisible();
  await step("Ben's message");
  const box = page.getByRole("textbox", { name: "Message Ben Client" });
  await tap(box);
  await box.fill("Yes, Friday is fine.");
  await tap(page.getByRole("button", { name: "Send", exact: true }));
  await expect(page.getByText("Yes, Friday is fine.")).toBeVisible();
  await tap(page.getByRole("button", { name: "Back" }));

  // Ben's late check-in: the nudge is written; Pat sends it.
  await expect(needs.getByText("Ben Client messaged you")).toBeHidden();
  await tap(needs.getByRole("link", { name: "Nudge" }));
  await expect(box).toHaveValue(/your check-in is waiting/);
  await step("nudge");
  await tap(page.getByRole("button", { name: "Send", exact: true }));
  await expect(page.getByText(/your check-in is waiting/)).toBeVisible();
  await tap(page.getByRole("button", { name: "Back" }));
  await step("back to coaching");

  // A look at Ava: her program and week.
  await tap(page.getByRole("button", { name: /^Ava Client/ }));
  await step("Ava");
  await expect(page.getByText(/Weekly check-in · .* Reviewed/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Strength block 1 1 week$/ })).toBeVisible();

  // What the web's Check-ins page now sees.
  expect((await coachInbox(coach)).find((i) => i.clientUserId)?.reviewedAtMs).not.toBeNull();

  // Ava's phone: the program Pat sent shows straight after signing in, and Pat's answer sits on her check-in.
  journey.allowFailures("/sync/");
  const avaPhone = await journey.phone("Ava");
  await clientSignsIn(avaPhone, ava.username);
  await expect(avaPhone.page.getByText("From Pat Coach · 1 week")).toBeVisible({ timeout: 15_000 });
  await closeTour(avaPhone);
  await avaPhone.step("home");
  await avaPhone.tap(avaPhone.page.getByRole("link", { name: "Messages" }));
  await avaPhone.tap(avaPhone.page.getByRole("button", { name: /^P Pat Coach Your coach Good week/ }));
  await expect(avaPhone.page.getByText(/Check-in · Weekly check-in/)).toBeVisible();
  await expect(avaPhone.page.getByText("Good week. Keep squats where they are on Monday.")).toBeVisible();
  await avaPhone.step("Pat's answer");

  // Ben's phone: Pat's yes, and the nudge.
  const benPhone = await journey.phone("Ben");
  await clientSignsIn(benPhone, ben.username);
  await closeTour(benPhone);
  await benPhone.tap(benPhone.page.getByRole("link", { name: /^Messages/ }));
  await benPhone.tap(benPhone.page.getByRole("button", { name: /^P Pat Coach Your coach/ }));
  await expect(benPhone.page.getByText("Yes, Friday is fine.")).toBeVisible();
  await expect(benPhone.page.getByText(/your check-in is waiting/)).toBeVisible();
  await benPhone.step("Pat's reply and nudge");
});
