// J5: the usual machine is taken, and a week at another gym (docs/quality-plan.md; flow F2.1). An experienced
// lifter (their Strong history imported) sets up their machines as they meet them, switches machine halfway
// through an exercise, then trains at a hotel gym. Weights must fit whichever machine is in use, and the lift
// stays one history.
import { test, expect } from "./support/journey";
import { at, closeTour, doWorkout, throughPlan } from "./support/lifter";
import { onboardWithStrongImport } from "./support/onboarding";
import type { Locator, Page } from "@playwright/test";

type J = { page: Page; tap: (l: Locator) => Promise<void> };

/** "Add a machine": a pin-in-a-stack machine, as printed on its plates. */
async function stackMachine({ page, tap }: J, name: string, stack: { from: number; by: number; to: number }) {
  const sheet = page.getByRole("dialog", { name: "Add a machine" });
  await tap(sheet.getByRole("textbox", { name: "What is it?" }));
  await sheet.getByRole("textbox", { name: "What is it?" }).fill(name);
  await tap(sheet.getByRole("button", { name: /^A pin in a weight stack/ }));
  for (const [field, v] of [["Starts at", stack.from], ["Goes up by", stack.by], ["Up to", stack.to]] as const) {
    const box = sheet.getByRole("spinbutton", { name: field });
    if ((await box.inputValue()) === String(v)) continue;
    await tap(box);
    await box.fill(String(v));
  }
  await tap(sheet.getByRole("button", { name: "Save machine" }));
  await expect(sheet).toBeHidden();
}

