// What a screen reader hears when a set is ticked or the plan moves under it (announce()).

/** "2", "2 and 3", "2, 3 and 4". */
export function listNumbers(ns: number[]): string {
  return ns.length < 2 ? ns.join("") : `${ns.slice(0, -1).join(", ")} and ${ns.at(-1)}`;
}

/** "Set 1 done, 40 kg × 3. Rest 1:30." */
export function setDoneText(setName: string, load: string, reps: number, restMs: number | null): string {
  const rest = restMs ? ` Rest ${Math.floor(restMs / 60_000)}:${String(Math.round((restMs % 60_000) / 1000)).padStart(2, "0")}.` : "";
  return `${setName} done, ${load} × ${reps}.${rest}`;
}

/** The sets still to do whose weight just moved: "Sets 2 and 3 now 45 kg", or each on its own when they differ. */
export function nextSetsText(changes: { n: number; load: string }[]): string {
  if (!changes.length) return "";
  if (changes.every((c) => c.load === changes[0]!.load)) {
    return `Set${changes.length > 1 ? "s" : ""} ${listNumbers(changes.map((c) => c.n))} now ${changes[0]!.load}`;
  }
  return changes.map((c) => `Set ${c.n} now ${c.load}`).join(", ");
}
