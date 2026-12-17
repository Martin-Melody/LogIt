import { test, expect, type Page } from "@playwright/test";

// ── Seed helper ────────────────────────────────────────────────────────────────

type SeedOpts = {
  programs?: Record<string, { program: object; recipientUsername: string | null; deletedAtMs: null }>;
};

async function seedClientData(page: Page, opts: SeedOpts = {}) {
  await page.addInitScript(
    ({ programs }) => {
      localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
      localStorage.setItem(
        "logit:tours:v1",
        JSON.stringify({ home: true, session: true, splits: true }),
      );
      if (programs) localStorage.setItem("logit:authoredPrograms:v1", JSON.stringify(programs));
    },
    { programs: opts.programs },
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