/** The weights on an exercise's sets not done yet, read from the set rows under its name. */
async function plannedWeights(page: Page, exercise: string) {
  return page.evaluate((name) => {
    const heads = [...document.querySelectorAll('button[aria-label$=" — open details"]')];
    const i = heads.findIndex((h) => h.getAttribute("aria-label") === `${name} — open details`);
    const after = (el: Element) => !!(heads[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    const beforeNext = (el: Element) => !heads[i + 1] || !!(heads[i + 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
    return [...document.querySelectorAll('[data-no-tab-swipe][role="group"]')]
      .filter((r) => after(r) && beforeNext(r) && r.querySelector('[aria-label="Mark complete"]'))
      .map((r) => {
        const w = r.querySelector('[aria-label*=" weight"]');
        const v = w instanceof HTMLInputElement ? w.value || w.placeholder : /weight: ([\d.]+)/.exec(w?.getAttribute("aria-label") ?? "")?.[1];
        return Number(v);
      });
  }, exercise);
}

test("J5 machine taken and another gym", async ({ journey }) => {
  const { page, step, tap } = journey;
  journey.noAccount();
  await at(page, "2026-11-29T18:00:00");
  await onboardWithStrongImport(journey);
  await tap(page.getByRole("button", { name: "I'll start later" }));

  // Monday, Push at their usual gym: the cable station gets set up the first time they meet it.
  await at(page, "2026-11-30T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Push/ }));
  await throughPlan(journey);
  await expect(page).toHaveURL(/\/session\/current/);
  await closeTour(journey);
  await tap(page.getByRole("button", { name: "Expand exercise" }).nth(1));
  await step("push, before the machine");
  await tap(page.getByRole("button", { name: "Add the machine you use" }));
  await stackMachine(journey, "Cable station", { from: 5, by: 5, to: 100 });
  await expect(page.getByRole("button", { name: "Machine: Cable station at My gym. Change" })).toBeVisible();
  // The plan fits the stack: 5 kg steps.
  for (const w of await plannedWeights(page, "Tricep Pushdown")) expect(w % 5, `Tricep Pushdown planned ${w} kg on a 5 kg stack`).toBe(0);
  await step("cable station set up");
  await tap(page.getByRole("button", { name: "Got it" }));
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Wednesday, Legs.
  await at(page, "2026-12-02T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Legs/ }));
  await throughPlan(journey);
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Friday, Pull: the lat pulldown is set up, one set done, then someone takes it. The one next to it has
  // 4.5 kg steps: the sets left move onto it.
  await at(page, "2026-12-04T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Pull/ }));
  await throughPlan(journey);
  await expect(page).toHaveURL(/\/session\/current/);
  // Deadlift and row first, as planned, until the lat pulldown is up.
  for (let i = 0; i < 12 && !(await page.getByRole("button", { name: "Add the machine you use" }).isVisible()); i++) {
    await closeTour(journey, 0);
    const tick = page.getByRole("button", { name: "Mark complete" }).first();
    if (!(await tick.isVisible())) {
      await tap(page.getByRole("button", { name: "Expand exercise" }).first());
      continue;
    }
    await tap(tick);
    const effort = page.getByRole("group", { name: /how many more could you have done/ }).last();
    if (await effort.isVisible().catch(() => false)) await page.waitForTimeout(450), await tap(effort.getByRole("button").filter({ hasText: /^2$/ }));
  }
  const planned = await plannedWeights(page, "Lat Pulldown");
  await tap(page.getByRole("button", { name: "Add the machine you use" }));
  await stackMachine(journey, "Lat pulldown", { from: 5, by: 5, to: 120 });
  // 5 kg steps: whatever was planned already fits.
  expect(await plannedWeights(page, "Lat Pulldown")).toEqual(planned);
  await tap(page.getByRole("button", { name: "Mark complete" }).first());
  const effort = page.getByRole("group", { name: /how many more could you have done/ }).last();
  if (await effort.isVisible().catch(() => false)) await page.waitForTimeout(450), await tap(effort.getByRole("button").filter({ hasText: /^2$/ }));
  await step("lat pulldown, one set done");

  await tap(page.getByRole("button", { name: "Machine: Lat pulldown at My gym. Change" }));
  await step("which machine");
  await tap(page.getByRole("button", { name: "Add a machine at My gym" }));
  await stackMachine(journey, "Lat pulldown 2", { from: 4.5, by: 4.5, to: 99 });
  await expect(page.getByRole("button", { name: "Machine: Lat pulldown 2 at My gym. Change" })).toBeVisible();
  // The two sets left are on the 4.5 kg stack, at the setting nearest the plan.
  const near = Math.round(planned[1] / 4.5) * 4.5;
  expect(await plannedWeights(page, "Lat Pulldown")).toEqual([near, near]);
  await step("moved to the other machine");
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Sunday: next week is at a hotel. They add it as a place.
  await at(page, "2026-12-06T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("link", { name: "More", exact: true }).or(page.getByRole("button", { name: "More", exact: true })).first());
  await tap(page.getByRole("link", { name: /^Settings/ }).or(page.getByRole("button", { name: /^Settings/ })).first());
  await tap(page.getByRole("link", { name: /^Places/ }).or(page.getByRole("button", { name: /^Places/ })).first());
  await tap(page.getByRole("button", { name: "Add a place" }));
  // A second place starts as "Home": a hotel's gym is a gym.
  await tap(page.getByRole("group", { name: "Kind of place" }).getByRole("button", { name: "A gym" }));
  await tap(page.getByRole("textbox", { name: "Name" }));
  await page.getByRole("textbox", { name: "Name" }).fill("Hotel gym");
  await step("add a place");
  await tap(page.getByRole("button", { name: "Make it" }));
  await step("hotel gym");

  // Monday at the hotel: asked where they are, and the hotel's cable stack goes up in 7s.
  await at(page, "2026-12-07T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Push/ }));
  await throughPlan(journey);
  const where = page.getByRole("dialog", { name: "Where are you today?" });
  await expect(where).toBeVisible();
  await step("where are you today");
  await tap(where.getByRole("radio", { name: /Hotel gym/ }));
  await tap(where.getByRole("button", { name: /^(Start|Done|Here)/ }).first());
  await closeTour(journey);
  await tap(page.getByRole("button", { name: "Expand exercise" }).nth(1));
  await tap(page.getByRole("button", { name: "Add the machine you use" }));
  await stackMachine(journey, "Cable", { from: 7, by: 7, to: 98 });
  await expect(page.getByRole("button", { name: "Machine: Cable at Hotel gym. Change" })).toBeVisible();
  for (const w of await plannedWeights(page, "Tricep Pushdown")) expect(w % 7, `Tricep Pushdown planned ${w} kg on a 7 kg stack`).toBe(0);
  await step("hotel cable");
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Wednesday, Legs at the usual gym (skipped, it would move to Friday and push Pull out: agent round A2).
  await at(page, "2026-12-09T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Legs/ }));
  await throughPlan(journey);
  const whereWed = page.getByRole("dialog", { name: "Where are you today?" });
  if (await whereWed.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
    await tap(whereWed.getByRole("radio", { name: /My gym/ }));
    await tap(whereWed.getByRole("button", { name: /^(Start|Done|Here)/ }).first());
  }
  await closeTour(journey);
  await doWorkout(journey, { effort: "2" });
  await tap(page.getByRole("button", { name: "Save workout" }));
  await page.waitForURL((u) => !u.pathname.startsWith("/session"));

  // Back at the usual gym on Friday: the lat pulldown is still one history.
  await at(page, "2026-12-11T18:00:00");
  await page.goto("/");
  await closeTour(journey);
  await tap(page.getByRole("button", { name: /^Start Pull/ }));
  await throughPlan(journey);
  const where2 = page.getByRole("dialog", { name: "Where are you today?" });
  if (await where2.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
    await tap(where2.getByRole("radio", { name: /My gym/ }));
    await tap(where2.getByRole("button", { name: /^(Start|Done|Here)/ }).first());
  }
  await closeTour(journey);
  await tap(page.getByRole("button", { name: "Expand exercise" }).last());
  // One history: last time is last Friday's sets, on whichever machine they were done.
  await expect(page.getByRole("button", { name: /^Lat Pulldown — open details/ })).toContainText(/55 × 10 · 54 × 10/);
  // The other machine was for that day only (Martin, 2026-11-30): back on the usual one, in its 5 kg steps.
  await expect(page.getByRole("button", { name: "Machine: Lat pulldown at My gym. Change" })).toBeVisible();
  for (const w of await plannedWeights(page, "Lat Pulldown")) expect(w % 5, `Lat Pulldown planned ${w} kg on the usual 5 kg stack`).toBe(0);
  await step("back at my gym");
});
