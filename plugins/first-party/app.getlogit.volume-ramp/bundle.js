export const pluginBundle = { formatVersion: 1, pluginId: "app.getlogit.volume-ramp", family: "block-planner", entryExport: "planner" };

// Volume ramp (block planner): one more set a muscle each week, then a deload. Each week's type adds sets
// (setsDelta), so whatever your split plans grows a little week to week and the deload resets it.
export const planner = {
  id: "app.getlogit.volume-ramp",
  name: "Volume ramp",
  description: "+1 set a muscle each week, then a deload",
  defaultPreferences: { step: 1 },
  preferencesSchema: [
    { key: "step", label: "Sets added each week", type: "number", default: 1, min: 1, max: 2, step: 1, unit: "sets" },
  ],
  planWeeks(input) {
    const n = Math.max(2, Math.min(16, Math.round(input.length || 6)));
    const step = Math.max(1, Math.min(2, Number(input.preferences && input.preferences.step) || 1));
    const deload = input.deload !== "off" && input.deload !== "when-needed";
    const build = deload ? n - 1 : n;
    const weeks = [];
    for (let i = 0; i < build; i++) weeks.push(i === 0 ? null : { kind: "own", name: `+${i * step}`, setsDelta: i * step, progression: "moves" });
    if (deload) weeks.push({ kind: "deload", setsTimes: 0.5, progression: "pauses" });
    return { weeks, reasoning: `Sets go up by ${step} a week for ${build} weeks${deload ? ", then a deload resets them" : ""}.` };
  },
};
