import { defineConfig, devices } from "@playwright/test";
import { mixProjects } from "../logit-frontend/tests/cuj/support/mixes";

// Critical user journeys on the web dashboard (J8, J9, J11, J13–J15; docs/quality-plan.md). The phone's journeys are in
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
    // Ireland, explicitly: a browser's own default is en-US, which starts a new phone in lb.
    locale: "en-IE",
  },
  projects: [
    { name: "default" },
    // CUJ_PAIRWISE=1: the phone's settings mixes, on a small laptop. The coach's dashboard is the server, so
    // "offline during workouts" doesn't apply here.
    ...mixProjects({ width: 1280, height: 720 }, false),
  ],
  webServer: [
    {
      command: `npm run preview -- --port ${port} --strictPort`,
      port,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    // The client's phone in a coach journey (journey.phone): the phone app, built before this runs.
    {
      command: "npm run preview -- --port 5193 --strictPort",
      cwd: "../logit-frontend",
      port: 5193,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
