import { test, expect, type Page } from "@playwright/test";

// A plan with two workouts on one weekday (Martin's: Push and Mobility on Monday, 17 Dec 2026). Home's week held one
// workout a day, so the seven were spread over seven days ("Push moved along from Monday" on Sunday), and the block's
// name wrapped onto five lines beside the streak. Checked with a short, an average and a long plan name.
const NOW = new Date("2026-12-17T12:00:00"); // Thursday
const SHOTS = process.env.HOME_SHOTS;

async function seed(page: Page, planName: string, dayNames: [string, string, string], real = false) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(({ planName, dayNames, now, real }) => {
    const [push, back, mobility] = dayNames;
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:progression:config-seeded:v1", "1");
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true, splitDetail: true, splitDay: true }));
    const day = (id: string, name: string, weekday: number, orderIndex: number) => ({
      id, name, weekday, orderIndex,
      blocks: [{ type: "strength", id: `p-${id}`, orderIndex: 0, exerciseName: "Bench Press", exerciseId: "core_bench_press", targets: { sets: 3 } }],
    });
    const days = [day("push1", push, 1, 0), day("mob1", mobility, 1, 1), day("back1", back, 2, 2), day("mob2", mobility, 3, 3),
      day("back2", back, 4, 4), day("push2", push, 5, 5), day("mob3", mobility, 6, 6)];
    const created = now - 60 * 86_400_000;
    localStorage.setItem("logit:splits:v1", JSON.stringify([{ id: "split-m", name: planName, archived: false, createdAtMs: created, updatedAtMs: created, schedule: "weekdays", days }]));
    localStorage.setItem("logit:activeSplitId:v1", JSON.stringify("split-m"));
    const monday = new Date("2026-12-14T00:00:00").getTime();
    const did = (dayId: string, daysFromMonday: number, hour: number) => {
      const startedAtMs = monday + daysFromMonday * 86_400_000 + hour * 3_600_000;
      return {
        id: `s-${dayId}-${daysFromMonday}`, startedAtMs, endedAtMs: startedAtMs + 3_600_000,
        source: { kind: "split", parentId: "split-m", parentName: planName, dayId, dayName: days.find((d) => d.id === dayId)!.name },
        blocks: [{ id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Bench Press", exerciseId: "core_bench_press", sets: [{ id: "a", setType: "normal", weight: 80, reps: 8, orderIndex: 0, completed: true }] } }],
      };
    };
    const week = (from: number) => [did("push1", from, 7), did("mob1", from, 9), did("back1", from + 1, 7), did("mob2", from + 2, 7), did("back2", from + 3, 7), did("push2", from + 4, 7), did("mob3", from + 5, 7)];
    // Three full weeks before this one, then Monday's two, Tuesday and Wednesday.
    // `real` (Martin's own weeks): last Saturday's Mobility never done, nor Monday's second workout; today's is done.
    const gaps = (w: ReturnType<typeof week>) => w.filter((x) => x.source.dayId !== "mob1" && x.source.dayId !== "mob3");
    localStorage.setItem("logit:sessions:v1", JSON.stringify(real
      ? [...week(-21), ...week(-14), ...gaps(week(-7)), ...gaps(week(0).slice(0, 5))]
      : [...week(-21), ...week(-14), ...week(-7), ...week(0).slice(0, 4)]));
    localStorage.setItem("logit:blocks:v1", JSON.stringify({ m1: {
      id: "m1", plan: { kind: "split", splitId: "split-m" }, planner: { id: "build-deload", prefs: { deload: "planned" } },
      weeks: [null, null, null, null, null, null], startedAtMs: monday - 7 * 86_400_000, endsWith: "ask", createdAtMs: created, updatedAtMs: created,
    } }));
  }, { planName, dayNames, now: NOW.getTime(), real });
}

const NAMES: [string, string, [string, string, string]][] = [
  ["short", "PPL", ["Push", "Pull", "Mobility"]],
  ["average", "Martin - PPL", ["Push - Chest & Triceps", "Back & Biceps", "Mobility"]],
  ["long", "Hypertrophy and conditioning winter 2026", ["Push - Chest, Shoulders & Triceps heavy", "Back, Rear Delts & Biceps volume", "Mobility and recovery flow"]],
];

