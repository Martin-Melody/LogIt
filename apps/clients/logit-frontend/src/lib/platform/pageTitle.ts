// SvelteKit reads document.title out loud after every navigation (its route announcer), so each
// route needs a title that says where you are. From the route id: its last fixed word, unless named here.
const NAMED: Record<string, string> = {
  "/": "Home",
  "/onboarding": "Welcome to LogIt",
  "/session/current": "Workout",
  "/session/plan": "Plan your workout",
  "/sessions": "Workout history",
  "/sessions/[id]": "Workout",
  "/nutrition": "Nutrition",
  "/nutrition/log": "Add food",
  "/auth": "Account",
  "/settings": "Settings",
};

export function pageTitle(routeId: string | null): string {
  const named = routeId ? NAMED[routeId] : undefined;
  if (named) return named;
  const word = routeId?.split("/").filter((s) => s && !s.startsWith("[")).at(-1)?.replace(/-/g, " ");
  return word ? word[0]!.toUpperCase() + word.slice(1) : "LogIt";
}
