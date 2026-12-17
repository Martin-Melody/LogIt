/** Days in a row with food logged, ending today, or yesterday while today is still empty
 * (the Nutrition tab offer, canvas X4). Dates are local "YYYY-MM-DD". */
export function daysRunning(logged: ReadonlySet<string>, todayIso: string): number {
  const d = new Date(`${todayIso}T12:00:00`);
  if (!logged.has(todayIso)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (logged.has(iso(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** How many days running before Nutrition offers itself for the bar. */
export const OFFER_AFTER_DAYS = 5;
