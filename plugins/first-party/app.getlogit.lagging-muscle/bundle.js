export const pluginBundle = { formatVersion: 1, pluginId: "app.getlogit.lagging-muscle", family: "week-planner", entryExport: "planner" };

// Lagging muscle (week planner): each week, only the muscle furthest under its aim gets sets, on its lifts
// with the most sets. Nothing comes off anywhere. For when one muscle is behind and the rest are fine.
export const planner = {
  id: "app.getlogit.lagging-muscle",
  name: "Lagging muscle",
  description: "Sets go to the one muscle furthest behind, nothing else changes",
  defaultPreferences: { sets: 2 },
  preferencesSchema: [
    { key: "sets", label: "Sets added a week", type: "number", default: 2, min: 1, max: 3, step: 1, unit: "sets" },
  ],
  planWeek(input) {
    const want = Math.max(1, Math.min(3, Number(input.preferences && input.preferences.sets) || 2));
    let worst = null;
    for (const muscle of Object.keys(input.aims || {})) {
      const short = input.aims[muscle].lo - (input.lastWeek[muscle] || 0);
      if (short > 0 && (!worst || short > worst.short)) worst = { muscle, short };
    }
    if (!worst) return { changes: [] };
    const lifts = (input.lifts || []).filter((l) => l.muscles.indexOf(worst.muscle) >= 0).sort((a, b) => b.sets - a.sets);
    const n = Math.min(want, worst.short, input.maxPerMuscle || want, lifts.length);
    if (!n) return { changes: [] };
    const name = worst.muscle.charAt(0).toUpperCase() + worst.muscle.slice(1);
    return { changes: [{ muscle: worst.muscle, delta: n, why: `${name} is furthest behind, ${input.lastWeek[worst.muscle] || 0} of ${input.aims[worst.muscle].lo} last week`, at: lifts.slice(0, n).map((l) => l.key) }] };
  },
};