for (const [label, planName, dayNames] of NAMES) {
  test(`two workouts on Monday stay on Monday, and the block line fits (${label} names)`, async ({ page }) => {
    await seed(page, planName, dayNames);
    await page.goto("/");
    // Monday's two and Tuesday's and Wednesday's are done: four workouts, of seven.
    const count = page.getByText("This week · 4 of 7", { exact: true });
    await expect(count).toBeVisible();
    const strip = page.getByRole("group", { name: "This week" });
    await expect(strip.getByRole("button", { name: `Monday: ${dayNames[0]}, done; ${dayNames[2]}, done` })).toBeVisible();
    // Nothing was pushed along onto Sunday, and nothing is asked about as missed.
    await expect(strip.getByRole("button", { name: "Sunday: rest" })).toBeVisible();
    await expect(page.getByText(/carried over|Missed/)).toHaveCount(0);
    // No workout names in the circles.
    await expect(strip).toHaveText(/^\s*M\s*T\s*W\s*T\s*F\s*S\s*S\s*$/);

    // The block's line and the count are one line each, whatever the name's length.
    const block = page.getByText("week 2 of 6", { exact: false }).last();
    await expect(block).toBeVisible();
    await expect(page.getByText("4-week streak").first()).toBeVisible();
    for (const line of [block, count]) expect((await line.boundingBox())!.height).toBeLessThan(24);
    await expect(page.getByRole("button", { name: "Next week" })).toBeVisible();
    // A long workout name is cut short, never its date.
    await expect(page.getByText(/^Fri,? 18 Dec$/)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-${label}-this-week.png` });

    // Next week: both of Monday's again, each on its own day, Sunday free, nothing "moved along".
    await page.getByRole("button", { name: "Next week" }).click();
    const next = page.getByRole("group", { name: "Next week" });
    await expect(next.getByRole("button", { name: `Monday: ${dayNames[0]}, planned; ${dayNames[2]}, planned` })).toBeVisible();
    await expect(next.getByRole("button", { name: "Monday:" })).toHaveText(/^\s*M\s*2\s*$/);
    await expect(next.getByRole("button", { name: "Sunday: rest" })).toBeVisible();
    await expect(page.getByText(/Mon,? 21 Dec/)).toHaveCount(2);
    await expect(page.getByText(/Sun,? 27 Dec/)).toHaveCount(0);
    await expect(page.getByText(/Next in your plan/)).toHaveCount(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-${label}-next-week.png`, fullPage: true });

    // Monday's sheet shows one workout and offers the other.
    await next.getByRole("button", { name: "Monday:" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: dayNames[0] })).toBeVisible();
    await expect(sheet.getByText("Also this day")).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-${label}-day-sheet.png` });
    await sheet.getByRole("button", { name: `${dayNames[2]} To do` }).click();
    await expect(sheet.getByRole("heading", { name: dayNames[2] })).toBeVisible();
    await expect(sheet.getByRole("button", { name: `${dayNames[0]} To do` })).toBeVisible();
  });
}

// Weekdays win (Martin, 17 Dec): last Saturday's Mobility was missed and the whole week moved a day along, so Friday
// showed rest, Saturday and Sunday Mobility, and Friday's Push was gone. Each workout stays on its own weekday; the
// one missed this week is asked about and moves nothing.
test("a missed workout leaves every other workout on its own weekday", async ({ page }) => {
  const [, planName, dayNames] = NAMES[1]!;
  await seed(page, planName, dayNames, true);
  await page.goto("/");
  await expect(page.getByText("This week · 4 of 7", { exact: true })).toBeVisible();
  const strip = page.getByRole("group", { name: "This week" });
  await expect(strip.getByRole("button", { name: `Friday: ${dayNames[0]}, planned` })).toBeVisible();
  await expect(strip.getByRole("button", { name: `Saturday: ${dayNames[2]}, planned` })).toBeVisible();
  await expect(strip.getByRole("button", { name: "Sunday: rest" })).toBeVisible();
  await expect(page.getByText(/carried over|Next in your plan|moved to/)).toHaveCount(0);
  // Monday's second workout is asked about, and skipping it changes nothing else.
  await expect(page.getByText(`${dayNames[2]} was Monday`)).toBeVisible();
  await expect(page.getByText("Do it today as an extra, or skip it. Your other days stay where they are.")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-real-missed.png`, fullPage: true });
  await page.getByRole("button", { name: "Skip it" }).click();
  await expect(page.getByText(`${dayNames[2]} was Monday`)).toHaveCount(0);
  await expect(strip.getByRole("button", { name: `Friday: ${dayNames[0]}, planned` })).toBeVisible();
  await expect(strip.getByRole("button", { name: "Sunday: rest" })).toBeVisible();
  // The plan's page shows the same week.
  await page.goto("/splits/split-m");
  await expect(page.getByText(/keep their order/)).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-real.png` });
});
