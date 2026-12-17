/**
 * Settings › Workout › Ask how hard a set was: Every set / Last set / Off (mock-up "How hard was that?",
 * 3 Dec). Last set is the default: the first set of a lift you've done before asks nothing; Every set asks.
 */
import { test, expect, type Page } from "@playwright/test";

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00"));
  await page.addInitScript(() => {
    const now = Date.now();
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true }));
    const set = (id: string, i: number) => ({ id, setType: "normal", weight: 80, reps: 8, orderIndex: i, completed: true });
    localStorage.setItem("logit:sessions:v1", JSON.stringify([{
      id: "s-last", startedAtMs: now - 7 * 86_400_000, endedAtMs: now - 7 * 86_400_000 + 3_600_000,
      blocks: [{ id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Barbell Row", exerciseId: "core_barbell_row", sets: [set("a", 0), set("b", 1), set("c", 2)] } }],
    }]));
    const day = { id: "d-back", orderIndex: 0, name: "Back", weekday: 3, blocks: [
      { type: "strength", id: "p-row", orderIndex: 0, exerciseName: "Barbell Row", exerciseId: "core_barbell_row", targets: { sets: 3 } },
    ] };
    localStorage.setItem("logit:splits:v1", JSON.stringify([{ id: "split-b", name: "Back plan", archived: false, createdAtMs: now, updatedAtMs: now, schedule: "weekdays", days: [day] }]));
    localStorage.setItem("logit:activeSplitId:v1", JSON.stringify("split-b"));
  });
}

async function firstSet(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start Back" }).click();
  // Today's plan first (Martin, 2026-12-08).
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page).toHaveURL(/\/session\/current/);
  await page.getByRole("button", { name: "Mark complete" }).first().click();
}

test("last set by default; Every set asks after the first set too", async ({ page }) => {
  await seed(page);
  await firstSet(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId("effort-prompt")).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem("logit:draft:v1"));

  await page.goto("/settings/workout");
  const ask = page.getByRole("radiogroup", { name: "Ask how hard a set was" });
  await expect(ask.getByRole("radio", { name: "Last set" })).toHaveAttribute("aria-checked", "true");
  await ask.getByRole("radio", { name: "Every set" }).click();
  await expect(page.getByText("Asks after every working set.")).toBeVisible();
  await page.screenshot({ path: "test-results/effort-setting.png" });

  await firstSet(page);
  await expect(page.getByTestId("effort-prompt")).toBeVisible();
});

test("the question opens inside the ticked set, the next set stays put, and it folds into a tag you can change", async ({ page }) => {
  // Round 30 board E1: it slid in where the next tick was and three testers answered "0" by mistake.
  await seed(page);
  await page.addInitScript(() => localStorage.setItem("logit:profile:v1", JSON.stringify({ askEffort: "every" })));
  await page.goto("/");
  await page.getByRole("button", { name: "Start Back" }).click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page).toHaveURL(/\/session\/current/);
  const ticks = page.getByRole("button", { name: "Mark complete" });
  await ticks.first().click();
  const ask = page.getByTestId("effort-prompt");
  await expect(ask).toBeVisible();
  const next = ticks.first();
  const y = async () => (await next.boundingBox())!.y;
  await page.waitForTimeout(700); // the opening has settled (and the question ignores taps in its first 400 ms)
  // This short workout can't scroll, so the tick may move down; no answer may sit in the tick's column either way.
  const tick = (await next.boundingBox())!;
  const zero = (await ask.getByRole("button", { name: "Nothing left" }).boundingBox())!;
  expect(zero.x + zero.width).toBeLessThanOrEqual(tick.x);
  const settled = await y();
  await ask.getByRole("button", { name: "2 left" }).click();
  // Answered, it stays with the answer shown until the next tick: nothing moves under the thumb.
  await expect(ask.getByRole("button", { name: "2 left" })).toHaveAttribute("aria-pressed", "true");
  expect(Math.abs((await y()) - settled)).toBeLessThan(1);

  await next.click();
  await expect(page.getByRole("button", { name: "Set 1: 2 left. Change" })).toBeVisible();
  await expect(ask).toHaveCount(1);
  // The tag opens it again, answer picked, to change it.
  await page.getByRole("button", { name: "Set 1: 2 left. Change" }).click();
  const set1 = page.getByRole("group", { name: /^Set 1, reps left/ });
  await expect(set1.getByRole("button", { name: "2 left" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(450);
  await set1.getByRole("button", { name: "1 left" }).click();
  await page.getByRole("button", { name: "Mark complete" }).first().click();
  await expect(page.getByRole("button", { name: "Set 1: 1 left. Change" })).toBeVisible();
});
