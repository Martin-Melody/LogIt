// Pairwise settings mixes (docs/quality-plan.md step 4), shared by the phone and web journey configs.
// Five two-valued settings: a small screen, dark colours, Los Angeles time, en-US, and the server out of reach
// during workouts. Each pair of values appears together in at least one of the six mixes (a covering array),
// so a bug that needs two settings at once shows up without running all 32 combinations.
export type Mix = { name: string; small: boolean; use: Record<string, unknown>; offline: boolean };

export const MIXES: Mix[] = [
  { name: "v1-small-dark-la-us-offline", small: true, use: { colorScheme: "dark", timezoneId: "America/Los_Angeles", locale: "en-US" }, offline: true },
  { name: "v2-small-la", small: true, use: { timezoneId: "America/Los_Angeles", locale: "en-IE" }, offline: false },
  { name: "v3-small-us", small: true, use: { timezoneId: "Europe/Dublin", locale: "en-US" }, offline: false },
  { name: "v4-dark-la", small: false, use: { colorScheme: "dark", timezoneId: "America/Los_Angeles", locale: "en-IE" }, offline: false },
  { name: "v5-dark-us-offline", small: false, use: { colorScheme: "dark", timezoneId: "Europe/Dublin", locale: "en-US" }, offline: true },
  { name: "v6-offline", small: false, use: { timezoneId: "Europe/Dublin", locale: "en-IE" }, offline: true },
];

/** Playwright projects for the mixes: CUJ_PAIRWISE=1 adds them next to "default". */
export function mixProjects(smallViewport: { width: number; height: number }, offlineApplies: boolean) {
  if (!process.env.CUJ_PAIRWISE) return [];
  return MIXES.map((m) => ({
    name: m.name,
    use: { ...m.use, ...(m.small ? { viewport: smallViewport } : {}) },
    metadata: { offline: offlineApplies && m.offline },
  }));
}
