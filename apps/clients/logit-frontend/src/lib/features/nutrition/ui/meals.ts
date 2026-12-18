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

/** "P 54 · C 32 · F 12" */
export function macroLine(m: { proteinG: number; carbsG: number; fatG: number }): string {
  return `P ${Math.round(m.proteinG)} · C ${Math.round(m.carbsG)} · F ${Math.round(m.fatG)}`;
}

/** The same, for a screen reader: "protein 54 g, carbs 32 g, fat 12 g". */
export function macroSay(m: { proteinG: number; carbsG: number; fatG: number }): string {
  return `protein ${Math.round(m.proteinG)} g, carbs ${Math.round(m.carbsG)} g, fat ${Math.round(m.fatG)} g`;
}

/** A food row's detail line, read out: "Speedway, 1 sandwich, 450 kcal, protein 13 g". */
export function detailSay(detail: string): string {
  return detail.replace(/ · /g, ", ").replace(/\bP (\d[\d.]*)/g, "protein $1 g");
}
