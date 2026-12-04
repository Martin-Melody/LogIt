// J17: a coach plans a client's lifts lighter for a while (mock-up "How hard was that?", boards 6–7). Pat tags Ava's
// bench at 70% for a sore shoulder on the web; Ava's phone says it's on, who set it, that she can't change it, and
// plans the coach's bench at 70%.
import { test, expect } from "../../../logit-frontend/tests/cuj/support/journey";
import { API } from "../../../logit-frontend/tests/cuj/support/journey";
import { clientSignsIn, coachedClient, createCoach, sendProgram } from "../../../logit-frontend/tests/cuj/support/coach";
import { closeTour } from "../../../logit-frontend/tests/cuj/support/lifter";

test("J17 a lighter block from the coach", async ({ journey }) => {
  const { page, step, tap } = journey;
  const coach = await createCoach("Pat Coach");
  const ava = await coachedClient(coach, "Ava Client");
  await sendProgram(coach, ava.username);
  const me = await (await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${ava.token}` } })).json() as { id: string };

  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username or email" }).fill(coach.username);
  await tap(page.getByRole("button", { name: "Continue" }));
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto(`/clients/${me.id}?tab=training`);
  const blocks = page.getByRole("region", { name: "Lighter for a while" });
  await expect(blocks).toContainText("None.");
  await step("training tab");

  await tap(blocks.getByRole("button", { name: "Keep lifts lighter for a while" }));
  const form = page.getByRole("dialog", { name: "Lighter for a while" });
  await tap(form.getByRole("textbox", { name: "Note" }));
  await form.getByRole("textbox", { name: "Note" }).fill("Left shoulder");
  await tap(form.getByRole("combobox", { name: "Add a lift" }));
  await page.keyboard.type("Bench Press");
  await tap(page.getByRole("option", { name: /^Bench Press/ }).first());
  await tap(form.getByRole("radio", { name: "70%" }));
  await step("the block");
  await tap(form.getByRole("button", { name: "Tag it" }));
  await expect(blocks).toContainText("Left shoulder");
  await expect(blocks).toContainText("Bench Press at 70%");
  await expect(blocks).toContainText("Set by you");
  await step("tagged");

  // Ava's phone: Home says it's on and who set it; the coach's bench is at 70%; she can look, not change.
  journey.allowFailures("/sync/");
  const phone = await journey.phone("Ava");
  await clientSignsIn(phone, ava.username);
  await closeTour(phone);
  await expect(phone.page.getByText("Left shoulder · 1 lift at 70%")).toBeVisible({ timeout: 15_000 });
  await expect(phone.page.getByText(/From your coach, Pat Coach/)).toBeVisible();
  await phone.step("home");
  await phone.tap(phone.page.getByRole("button", { name: "View" }));
  const sheet = phone.page.getByRole("dialog", { name: "Left shoulder" });
  await expect(sheet).toContainText("Ask them to change or end it");
  await expect(sheet.getByRole("button", { name: "I'm back" })).toHaveCount(0);
  await phone.step("the block on the phone");
});
