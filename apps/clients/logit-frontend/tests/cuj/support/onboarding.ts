// Onboarding paths shared by the lifter journeys.
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";

type J = { page: Page; tap: (l: Locator) => Promise<void>; step: (name: string) => Promise<void> };

/** Six weeks of Push / Legs / Pull exported from Strong (generated, numbers known: see the journeys). */
export const STRONG_SIX_WEEKS = path.resolve("tests/cuj/fixtures/strong-6-weeks.csv");
/** The same six weeks from an lb lifter: every weight converted and rounded to 5 lb. */
export const STRONG_SIX_WEEKS_LB = path.resolve("tests/cuj/fixtures/strong-6-weeks-lb.csv");

/** An experienced lifter brings their Strong history in during onboarding and keeps the split found in it. */
export async function onboardWithStrongImport(j: J, unit: "kg" | "lb" = "kg") {
  const { page, tap, step } = j;
  await page.goto("/");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: /^Get stronger/ }));
  await tap(page.getByRole("button", { name: /^2\+ years/ }));
  await tap(page.getByRole("button", { name: /^Import my history/ }));
  await step("bring your history");

  const chooser = page.waitForEvent("filechooser");
  await tap(page.getByRole("button", { name: "Choose the file" }));
  await (await chooser).setFiles(unit === "lb" ? STRONG_SIX_WEEKS_LB : STRONG_SIX_WEEKS);
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await expect(page.getByText("18 · 19 Oct 2026 to 27 Nov 2026")).toBeVisible();
  await step("does this look right");
  // Strong doesn't say kg or lb.
  await tap(page.getByRole("group", { name: "Weight unit" }).getByRole("button", { name: unit }));
  await tap(page.getByRole("button", { name: "Import 18 workouts" }));

  await expect(page.getByRole("heading", { name: "18 workouts, all here" })).toBeVisible();
  // Epley on the last week's top sets: 72.5×5, 105×5, 125×5 (lb: 160×5, 230×5, 275×5).
  await expect(page.getByText(unit === "lb" ? "776 lb" : "353 kg")).toBeVisible();
  await expect(page.getByText("3 days a week: Push, Legs, Pull")).toBeVisible();
  await step("your history");
  await tap(page.getByRole("button", { name: "Keep it" }));

  // B32: experienced lifters are asked about blocks; Skip is "Not now".
  await expect(page.getByRole("heading", { name: "Train in blocks?" })).toBeVisible();
  await step("train in blocks");
  await tap(page.getByRole("button", { name: "Skip" }));

  await expect(page.getByRole("heading", { name: "Train your way" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^LogIt Adaptive/ })).toHaveAttribute("aria-pressed", "true");
  await step("train your way");
}
