/**
 * The Weight screen (/nutrition/weight) on its own: weigh in (two decimals, kg and lb), change today's,
 * add a missed day, delete with Undo, and the trend's goal line and ranges. localStorage repos, no backend.
 */
import { test, expect, type Page } from "@playwright/test";

const KEY = "logit:weightEntries:v1";
type Entry = { id: string; dateIso: string; weightKg: number; createdAtMs: number; updatedAtMs: number; deletedAtMs?: number };

/** YYYY-MM-DD in the machine's own time zone, `n` days back (the app logs local days). */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Weigh-ins for the last `days` days (not today), drifting down 0.05 kg a day from 85. */
function history(days: number, fromDaysAgo = 1): Record<string, Entry> {
  const out: Record<string, Entry> = {};
  for (let i = fromDaysAgo; i < fromDaysAgo + days; i++) {
    const id = `wt_${i}`;
    out[id] = { id, dateIso: daysAgo(i), weightKg: Math.round((80 + i * 0.05) * 100) / 100, createdAtMs: i, updatedAtMs: i };
  }
  return out;
}

async function open(page: Page, opts: { entries?: Record<string, Entry>; unit?: "kg" | "lbs"; goalKg?: number; profileWeight?: number } = {}) {
  await page.addInitScript(
    ({ entries, unit, goalKg, profileWeight }) => {
      const seed = (k: string, v: unknown) => {
        if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v));
      };
      seed("logit:onboarding:v1", { completed: true, step: 0 });
      seed("logit:tours:v1", { home: true, session: true, splits: true, nutrition: true });
      seed("logit:had_account", "1");
      seed("logit:profile:v1", { name: "Weigh", weight: profileWeight, weightUnit: unit, height: 180, heightUnit: "cm" });
      seed("logit:weightEntries:v1", entries);
      if (goalKg != null) {
        seed("logit:nutritionGoal:v1", {
          sex: "male", activityLevel: "moderate", goalType: "lose", targetRateKgPerWeek: 0.35, targetWeightKg: goalKg,
          proteinGPerKg: 2, fatPct: 0.25, adaptiveEnabled: true, updatedAtMs: 1,
        });
      }
    },
    { entries: opts.entries ?? {}, unit: opts.unit ?? "kg", goalKg: opts.goalKg ?? null, profileWeight: opts.profileWeight ?? null },
  );
  await page.goto("/nutrition/weight");
  await expect(page.getByRole("heading", { name: "Weight", exact: true })).toBeVisible();
}

const stored = (page: Page) => page.evaluate((k) => Object.values(JSON.parse(localStorage.getItem(k) ?? "{}")) as Entry[], KEY);
const live = async (page: Page) => (await stored(page)).filter((e) => !e.deletedAtMs);

test("a two-decimal weigh-in is logged as typed, then changed from Today", async ({ page }) => {
  await open(page, { entries: history(10) });
  const box = page.getByLabel("Weight in kg");
  await expect(box).toHaveValue("80.05"); // yesterday's, as the guess
  await expect(page.getByText("Your last weigh-in, yesterday.")).toBeVisible();

  await box.fill("82.35");
  await page.getByRole("button", { name: "Log 82.35 kg" }).click();
  await expect(page.getByText("Logged 82.35 kg")).toBeVisible();
  // The top folds to today's number, and the history has it.
  await expect(page.getByRole("button", { name: "Change" })).toBeVisible();
  await expect(page.getByLabel("Weight in kg")).toHaveCount(0);
  expect((await live(page)).find((e) => e.dateIso === daysAgo(0))?.weightKg).toBe(82.35);

  await page.waitForTimeout(650); // taps in the first moment after Log are ignored (a second tap on Log's spot)
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Up 0.1 kg" }).click();
  await expect(page.getByRole("dialog").getByLabel("Weight in kg")).toHaveValue("82.45");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await live(page)).filter((e) => e.dateIso === daysAgo(0)).map((e) => e.weightKg)).toEqual([82.45]);
});

