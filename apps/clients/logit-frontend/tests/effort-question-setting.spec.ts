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
