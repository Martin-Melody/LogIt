import { defineConfig, devices } from "@playwright/test";

// Critical user journeys on the web dashboard (J8; docs/quality-plan.md). The phone's journeys are in
// apps/clients/logit-frontend/tests/cuj and share its harness. Built against the journey APIs' "cloud".
const isCI = !!process.env.CI;
const port = 4193;

export default defineConfig({
  testDir: "./tests/cuj",
  testMatch: "**/*.spec.ts",
  timeout: 180_000,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report-cuj" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
