import { defineConfig, devices } from "@playwright/test";

// Critical user journeys (tests/cuj, docs/quality-plan.md). Separate from the screen tests: these start from
// a clean phone, go through the real screens only, and record what each journey costs the user.
const isCI = !!process.env.CI;
const port = 5193;

// Pairwise settings (docs/quality-plan.md step 4): CUJ_PAIRWISE=1 also runs every journey under six mixes of
// screen, colours, time zone, locale and the server being unreachable during workouts. Each pair of values
// appears together in at least one mix (a covering array), so a bug that needs two settings at once shows.
const small = { viewport: { width: 360, height: 640 } };
const VARIANTS: [string, Record<string, unknown>, boolean][] = [
  // name, Playwright options, offline during workouts
  ["v1-small-dark-la-us-offline", { ...small, colorScheme: "dark", timezoneId: "America/Los_Angeles", locale: "en-US" }, true],
  ["v2-small-la", { ...small, timezoneId: "America/Los_Angeles", locale: "en-IE" }, false],
  ["v3-small-us", { ...small, timezoneId: "Europe/Dublin", locale: "en-US" }, false],
  ["v4-dark-la", { colorScheme: "dark", timezoneId: "America/Los_Angeles", locale: "en-IE" }, false],
  ["v5-dark-us-offline", { colorScheme: "dark", timezoneId: "Europe/Dublin", locale: "en-US" }, true],
  ["v6-offline", { timezoneId: "Europe/Dublin", locale: "en-IE" }, true],
];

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
  },
  projects: [
    { name: "default" },
    ...(process.env.CUJ_PAIRWISE ? VARIANTS.map(([name, use, offline]) => ({ name, use, metadata: { offline } })) : []),
  ],
  webServer: {
    // The build reads VITE_API_URL (the server journeys sign up against); CI builds before this.
    command: `npm run preview -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
