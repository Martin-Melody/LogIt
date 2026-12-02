// J16: coaching pauses, then the client leaves (docs/quality-plan.md; flow F4.6). Pat pauses Ava's coaching for a
// holiday; her phone says so, and when he's back it carries on. Later Ava stops coaching from her phone; Pat sees
// it straight away; she keeps her own training. (A client can't pause; only the coach can: canvas E1.)
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, coachedClient, createCoach, sendProgram, WEEK_ONE_NUMBERS } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J16 coaching pauses, then the client leaves", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  await sendProgram(coach, ava.username);

  // Pat pauses Ava's coaching for a week.
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // A Studio coach lands on Coaching (21.32).
  await expect(page.getByRole("tab", { name: /^Coaching/ })).toHaveAttribute("aria-selected", "true");
  await tap(page.getByRole("link", { name: /^Clients/ }).first());
  await tap(page.getByRole("row", { name: /^Ava Client/ }).getByRole("button", { name: "More for Ava Client" }));
  await tap(page.getByRole("menuitem", { name: "Pause coaching…" }));
  const pause = page.getByRole("dialog", { name: "Pause or end coaching with Ava" });
  const back = new Date(Date.now() + 7 * 86_400_000);
  // In the date field's own order (a US browser puts the month first).
  const field = pause.getByRole("group", { name: "Back on" });
  const parts = { "day,": String(back.getDate()).padStart(2, "0"), "month,": String(back.getMonth() + 1).padStart(2, "0"), "year,": String(back.getFullYear()) };
  const order = await Promise.all((Object.keys(parts) as (keyof typeof parts)[]).map(async (k) => ({ k, x: (await field.getByRole("spinbutton", { name: k }).boundingBox())?.x ?? 0 })));
  order.sort((a, b) => a.x - b.x);
  await tap(field.getByRole("spinbutton", { name: order[0]!.k }));
  for (const { k } of order) await page.keyboard.type(parts[k]);
  await tap(pause.getByRole("textbox", { name: "Message to Ava" }));
  await pause.getByRole("textbox", { name: "Message to Ava" }).fill("Away at a competition this week. Keep training on the program.");
  await step("pause");
  await tap(pause.getByRole("button", { name: "Pause coaching" }));
  await expect(pause).toBeHidden();
  await step("paused");

  // Ava's phone.
  journey.allowFailures("/sync/");
  const phone = await journey.phone("Ava");
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  await phone.tap(phone.page.getByRole("link", { name: /^Messages/ }));
  await phone.tap(phone.page.getByRole("button", { name: /^P Pat Coach Your coach/ }));
  await expect(phone.page.getByText("Away at a competition this week. Keep training on the program.")).toBeVisible();
  await phone.step("Pat's message");
  // Home says so too.
  await phone.page.goto("/");
  await expect(phone.page.getByText(/^Pat Coach paused coaching until .*\. Your program keeps going; check-ins pause\.$/)).toBeVisible({ timeout: 15_000 });
  await phone.step("paused, on Home");
  await phone.page.goto("/clients");
  await expect(phone.page.getByText(/Pat Coach paused coaching until \w{3}, (\d{1,2} \w{3}|\w{3} \d{1,2})\. Payments and check-ins pause; your program keeps going\./)).toBeVisible();
  await phone.step("paused on her phone");

  // Pat is back early.
  await tap(page.getByRole("row", { name: /^Ava Client/ }).getByRole("button", { name: "More for Ava Client" }).or(page.getByRole("button", { name: "More for Ava Client" })).first());
  await tap(page.getByRole("menuitem", { name: "Resume coaching now" }));
  await step("resumed");
  await phone.page.reload();
  await expect(phone.page.getByText(/paused coaching until/)).toHaveCount(0, { timeout: 15_000 });
  await phone.step("coaching again");

  // Later, Ava stops coaching from her phone.
  // Coached and not a coach: Coaching is My coach alone, no tabs (canvas A2).
  await expect(phone.page.getByRole("heading", { name: "My coach" })).toBeVisible();
  await expect(phone.page.getByRole("tab")).toHaveCount(0);
  await phone.tap(phone.page.getByRole("button", { name: "Stop coaching with Pat" }));
  await expect(phone.page.getByText(/^Pat Coach stops seeing your data\. Your own workouts, food and weigh-ins stay/)).toBeVisible();
  // The program she was following stays, as her own plan (J16; on unless she switches it off).
  await expect(phone.page.getByRole("switch", { name: "Keep Strength block 1 as your own plan" })).toBeChecked();
  await phone.step("stop coaching?");
  await phone.tap(phone.page.getByRole("button", { name: "Stop coaching", exact: true }));
  await expect(phone.page.getByText("Strength block 1 is your plan now")).toBeVisible();
  await expect(phone.page.getByRole("button", { name: "Type a code" })).toBeVisible();
  await phone.step("stopped");

  // Pat is told, on Today, until he says Got it.
  await tap(page.getByRole("link", { name: /^Today/ }).first());
  await expect(page.getByText("Ava Client stopped coaching")).toBeVisible();
  await step("told");
  await tap(page.getByRole("button", { name: "Got it" }));
  await expect(page.getByText("Ava Client stopped coaching")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today" }).first()).toBeVisible();
  await expect(page.getByText("Ava Client stopped coaching")).toHaveCount(0);
  await step("got it");

  // Ava's Home: her own plan, with Pat's numbers.
  await phone.page.goto("/");
  await closeTour(phone);
  await expect(phone.page.getByRole("main")).toContainText(WEEK_ONE_NUMBERS);
  await phone.step("her own plan");

  // Pat ends coaching with Ben: the email and Pat's dialog say his program stays, so it does (J16).
  const ben = await coachedClient(coach, "Ben Client");
  await sendProgram(coach, ben.username);
  const benPhone = await journey.phone("Ben");
  await clientSignsIn(benPhone, ben.username);
  await closeTour(benPhone);
  await expect(benPhone.page.getByText("From Pat Coach · 1 week")).toBeVisible({ timeout: 15_000 });
  await tap(page.getByRole("link", { name: /^Clients/ }).first());
  await tap(page.getByRole("row", { name: /^Ben Client/ }).getByRole("button", { name: "More for Ben Client" }));
  await tap(page.getByRole("menuitem", { name: "End coaching…" }));
  const end = page.getByRole("dialog", { name: "Pause or end coaching with Ben" });
  await expect(end.getByRole("radio", { name: /^End coaching/ })).toBeChecked();
  await expect(end).toContainText("They keep their program, meal plan and history");
  await step("end coaching");
  await tap(end.getByRole("button", { name: "End coaching" }));
  await expect(end).toBeHidden();

  // Ben opens his phone: the program is his own plan now.
  await benPhone.page.goto("/");
  await closeTour(benPhone);
  await expect(benPhone.page.getByRole("main")).toContainText(WEEK_ONE_NUMBERS, { timeout: 15_000 });
  await expect(benPhone.page.getByText("From Pat Coach")).toHaveCount(0);
  await benPhone.step("kept as his plan");
});
