/**
 * The next workout before it starts (mock-up "Preview your next workout", 3 Dec): Home's exercises open
 * every set with last time beside the plan; ⋯ changes an exercise for this workout (Undo) or in the plan
 * too, and starting uses this workout's changes once. Plus the swap sheet offering a swap made the last
 * three times the split planned an exercise.
 */
import { test, expect, type Page } from "@playwright/test";

const DAY = { id: "d-back", orderIndex: 0, name: "Back", weekday: 3, blocks: [
  { type: "strength", id: "p-row", orderIndex: 0, exerciseName: "Barbell Row", exerciseId: "core_barbell_row", targets: { sets: 3 } },
  { type: "strength", id: "p-curl", orderIndex: 1, exerciseName: "Barbell Curl", exerciseId: "core_barbell_curl", targets: { sets: 3 } },
] };

async function seed(page: Page, extra: (now: number) => Record<string, unknown> = () => ({})) {
  // A Wednesday noon: Back is today's workout.
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00"));
  await page.addInitScript(({ day, extraJson }) => {
    const now = Date.now();
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true }));
    const set = (id: string, weight: number, reps: number, i: number) => ({ id, setType: "normal", weight, reps, orderIndex: i, completed: true });
    const rowSession = {
      id: "s-last", startedAtMs: now - 7 * 86_400_000, endedAtMs: now - 7 * 86_400_000 + 3_600_000,
      blocks: [{ id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Barbell Row", exerciseId: "core_barbell_row", sets: [set("a", 80, 8, 0), set("b", 80, 7, 1), set("c", 75, 8, 2)] } }],
    };
    localStorage.setItem("logit:splits:v1", JSON.stringify([{ id: "split-b", name: "Back plan", archived: false, createdAtMs: now, updatedAtMs: now, schedule: "weekdays", days: [day] }]));
    localStorage.setItem("logit:activeSplitId:v1", JSON.stringify("split-b"));
    localStorage.setItem("logit:sessions:v1", JSON.stringify([rowSession]));
    for (const [k, v] of Object.entries(JSON.parse(extraJson))) localStorage.setItem(k, JSON.stringify(v));
  }, { day: DAY, extraJson: JSON.stringify(extra(Date.parse("2026-12-02T12:00:00"))) });
}

const sheet = (page: Page) => page.getByRole("dialog", { name: /Wednesday/ });

test("Home's exercises open every set; changes for this workout undo, and the plan can change too", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "See every set of Back" })).toContainText("82.5 kg × 6 / 6 / 6");
  await page.screenshot({ path: "test-results/home-card.png" });
  await page.getByRole("button", { name: "See every set of Back" }).click();

  const row = sheet(page).getByRole("region", { name: "Barbell Row" });
  await expect(row).toContainText("80 × 8");
  await expect(row).toContainText("75 × 8");
  await expect(sheet(page)).toContainText("2 exercises");
  await page.screenshot({ path: "test-results/preview-sheet.png" });

  // One more set, this workout only, then Undo.
  await row.getByRole("button", { name: "More for Barbell Row" }).click();
  await page.getByRole("button", { name: "One more set" }).click();
  await page.keyboard.press("Escape");
  await expect(row).toContainText("4 sets (the plan has 3), this workout only");
  await page.screenshot({ path: "test-results/preview-changed.png" });
  await row.getByRole("button", { name: "Undo" }).click();
  await expect(row).not.toContainText("this workout only");

  // Taken out for this workout, then back.
  await sheet(page).getByRole("region", { name: "Barbell Curl" }).getByRole("button", { name: "More for Barbell Curl" }).click();
  await page.getByRole("button", { name: "Take out of this workout" }).click();
  await expect(sheet(page)).toContainText("Barbell Curl taken out for this workout");
  await sheet(page).getByRole("button", { name: "Undo" }).click();
  await expect(sheet(page).getByRole("region", { name: "Barbell Curl" })).toBeVisible();

  // Swapped for this workout: the Home card shows it too.
  await row.getByRole("button", { name: "More for Barbell Row" }).click();
  await page.getByRole("button", { name: "Swap for another exercise" }).click();
  await page.getByRole("searchbox", { name: "Search exercises" }).fill("T-Bar Row");
  await page.getByRole("button", { name: /^T-Bar Row/ }).first().click();
  await expect(sheet(page).getByRole("region", { name: "T-Bar Row" })).toContainText("Instead of Barbell Row, this workout only");

  // Curl gets 4 sets in the plan itself.
  await sheet(page).getByRole("region", { name: "Barbell Curl" }).getByRole("button", { name: "More for Barbell Curl" }).click();
  await page.getByRole("button", { name: "Change the plan too" }).click();
  await page.getByRole("button", { name: "One more set" }).click();
  await expect(page.getByText("Back plan: Barbell Curl has 4 sets")).toBeVisible();
  await page.keyboard.press("Escape");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("logit:splits:v1")!)[0].days[0].blocks);
  expect(saved.find((b: { id: string }) => b.id === "p-curl").targets.sets).toBe(4);
  expect(saved.find((b: { id: string }) => b.id === "p-row").exerciseName).toBe("Barbell Row");

  // Starting uses the swap once.
  await sheet(page).getByRole("button", { name: "Start Back" }).click();
  await page.getByRole("button", { name: /^Start/ }).last().click({ timeout: 2000 }).catch(() => {});
  await page.waitForURL(/\/session\/current/);
  await expect(page.getByText("T-Bar Row").first()).toBeVisible();
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("day-changes")).map((k) => localStorage.getItem(k)));
  expect(left.every((v) => !v || v === "[]")).toBe(true);
});

