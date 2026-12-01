import { defineConfig, devices } from "@playwright/test";
import { mixProjects } from "./tests/cuj/support/mixes";

// Critical user journeys (tests/cuj, docs/quality-plan.md). Separate from the screen tests: these start from
// a clean phone, go through the real screens only, and record what each journey costs the user.
const isCI = !!process.env.CI;
const port = 5193;

export default defineConfig({
  testDir: "./tests/cuj",
  testMatch: "**/*.spec.ts",
  timeout: 180_000,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report-cuj" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Pixel 5"],
    trace: "retain-on-failure",
    // Ireland, explicitly: a browser's own default is en-US, which starts a new phone in lb.
    locale: "en-IE",
  },
  projects: [
    { name: "default" },
    // CUJ_PAIRWISE=1: the six settings mixes (tests/cuj/support/mixes.ts).
    ...mixProjects({ width: 360, height: 640 }, true),
  ],
  webServer: {
    // The build reads VITE_API_URL (the server journeys sign up against); CI builds before this.
    command: `npm run preview -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
