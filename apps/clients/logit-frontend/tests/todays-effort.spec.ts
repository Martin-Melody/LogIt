/**
 * Today's effort (mock-up "How hard was that?", boards 3 and 8, 3 Dec): the preview sets this workout's
 * weights at 90% (rounded down, the plan struck through), the workout starts with them, and the ⋮ menu
 * puts the sets not done yet back to the plan.
 */
import { test, expect, type Page } from "@playwright/test";

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00"));
  await page.addInitScript(() => {
    const now = Date.now();
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true }));
    const set = (id: string, weight: number, reps: number, i: number) => ({ id, setType: "normal", weight, reps, orderIndex: i, completed: true });
    localStorage.setItem("logit:sessions:v1", JSON.stringify([{
      id: "s-last", startedAtMs: now - 7 * 86_400_000, endedAtMs: now - 7 * 86_400_000 + 3_600_000,
      blocks: [{ id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Barbell Row", exerciseId: "core_barbell_row", sets: [set("a", 80, 8, 0), set("b", 80, 7, 1), set("c", 75, 8, 2)] } }],
    }]));
    const day = { id: "d-back", orderIndex: 0, name: "Back", weekday: 3, blocks: [
      { type: "strength", id: "p-row", orderIndex: 0, exerciseName: "Barbell Row", exerciseId: "core_barbell_row", targets: { sets: 3 } },
    ] };
    localStorage.setItem("logit:splits:v1", JSON.stringify([{ id: "split-b", name: "Back plan", archived: false, createdAtMs: now, updatedAtMs: now, schedule: "weekdays", days: [day] }]));
    localStorage.setItem("logit:activeSplitId:v1", JSON.stringify("split-b"));
  });
}

const planned = (page: Page) => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem("logit:draft:v1")!);
  return d.blocks[0].data.sets.filter((s: { setType: string }) => s.setType !== "warmup").map((s: { weight: number }) => s.weight);
});

test("90% in the preview starts the workout lighter, and the workout menu puts it back", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See every set of Back" }).click();
  const sheet = page.getByRole("dialog", { name: /Wednesday/ });
  const row = sheet.getByRole("region", { name: "Barbell Row" });
  await expect(row).toContainText("82.5 kg × 6");

  await sheet.getByRole("radiogroup", { name: "Today's effort" }).getByRole("radio", { name: "90%" }).click();
  await expect(row).toContainText("72.5 kg × 6");
  await expect(sheet).toContainText("90% of planned weights");
  await page.screenshot({ path: "test-results/effort-preview.png" });
  await expect(page.getByRole("button", { name: "See every set of Back" })).toContainText("72.5 kg × 6 / 6 / 6");
  await sheet.getByRole("button", { name: "Start Back" }).click();
  await page.getByRole("button", { name: /^Start/ }).last().click({ timeout: 2000 }).catch(() => {});

  await expect(page).toHaveURL(/\/session\/current/);
  await expect.poll(() => planned(page)).toEqual([72.5, 72.5, 72.5]);
  await expect(page.getByTestId("reason-line").first()).toContainText("90% today");
  await expect(page.getByTestId("reason-line").first()).toContainText("Planned 82.5 kg");

  await page.getByRole("button", { name: "Workout options" }).click();
  await expect(page.getByRole("button", { name: /Today's effort/ })).toContainText("90%");
  await page.getByRole("button", { name: /Today's effort/ }).click();
  const effort = page.getByRole("dialog", { name: "Today's effort" });
  await expect(effort.getByRole("radio", { name: "90%" })).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: "test-results/effort-in-workout.png" });
  await effort.getByRole("radio", { name: "100%" }).click();
  await expect.poll(() => planned(page)).toEqual([82.5, 82.5, 82.5]);
  await expect(effort).toContainText("As planned");
});
