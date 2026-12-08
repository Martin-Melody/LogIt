/**
 * Lighter for a while (mock-up "How hard was that?", boards 5–6, 3 Dec): a training block tag with a %.
 * Home says it's on and plans the lift lighter, the workout starts lighter and says why, a new block can be
 * made from the preview, and "I'm back" ends it.
 */
import { test, expect, type Page } from "@playwright/test";

const NOW = Date.parse("2026-12-02T12:00:00");
async function seed(page: Page, tags: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(({ tags }) => {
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
    localStorage.setItem("logit:progression:trainingBlockTags:v1", JSON.stringify(tags));
  }, { tags });
}

const card = (page: Page) => page.getByRole("button", { name: "See every set of Back" });

test("a block on the row: Home says so, plans 70%, and the workout says why", async ({ page }) => {
  await seed(page, { t1: {
    id: "t1", exerciseId: "core_barbell_row", exerciseName: "Barbell Row", startMs: NOW - 86_400_000, endMs: NOW + 27 * 86_400_000,
    reason: "injury", note: "Left shoulder", createdAtMs: NOW - 86_400_000, loadPct: 70, groupId: "tbg_1",
  } });
  await page.goto("/");
  await expect(page.getByText("Left shoulder · 1 lift at 70%")).toBeVisible();
  await expect(page.getByText("Until 29 Dec")).toBeVisible();
  await expect(card(page)).toContainText("57.5 kg × 6 / 6 / 6");
  await expect(card(page)).toContainText("70%");
  await page.screenshot({ path: "test-results/lighter-home.png" });

  await page.getByRole("button", { name: "Start Back" }).click();
  // Today's plan first (Martin, 2026-12-08).
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page).toHaveURL(/\/session\/current/);
  await expect(page.getByTestId("reason-line").first()).toContainText("70% · Left shoulder");
  await expect(page.getByTestId("reason-line").first()).toContainText("Planned 82.5 kg");
});

test("a new block from the preview, then I'm back", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await card(page).click();
  await page.getByRole("button", { name: "Keep it lighter for a while…" }).click();
  const sheet = page.getByRole("dialog", { name: "Lighter for a while" });
  await expect(sheet.getByRole("radio", { name: "All lifts" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("textbox", { name: "Note" }).fill("Sore back");
  await sheet.getByRole("radio", { name: "80%" }).click();
  await expect(sheet).toContainText("80% to start, up a little each week");
  await page.screenshot({ path: "test-results/lighter-sheet.png" });
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("dialog", { name: /Wednesday/ }).getByRole("button", { name: "Close" }).click();

  await expect(page.getByText("Sore back · every lift at 80%")).toBeVisible();
  await expect(card(page)).toContainText("65 kg × 6 / 6 / 6");

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "I'm back" }).click();
  await expect(page.getByText("Sore back · every lift at 80%")).toHaveCount(0);
  await expect(card(page)).toContainText("82.5 kg × 6 / 6 / 6");
});
