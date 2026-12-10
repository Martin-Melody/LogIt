/** A typed weigh-in → a number, or null if it isn't one. Takes "82,35" too (comma keyboards),
 * keeps two decimals, and refuses 0, negatives and typos past 1000. */
export function parseWeighIn(text: string): number | null {
  const v = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(v) || v <= 0 || v >= 1000) return null;
  return Math.round(v * 100) / 100;
}
