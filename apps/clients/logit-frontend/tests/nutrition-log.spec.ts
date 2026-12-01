import { test, expect, type Page } from "@playwright/test";

// ── Test data factories ───────────────────────────────────────────────────────

function makeFoodRef(id: string, patch: object = {}) {
  return {
    id,
    source: "custom",
    name: "Greek yoghurt",
    per100g: { kcal: 100, proteinG: 10, carbsG: 4, fatG: 4 },
    servings: [{ id: "g", label: "100 g", grams: 100 }],
    ...patch,
  };
}

function makeFavorite(id: string, patch: object = {}) {
  const now = Date.now();
  const food = makeFoodRef(id, patch);
  return { food, createdAtMs: now, updatedAtMs: now };
}

function makeCustomFood(id: string, patch: object = {}) {
  const now = Date.now();
  const food = makeFoodRef(id, patch);
  return { food, createdAtMs: now, updatedAtMs: now };
}

// ── Seed helper ────────────────────────────────────────────────────────────────

type SeedOpts = {
  favorites?: Record<string, object>;
  customFoods?: Record<string, object>;
  days?: Record<string, object>;
};

async function seedNutrition(page: Page, opts: SeedOpts = {}) {
  // The log opens on the meal for the time of day; these tests add to Breakfast, so it's
  // always morning for them (they used to fail every evening).
  await page.clock.setFixedTime(new Date("2026-03-10T08:30:00"));
  await page.addInitScript(
    ({ favorites, customFoods, days }) => {
      localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
      localStorage.setItem(
        "logit:tours:v1",
        JSON.stringify({ home: true, session: true, splits: true }),
      );
      if (favorites) localStorage.setItem("logit:favoriteFoods:v1", JSON.stringify(favorites));
      if (customFoods) localStorage.setItem("logit:customFoods:v1", JSON.stringify(customFoods));
      if (days) localStorage.setItem("logit:nutritionDays:v1", JSON.stringify(days));
    },
    { favorites: opts.favorites, customFoods: opts.customFoods, days: opts.days },
  );
}

async function goToLog(page: Page, qs = "?meal=breakfast&date=2026-01-01") {
  await page.goto(`/nutrition/log${qs}`);
  await page.waitForLoadState("networkidle");
}

/** Navigate in-app (via /nutrition's Breakfast "Add" link) rather than a direct goto, so
 * back()'s history.back() has a real previous page to return to — matching how afterAdd()
 * is actually reached, and avoiding a jump to about:blank. Returns today's dateIso, since
 * /nutrition always opens on today with no ?date= override. */
async function goToLogViaNutritionPage(page: Page): Promise<string> {
  await page.goto("/nutrition");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("meal-breakfast").getByRole("link", { name: "Add food" }).click();
  await page.waitForURL(/\/nutrition\/log\?meal=breakfast&date=(.+)/);
  await page.waitForLoadState("networkidle");
  return new URL(page.url()).searchParams.get("date")!;
}

// ── Add to meal ───────────────────────────────────────────────────────────────

