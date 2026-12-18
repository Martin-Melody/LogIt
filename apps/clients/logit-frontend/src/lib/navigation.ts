import { goto } from "$app/navigation";

// SvelteKit numbers its history entries (from a timestamp, +1 per page): the ones this app has shown are noted
// here, per tab, so back() knows whether the entry before is one of the app's.
const KEY = "logit:nav:indices";
const indexOf = () => (history.state as Record<string, unknown> | null)?.["sveltekit:history"];

function seen(): number[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as number[];
  } catch {
    return [];
  }
}

/** The root layout calls this after every navigation. */
export function noteHistoryIndex() {
  const i = indexOf();
  if (typeof i !== "number") return;
  const list = seen();
  if (!list.includes(i)) sessionStorage.setItem(KEY, JSON.stringify([...list, i].slice(-200)));
}

/** Back to the previous screen of the app, else `fallback`: a chat opened first (a notification, a restored
 * tab) went "back" out of the app to a blank page (round 30, Sam). */
export function back(fallback: string) {
  const i = indexOf();
  const appBefore = typeof i === "number" ? seen().includes(i - 1) : history.length > 1;
  if (appBefore) history.back();
  else void goto(fallback, { replaceState: true });
}
