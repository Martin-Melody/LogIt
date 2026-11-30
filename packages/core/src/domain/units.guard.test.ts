// Only units.ts prints a weight (concept audit #1). This reads the apps' and core's source and fails when a
// weight is built by hand with "kg" or "lbs" stuck on the end: that text is wrong for half the lifters, and
// every copy had its own rounding. Use formatWeight / formatEstimate / formatWeightChange / formatRate /
// formatBodyweight / weightUnitLabel from domain/units.ts instead.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const DIRS = ["packages/core/src", "apps/clients/logit-frontend/src", "apps/clients/logit-web/src"].map((d) => join(ROOT, d));

// A number or an expression, then the unit: "${x} kg", "{x}kg", "80kg", "} lbs"; or the stored unit printed
// as a label, "Weight ({unit})", which says "lbs" (use weightUnitLabel).
// Also a unit written straight into markup, "/> kg</span>" (a check-in answer and a PR box said kg to everyone).
const HAND_BUILT = /(\}\s?(kg|lbs?)\b|\d(kg|lbs)\b|\(\$?\{(unit|weightUnit)\}\))|>\s*(kg|lbs?)\s*</;

// Not a lifter's weight: food in grams and kilos, the plugin playground's sample text.
const ALLOWED = ["nutrition/plan/grocery/+page.svelte", "coaching/nutrition/MealPlanBuilder.svelte", "plugins/sampleInputs.ts",
  // The kg / lb switch itself.
  "profileWidgets/components/BodyStatsWidget.svelte"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|svelte)$/.test(name) && !/\.test\.ts$/.test(name) && name !== "units.ts") out.push(p);
  }
  return out;
}

describe("weights are printed by units.ts only", () => {
  it("no hand-built kg / lbs text in the apps or core", () => {
    const found: string[] = [];
    for (const file of DIRS.flatMap((d) => walk(d))) {
      const rel = relative(ROOT, file);
      if (ALLOWED.some((a) => rel.endsWith(a))) continue;
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/**")) return;
        if (HAND_BUILT.test(code)) found.push(`${rel}:${i + 1}: ${code.slice(0, 120)}`);
      });
    }
    expect(found, "Use formatWeight & co. from packages/core/src/domain/units.ts").toEqual([]);
  });
});