test.describe("nutrition log — add to meal", () => {
  test("shows 'Nothing logged yet.' on Recent with no diary history", async ({ page }) => {
    await seedNutrition(page);
    await goToLog(page);

    await expect(page.getByText("Nothing logged yet.")).toBeVisible();
  });

  test("header shows 'Add to' the given meal, not the Foods browse title", async ({ page }) => {
    await seedNutrition(page);
    await goToLog(page, "?meal=lunch&date=2026-01-01");

    await expect(page.getByText("Add to")).toBeVisible();
    await expect(page.getByText("lunch")).toBeVisible();
  });

  test("Quick add logs an item, then Done returns to the diary", async ({ page }) => {
    await seedNutrition(page);
    const dateIso = await goToLogViaNutritionPage(page);

    await page.getByRole("button", { name: "Quick add" }).click();
    await page.getByLabel(/What was it/).fill("Protein shake");
    await page.getByLabel("kcal", { exact: true }).fill("200");
    await page.getByLabel("Protein", { exact: true }).fill("30");
    await page.getByLabel("Carbs", { exact: true }).fill("10");
    await page.getByLabel("Fat", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Add to Breakfast" }).click();

    // A running tally while adding several things; Done goes back.
    await expect(page.getByText("1 added to Breakfast")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await page.waitForURL(/\/nutrition$/);

    const raw = await page.evaluate(() => localStorage.getItem("logit:nutritionDays:v1"));
    const days = JSON.parse(raw ?? "{}");
    const day = days[`nday_${dateIso}`];
    expect(day).toBeTruthy();
    expect(day.items).toHaveLength(1);
    expect(day.items[0]).toMatchObject({
      name: "Protein shake",
      meal: "breakfast",
      computed: { kcal: 200, proteinG: 30, carbsG: 10, fatG: 2 },
    });
  });
});

// ── Favourites ────────────────────────────────────────────────────────────────

test.describe("nutrition log — time eaten", () => {
  test("starts at now; a changed time is saved and shown in the day", async ({ page }) => {
    await seedNutrition(page);
    const dateIso = await goToLogViaNutritionPage(page);

    await page.getByRole("button", { name: "Quick add", exact: true }).click();
    await page.getByLabel("kcal", { exact: true }).fill("200");
    await expect(page.getByText("Now", { exact: true })).toBeVisible();
    await page.getByRole("spinbutton").nth(0).click();
    await page.keyboard.type("19");
    await page.getByRole("spinbutton").nth(1).click();
    await page.keyboard.type("02");
    await expect(page.getByRole("button", { name: "Use now" })).toBeVisible();
    await page.getByRole("button", { name: "Add to Breakfast" }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await page.waitForURL(/\/nutrition$/);

    const at = await page.evaluate((iso) => {
      const days = JSON.parse(localStorage.getItem("logit:nutritionDays:v1") ?? "{}");
      const d = new Date(days[`nday_${iso}`].items[0].loggedAtMs);
      return `${d.getHours()}:${d.getMinutes()}`;
    }, dateIso);
    expect(at).toBe("19:2");
    // Under its name ("Quick add"), a quick add shows only its time: not "Quick add · 19:02" again.
    await expect(page.getByText("19:02", { exact: true })).toBeVisible();
  });

  test("an earlier day starts with no time", async ({ page }) => {
    await seedNutrition(page);
    await goToLog(page);
    await page.getByRole("button", { name: "Quick add", exact: true }).click();
    await expect(page.getByRole("button", { name: "Add a time" })).toBeVisible();
  });
});

test.describe("nutrition log — favourites", () => {
  test("shows the empty-favourites hint with none saved", async ({ page }) => {
    await seedNutrition(page);
    await goToLog(page);

    await page.getByRole("tab", { name: "Favourites" }).click();
    await expect(page.getByText("Tap the star on any food to keep it here.")).toBeVisible();
  });

  test("selecting a favourite shows the macro preview scaled to the portion", async ({ page }) => {
    await seedNutrition(page, {
      favorites: { fav_food1: makeFavorite("food1", { name: "Greek yoghurt" }) },
    });
    await goToLog(page);

    await page.getByRole("tab", { name: "Favourites" }).click();
    await page.getByText("Greek yoghurt").click();

    // The amount sheet opens on 100 g (the food has no named serving).
    await expect(page.getByTestId("amount-input")).toHaveValue("100");
    await expect(page.getByTestId("adds-kcal")).toHaveText("100");
    await page.getByTestId("amount-input").fill("150");
    await expect(page.getByTestId("adds-kcal")).toHaveText("150");
  });

  test("adding a selected favourite logs it to the diary", async ({ page }) => {
    await seedNutrition(page, {
      favorites: { fav_food1: makeFavorite("food1", { name: "Greek yoghurt" }) },
    });
    const dateIso = await goToLogViaNutritionPage(page);

    await page.getByRole("tab", { name: "Favourites" }).click();
    await page.getByText("Greek yoghurt").click();
    await page.getByRole("button", { name: "Add to Breakfast" }).click();
    await page.getByRole("button", { name: "Done" }).click();

    await page.waitForURL(/\/nutrition$/);

    const raw = await page.evaluate(() => localStorage.getItem("logit:nutritionDays:v1"));
    const days = JSON.parse(raw ?? "{}");
    const day = days[`nday_${dateIso}`];
    expect(day.items[0]).toMatchObject({ name: "Greek yoghurt", sourceId: "food1" });
  });
});

// ── Custom foods ──────────────────────────────────────────────────────────────

test.describe("nutrition log — custom foods", () => {
  test("lists a seeded custom food", async ({ page }) => {
    await seedNutrition(page, {
      customFoods: { food2: makeCustomFood("food2", { name: "Homemade granola" }) },
    });
    await goToLog(page);

    await page.getByRole("tab", { name: "My foods" }).click();
    await expect(page.getByText("Homemade granola")).toBeVisible();
  });
});

// ── Sheets close with a swipe ─────────────────────────────────────────────────

test.describe("nutrition log — amount sheet swipe", () => {
  async function openSheet(page: Page) {
    await seedNutrition(page, {
      favorites: { fav_food1: makeFavorite("food1", { name: "Greek yoghurt" }) },
    });
    await goToLog(page);
    await page.getByRole("tab", { name: "Favourites" }).click();
    await page.getByText("Greek yoghurt").click();
    await expect(page.getByRole("dialog", { name: "Greek yoghurt" })).toBeVisible();
    await page.waitForTimeout(400); // let it finish sliding up
  }

  async function swipe(page: Page, fromY: number, toY: number, steps = 10, msPerStep = 16) {
    const cdp = await page.context().newCDPSession(page);
    const x = 180;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: fromY + ((toY - fromY) * i) / steps }],
      });
      await page.waitForTimeout(msPerStep);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  test("a long pull down closes it", async ({ page }) => {
    await openSheet(page);
    const box = (await page.getByRole("dialog", { name: "Greek yoghurt" }).boundingBox())!;
    await swipe(page, box.y + 40, box.y + 340, 15, 30);
    await expect(page.getByRole("dialog", { name: "Greek yoghurt" })).toHaveCount(0);
  });

  test("a short pull springs back", async ({ page }) => {
    await openSheet(page);
    const sheet = page.getByRole("dialog", { name: "Greek yoghurt" });
    const box = (await sheet.boundingBox())!;
    await swipe(page, box.y + 40, box.y + 90, 10, 40);
    await page.waitForTimeout(400);
    await expect(sheet).toBeVisible();
    expect((await sheet.boundingBox())!.y).toBeCloseTo(box.y, 0);
  });
});
