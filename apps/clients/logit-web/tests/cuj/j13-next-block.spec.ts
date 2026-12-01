// J13: a block ends and the next one arrives (docs/quality-plan.md; flow F5.4, decision 8). Ava's block from Pat
// ran out; her Home says so and she carries on with it as her own plan. Pat's Today says she finished; he plans
// what's next from how it went, and on Monday her phone moves to the new block, with how the block went in the
// conversation.
import { test, expect, dayIn } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, coachedClient, createCoach, sendProgram, weekOneProgram, WEEK_ONE_NUMBERS } from "../../../logit-frontend/tests/cuj/support/coach";
import { at, closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J13 a block ends and the next one arrives", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  // Started on a set day ten days ago: one week long, so it's over.
  await sendProgram(coach, ava.username, { ...weekOneProgram(), startMode: "fixed-date", startDateMs: Date.now() - 10 * 86_400_000 } as ReturnType<typeof weekOneProgram>);

  // Ava's phone: the block is done; until Pat sends more, she carries on with it herself.
  journey.allowFailures("/sync/");
  const phone = await journey.phone("Ava");
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  const done = phone.page.getByRole("region", { name: "Strength block 1 is done" });
  await expect(done).toContainText("Pat will send what’s next.");
  await phone.step("block done");
  await phone.tap(done.getByRole("button", { name: /^Carry on with Strength block 1/ }));
  await expect(phone.page.getByText("Strength block 1 is your plan now")).toBeVisible();
  await expect(phone.page.getByRole("main")).toContainText(WEEK_ONE_NUMBERS);
  await phone.step("carrying on");

  // Pat: Today says Ava finished; Plan what's next starts from that block.
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Ava Client finished Strength block 1")).toBeVisible();
  await step("finished");
  await tap(page.getByRole("link", { name: "Plan what's next" }));
  // Not "isn't on a program from you" (21.72): the block that just ended.
  await expect(page.getByText("Strength block 1 has ended")).toBeVisible();
  await expect(page.getByRole("region", { name: "How the block went" })).toBeVisible();
  await step("next block");
  await tap(page.getByRole("button", { name: "Set up the next block" }));
  // In the coach's own date order (a US browser says "Dec 7").
  const monday = await dayIn(page, "next monday");
  await expect(page.getByText(`Their copy · starts Mon, ${monday.day} ${monday.month}`).or(page.getByText(`Their copy · starts Mon, ${monday.month} ${monday.day}`))).toBeVisible();
  // The new block has its own name (21.75).
  await expect(page.getByRole("heading", { name: "Strength block 2 · their copy" })).toBeVisible();
  await step("next block set up");

  // Ava's phone today: her own plan carries on (21.73), and Pat's block is on its way.
  journey.allowFailures("/boards/me");
  await phone.page.goto("/");
  await closeTour(phone);
  await expect(phone.page.getByText(new RegExp(`^Pat Coach's Strength block 2 starts Monday, ${monday.short}`))).toBeVisible({ timeout: 15_000 });
  // Her own plan's next day (which one depends on the weekday).
  await expect(phone.page.getByRole("main")).toContainText(WEEK_ONE_NUMBERS);
  await phone.step("own plan until Monday");

  // Monday: Pat's block leads; her own plan is one tap away.
  await at(phone.page, `${monday.iso}T18:00:00`);
  await phone.page.goto("/");
  await closeTour(phone);
  await expect(phone.page.getByText("Pat Coach's program · Strength block 2 · week 1 of 1").first()).toBeVisible({ timeout: 15_000 });
  await expect(phone.page.getByRole("button", { name: "My own plan today" })).toBeVisible();
  await phone.step("Pat's next block");

  // How the block went, in the conversation.
  await phone.tap(phone.page.getByRole("link", { name: /^Messages/ }));
  await expect(phone.page.getByText(/Strength block 1: how your block went/)).toBeVisible();
  // Written by the coach's browser, so in their date order.
  await expect(phone.page.getByText(new RegExp(`Your next block starts Monday, ${monday.long}`))).toBeVisible();
  await phone.step("how the block went");
});