test("deleting a weigh-in can be undone", async ({ page }) => {
  await open(page, { entries: history(5) });
  const row = page.getByRole("button", { name: /80\.15 kg/ }); // three days ago
  await row.click();
  await page.getByRole("button", { name: "Delete weigh-in" }).click();
  await expect(page.getByText("Deleted 80.15 kg")).toBeVisible();
  await expect(row).toHaveCount(0);
  expect((await live(page)).some((e) => e.weightKg === 80.15)).toBe(false);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  expect((await live(page)).some((e) => e.weightKg === 80.15)).toBe(true);
});

test("a missed day that already has a weigh-in gets replaced, and Undo puts it back", async ({ page }) => {
  const entries = history(4);
  entries.wt_today = { id: "wt_today", dateIso: daysAgo(0), weightKg: 79.9, createdAtMs: 9, updatedAtMs: 9 };
  await open(page, { entries });

  await page.getByRole("button", { name: "Add a day you missed" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(/already has a weigh-in/)).toBeVisible(); // defaults to yesterday, which has 80.05
  await sheet.getByLabel("Weight in kg").fill("81.2");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^Logged 81\.2 kg for /)).toBeVisible();
  expect((await live(page)).filter((e) => e.dateIso === daysAgo(1)).map((e) => e.weightKg)).toEqual([81.2]);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /80\.05 kg/ })).toBeVisible();
  expect((await live(page)).filter((e) => e.dateIso === daysAgo(1)).map((e) => e.weightKg)).toEqual([80.05]);
});

test("moving a weigh-in onto a day that has one replaces that day's", async ({ page }) => {
  await open(page, { entries: history(3) });
  await page.getByRole("button", { name: /80\.15 kg/ }).click(); // three days ago
  const sheet = page.getByRole("dialog");
  // Type yesterday's date into the date field, one segment at a time in the field's own order.
  const [y, m, d] = daysAgo(1).split("-");
  const order = await sheet.getByRole("spinbutton").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
  const digits = order.map((label) => (/year/i.test(label) ? y : /month/i.test(label) ? m : d)).join("");
  await sheet.getByRole("spinbutton").first().click();
  await page.keyboard.type(digits);
  await expect(sheet.getByText(/already has a weigh-in/)).toBeVisible();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^Saved, in place of 80\.05 kg/)).toBeVisible();
  const left = await live(page);
  expect(left.filter((e) => e.dateIso === daysAgo(1)).map((e) => e.weightKg)).toEqual([80.15]);
  expect(left.some((e) => e.dateIso === daysAgo(3))).toBe(false);
});

test("the trend shows the goal and switches range", async ({ page }) => {
  await open(page, { entries: history(200), goalKg: 75 });
  await expect(page.getByText(/^Goal 75\.0 kg · about \d+ weeks? at this rate$/)).toBeVisible();
  const chart = page.locator("svg[aria-label^='Bodyweight trend']");
  await expect(page.getByRole("button", { name: "3M" })).toHaveAttribute("aria-pressed", "true");
  const threeMonths = await chart.getAttribute("aria-label");
  await page.getByRole("button", { name: "1M" }).click();
  await expect(page.getByRole("button", { name: "1M" })).toHaveAttribute("aria-pressed", "true");
  await expect(chart).not.toHaveAttribute("aria-label", threeMonths!);
  await expect(chart.getByText("Goal")).toBeVisible();
});

test("pounds: typed as two decimals, stored in kg, shown back as typed", async ({ page }) => {
  await open(page, { unit: "lbs", profileWeight: 180 });
  const box = page.getByLabel("Weight in lb");
  await expect(box).toHaveValue("180.0"); // the sign-up weight, as the guess
  await expect(page.getByText("The weight you gave when you signed up.")).toBeVisible();
  await expect(page.getByText("Weigh in on a few mornings")).toBeVisible();

  await box.fill("181.45");
  await page.getByRole("button", { name: "Log 181.45 lb" }).click();
  await expect(page.getByText("Logged 181.45 lb")).toBeVisible();
  await expect(page.getByRole("button", { name: /181\.45 lb/ })).toBeVisible();
  const [e] = await live(page);
  expect(e.weightKg).toBeCloseTo(181.45 / 2.20462262185, 6);
});

test("a typo can't be logged", async ({ page }) => {
  await open(page, { entries: history(2) });
  await page.getByLabel("Weight in kg").fill("8o");
  await expect(page.getByRole("button", { name: "Log", exact: true })).toBeDisabled();
});
