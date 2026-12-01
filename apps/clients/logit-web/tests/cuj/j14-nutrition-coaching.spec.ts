// J14: nutrition coaching (docs/quality-plan.md; flows F5.6, L6). Pat gives Ava targets (2,100 kcal, 160 g protein)
// from the web; her phone's Nutrition shows them as Pat's; she logs her day; Pat sees how close she got.
import { test, expect, dayIn } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, coachedClient, createCoach, setTier } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J14 nutrition coaching", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  // Pro: her phone (a browser here) syncs her food diary to Pat.
  await setTier(ava.username, "Pro");

  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await tap(page.getByRole("link", { name: "Nutrition", exact: true }).first());

  // Targets only: no meals.
  await tap(page.getByRole("button", { name: "New meal plan" }));
  await tap(page.getByRole("textbox", { name: "Name" }));
  await page.getByRole("textbox", { name: "Name" }).fill("Lean bulk");
  const targets = page.getByRole("region", { name: "Targets" });
  await tap(targets.getByRole("textbox", { name: "Calories" }));
  await targets.getByRole("textbox", { name: "Calories" }).fill("2100");
  await tap(targets.getByRole("textbox", { name: "Protein g" }));
  await targets.getByRole("textbox", { name: "Protein g" }).fill("160");
  await targets.getByRole("textbox", { name: "Protein g" }).press("Tab");
  await expect(page.getByRole("complementary", { name: "Day total" })).toContainText("0 of 2100");
  await step("targets");
  await tap(page.getByRole("button", { name: "Give to a client…" }));
  await step("give");
  const give = page.getByRole("dialog").last();
  await tap(give.getByRole("button", { name: "Add a client" }));
  await tap(page.getByRole("option", { name: "Ava Client" }));
  // Named by its title before and after picking (21.77).
  const giveAva = page.getByRole("dialog", { name: 'Give "Lean bulk" to Ava' });
  await expect(giveAva).toBeVisible();
  await tap(giveAva.getByRole("button", { name: "Give to Ava" }));
  await expect(give).toBeHidden();
  await step("given");

  // Ava's phone: Pat's targets on Nutrition.
  const phone = await journey.phone("Ava");
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  await phone.tap(phone.page.getByRole("button", { name: "More", exact: true }));
  await phone.tap(phone.page.getByRole("button", { name: "Nutrition", exact: true }));
  const today = phone.page.getByRole("main");
  await expect(today).toContainText("From your coach");
  await expect(today).toContainText("2,100 goal − 0 eaten");
  await expect(today).toContainText("0/160");
  // Carbs and fat were left to her, and she has none: not "0 g left" (21.76).
  await expect(today).toContainText("No target");
  await phone.step("Pat's targets");

  // Lunch: a quick add.
  await phone.tap(phone.page.getByRole("link", { name: "Add food to Lunch" }));
  await phone.tap(phone.page.getByRole("button", { name: "Quick add" }));
  const quick = phone.page.getByRole("dialog").last();
  for (const [field, value] of [[/calories|kcal|energy/i, "650"], [/protein/i, "48"]] as const) {
    const box = quick.getByRole("textbox", { name: field }).or(quick.getByRole("spinbutton", { name: field })).first();
    await phone.tap(box);
    await box.fill(value);
  }
  await phone.tap(quick.getByRole("button", { name: /^Add/ }));
  await phone.page.getByRole("banner").getByRole("button", { name: "Close" }).click().catch(() => {});
  await expect(today).toContainText("2,100 goal − 650 eaten");
  await expect(today).toContainText("48/160");
  await phone.step("lunch logged");

  // Pat: Ava's Nutrition (her diary reaches the server on her phone's next sync).
  await phone.page.reload();
  await tap(page.getByRole("link", { name: /^Clients/ }).first());
  await tap(page.getByRole("row", { name: /^Ava Client/ }).getByRole("link", { name: /^Ava Client/ }));
  await tap(page.getByRole("tab", { name: "Nutrition" }));
  const days = page.getByRole("main").last();
  // Dates in Pat's own order (a US browser says "Nov 30").
  const sinceDay = await dayIn(page, "today");
  await expect(days).toContainText(new RegExp(`Their copy · since ${sinceDay.short} · 2,100 kcal · protein 160 g · targets only`));
  // Not a table (21.77): the region, and its first day (today).
  const week = page.getByRole("region", { name: "Last 7 days" });
  await expect(week).toContainText(new RegExp(`${sinceDay.weekdayDay}\\s*650 of 2,100\\s*48 of 160 g`));
  await step("how close she got");
  await tap(week.getByRole("button", { name: "Comment" }).first());
  const note = "Good start: protein at lunch is spot on. Add a shake tonight.";
  const comment = week.getByRole("textbox", { name: /^Comment on/ });
  await tap(comment);
  await comment.fill(note);
  await tap(week.getByRole("button", { name: "Post" }));
  await step("comment");

  // Ava's phone: Pat's comment on her day.
  await phone.page.reload();
  await expect(phone.page.getByText("Coach comments · today")).toBeVisible({ timeout: 15_000 });
  await expect(phone.page.getByText(note)).toBeVisible();
  await phone.step("Pat's comment on her day");
  await phone.page.goto("/messages");
  await expect(phone.page.getByText(note)).toBeVisible();
  await phone.step("in the conversation");
});