test("the swap sheet offers a swap made the last three times, and can put it in the plan", async ({ page }) => {
  await seed(page, (now) => {
    const past = (n: number) => ({
      id: `s-${n}`, startedAtMs: now - n * 86_400_000, endedAtMs: now - n * 86_400_000 + 3_600_000,
      source: { kind: "split", parentId: "split-b", parentName: "Back plan", dayId: "d-back", dayName: "Back", plan: [{ blockId: `pb${n}`, type: "strength", name: "Barbell Row", exerciseId: "core_barbell_row", sets: [] }] },
      blocks: [{ id: `pb${n}`, type: "strength", orderIndex: 0, data: { exerciseName: "T-Bar Row", exerciseId: "core_t_bar_row", sets: [{ id: `x${n}`, setType: "normal", weight: 60, reps: 7, orderIndex: 0, completed: true }] } }],
    });
    return {
      "logit:sessions:v1": [past(2), past(5), past(9)],
      "logit:draft:v1": {
        id: "now", startedAtMs: now - 60_000,
        source: { kind: "split", parentId: "split-b", parentName: "Back plan", dayId: "d-back", dayName: "Back" },
        blocks: [{ id: "cur", type: "strength", orderIndex: 0, data: { exerciseName: "Barbell Row", exerciseId: "core_barbell_row", sets: [{ id: "c1", setType: "normal", weight: 0, reps: 0, orderIndex: 0 }] } }],
      },
    };
  });
  await page.goto("/session/current");
  await page.getByRole("button", { name: /^More actions for/ }).first().click();
  await page.getByRole("button", { name: "Swap for another exercise" }).click();
  await expect(page.getByText("You've done T-Bar Row instead of Barbell Row the last 3 times.")).toBeVisible();
  await page.screenshot({ path: "test-results/usual-swap.png" });
  await page.getByRole("button", { name: "Put T-Bar Row in the plan" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("logit:splits:v1")!)[0].days[0].blocks[0].exerciseName)).toBe("T-Bar Row");
});

test("a day done on the week strip opens that workout", async ({ page }) => {
  // It opened /sessions/null: the sheet cleared the workout's id as it closed, before the link was read.
  const set = (id: string, i: number) => ({ id, setType: "normal", weight: 80, reps: 8, orderIndex: i, completed: true });
  await seed(page, (now) => ({
    "logit:sessions:v1": [{
      id: "s-today", startedAtMs: now - 2 * 3_600_000, endedAtMs: now - 3_600_000,
      blocks: [{ id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Barbell Row", exerciseId: "core_barbell_row", sets: [set("a", 0), set("b", 1)] } }],
    }],
  }));
  await page.goto("/");
  await page.getByRole("button", { name: /^Wednesday: .*done/ }).click();
  await page.getByRole("button", { name: "Open the workout" }).click();
  await expect(page).toHaveURL(/\/sessions\/s-today$/);
  await expect(page.getByText("Barbell Row").first()).toBeVisible();
  await expect(page.getByText("Session not found.")).toHaveCount(0);
});
