import type { MealSlot } from "@logit/core/domain/nutrition";

export const MEAL_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

/** The meal people most likely mean right now: breakfast before 11, lunch until 3,
 * snacks until 5, dinner until 9, snacks after. */
export function mealForNow(d = new Date()): MealSlot {
  const h = d.getHours();
  if (h < 11) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 17) return "snack";
  if (h < 21) return "dinner";
  return "snack";
}

export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("en-GB");
}

/** "P 54 · C 32 · F 12"; `long` spells it out ("Protein 54 g · Carbs 32 g · Fat 12 g") for the first row on a screen. */
export function macroLine(m: { proteinG: number; carbsG: number; fatG: number }, long = false): string {
  const [p, c, f] = [m.proteinG, m.carbsG, m.fatG].map(Math.round);
  return long ? `Protein ${p} g · Carbs ${c} g · Fat ${f} g` : `P ${p} · C ${c} · F ${f}`;
}
