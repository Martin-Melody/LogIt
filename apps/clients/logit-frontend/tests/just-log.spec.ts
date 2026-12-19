import { test, expect } from "@playwright/test";

// "Just log my workouts": a notebook with no plan and nothing suggested (canvas JL1–JL5).
test("just log: welcome to a saved workout, then planning on", async ({ page }) => {
  // Cleared once, not on every page load.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("jl-cleared")) return;
    localStorage.clear();
    sessionStorage.setItem("jl-cleared", "1");
  });
  await page.goto("/onboarding");
  await page.waitForLoadState("networkidle");

  // Welcome: a second way in, no questions after it.
  await expect(page.getByText("No plan and no suggested weights.")).toBeVisible();
  await page.getByRole("button", { name: "Just log my workouts" }).click();

  // Home: ready when you are, nothing about a plan, no tour.
  await expect(page).toHaveURL((u) => u.pathname === "/");
  await expect(page.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await expect(page.getByText("Add exercises as you go. LogIt keeps what you did.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Log a past workout" })).toBeVisible();
  await expect(page.getByText("Progression")).toHaveCount(0);
  await expect(page.locator("[role=dialog]")).toHaveCount(0);

  // A workout: empty boxes, nothing suggested.
  await page.getByRole("button", { name: "Start a workout" }).click();
  await expect(page).toHaveURL(/\/session\/current/);
  await page.getByRole("button", { name: "Add exercise" }).first().click();
  await page.getByRole("searchbox", { name: "Search" }).fill("Deadlift");
  await page.getByRole("dialog").getByText("Deadlift", { exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add 1" }).click();
  await page.getByRole("button", { name: "Add first set" }).click();
  await expect(page.getByTestId("set-weight").first()).toHaveValue("");
  await expect(page.getByTestId("set-weight").first()).toHaveAttribute("placeholder", "");
  await expect(page.getByTestId("set-reps").first()).toHaveValue("");
  await expect(page.getByText("First time: start light")).toHaveCount(0);

  await page.getByTestId("set-weight").first().fill("100");
  await page.getByTestId("set-reps").first().fill("5");
  await page.getByRole("button", { name: "Add a set" }).click();
  await expect(page.getByTestId("set-weight").nth(1)).toHaveValue("");
  await expect(page.getByTestId("set-reps").nth(1)).toHaveValue("");
  await page.getByTestId("set-weight").nth(1).fill("120");
  await page.getByTestId("set-reps").nth(1).fill("5");

  // Two sets ticked: no "Reps left?", nothing moved.
  await page.getByRole("button", { name: "Mark complete" }).first().click();
  await page.getByRole("button", { name: "Mark complete" }).first().click();
  await expect(page.getByText("Reps left?")).toHaveCount(0);

  // Finish: what you did, nothing about next time.
  await page.getByRole("button", { name: "Finish" }).first().click();
  await expect(page.getByRole("heading", { name: "Workout done" })).toBeVisible();
  await expect(page.getByText("What you did")).toBeVisible();
  await expect(page.getByText("Next time")).toHaveCount(0);
  await page.getByRole("button", { name: "Save workout" }).click();

  // Straight home, listed under Recent sessions.
  await expect(page).toHaveURL((u) => u.pathname === "/");
  await expect(page.getByText("Recent sessions")).toBeVisible();
  await expect(page.getByText("This month")).toBeVisible();
  await expect(page.getByText("1 workout · 1 exercise")).toBeVisible();

  // Settings › Training: turn planning on; Home is the normal layout again.
  await page.goto("/settings/training");
  await page.getByRole("switch", { name: "Plan my weights" }).click();
  await expect(page.getByRole("switch", { name: "Plan my weights" })).toBeChecked();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ready when you are" })).toHaveCount(0);
});
