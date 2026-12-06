export const pluginBundle = { formatVersion: 1, pluginId: "app.getlogit.long-build", family: "season-planner", entryExport: "planner" };

// Long build (season planner): as much Build as the season allows, a short Strength block and a two-week
// Peak. For lifters who gain most from volume and peak quickly.
export const planner = {
  id: "app.getlogit.long-build",
  name: "Long build",
  description: "Mostly Build, a short Strength block, a two-week Peak",
  defaultPreferences: { strength: 3 },
  preferencesSchema: [
    { key: "strength", label: "Strength block", type: "number", default: 3, min: 2, max: 6, step: 1, unit: "weeks" },
  ],
  planSeason(input) {
    const total = Math.round(input.weeks);
    const peak = 2, meet = 1;
    let strength = Math.max(2, Math.min(6, Number(input.preferences && input.preferences.strength) || 3));
    let build = total - meet - peak - strength;
    // Under 3 weeks of Build isn't worth its deload: it goes to Strength.
    if (build < 3) { strength = total - meet - peak; build = 0; }
    if (strength < 1) return null;
    return { parts: { build, strength, peak, meet }, reasoning: build ? `${build} weeks of Build, ${strength} of Strength, then 2 to peak.` : `Too short for a Build: ${strength} weeks of Strength, then 2 to peak.` };
  },
};
