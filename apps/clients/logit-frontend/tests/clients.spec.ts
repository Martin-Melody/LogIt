import { test, expect, type Page } from "@playwright/test";

// ── Test data factories ───────────────────────────────────────────────────────

function makeSchedule(id: string, patch: object = {}) {
  const now = Date.now();
  return {
    id,
    name: "Weekly check-in",
    cadence: "weekly",
    anchorMs: now,
    questions: [{ id: `${id}-q1`, prompt: "How did training go?", type: "text", required: true }],
    archived: false,
    createdAtMs: now,
    updatedAtMs: now,
    ...patch,
  };
}

// ── Seed helper ────────────────────────────────────────────────────────────────

type SeedOpts = {
  programs?: Record<string, { program: object; recipientUsername: string | null; deletedAtMs: null }>;
  schedules?: Record<string, { schedule: object; recipientUsername: string | null; deletedAtMs: null }>;
};

async function seedClientData(page: Page, opts: SeedOpts = {}) {
  await page.addInitScript(
    ({ programs, schedules }) => {
      localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
      localStorage.setItem(
        "logit:tours:v1",
        JSON.stringify({ home: true, session: true, splits: true }),
      );
      if (programs) localStorage.setItem("logit:authoredPrograms:v1", JSON.stringify(programs));
      if (schedules) localStorage.setItem("logit:authoredCheckinSchedules:v1", JSON.stringify(schedules));
    },
    { programs: opts.programs, schedules: opts.schedules },
  );
}

// ── Client overview ───────────────────────────────────────────────────────────
// The coach's client page on the phone reads the client from the server (5e19832c); editing a program
// moved to the web. Signed-out, it says so instead of showing an empty page.

test.describe("client overview", () => {
  test("asks a signed-out coach to sign in", async ({ page }) => {
    await seedClientData(page);
    await page.goto("/clients/client-1?u=jane");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("You're not signed in, or your session has ended. Sign in again.")).toBeVisible();
  });
});

// ── Program editor ────────────────────────────────────────────────────────────
// Retired on the phone in 5e19832c: a client's program is a read-only view there, edited on the web
// (covered by the J8 journey, apps/clients/logit-web/tests/cuj).

// ── Check-in schedule editor ──────────────────────────────────────────────────

test.describe("check-in schedule editor", () => {
  test("loads a seeded schedule and shows its name", async ({ page }) => {
    const schedule = makeSchedule("sched-2", { name: "Fortnightly review" });
    await seedClientData(page, {
      schedules: { "sched-2": { schedule, recipientUsername: "jane", deletedAtMs: null } },
    });
    await page.goto("/clients/client-1/checkins/sched-2?u=jane");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("input").first()).toHaveValue("Fortnightly review");
  });
});
