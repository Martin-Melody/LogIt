import { goto } from "$app/navigation";

/** Back to the previous screen of the app, else `fallback`. SvelteKit numbers its own history entries: the
 * first screen of the app is 0, whatever came before it in the browser. A chat opened first (a notification,
 * a restored tab) went "back" out of the app to a blank page (round 30, Sam). */
export function back(fallback: string) {
  const index = (history.state as Record<string, unknown> | null)?.["sveltekit:history"];
  if (typeof index === "number" ? index > 0 : history.length > 1) history.back();
  else void goto(fallback, { replaceState: true });
}
