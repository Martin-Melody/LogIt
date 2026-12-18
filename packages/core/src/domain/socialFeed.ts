// The Following feed and Discover shown together: newest posts from people you follow, then
// "You're all caught up" and suggested posts, then (on request) older posts you follow.

/** Posts newer than this count as "new" in the Following feed. */
export const CAUGHT_UP_DAYS = 3;

/** Where "You're all caught up" goes in a Following feed (newest first): before the first
 * post older than `days` (0 when nothing is new), or after the last post once there are no
 * more pages. Null while every loaded post is new and more pages may follow: load more first. */
export function caughtUpIndex(
  posts: { createdAt: string }[],
  hasMore: boolean,
  nowMs: number,
  days = CAUGHT_UP_DAYS,
): number | null {
  const cutoff = nowMs - days * 86_400_000;
  const i = posts.findIndex((p) => Date.parse(p.createdAt) < cutoff);
  if (i >= 0) return i;
  return hasMore ? null : posts.length;
}

/** Adds a page of posts, skipping any already shown (Discover pages are ranked, so a post can
 * move between pages as likes come in). */
export function appendUnique<T extends { id: string }>(shown: T[], page: T[]): T[] {
  const ids = new Set(shown.map((p) => p.id));
  return [...shown, ...page.filter((p) => !ids.has(p.id))];
}

/** Whether a post is the owner sharing this workout (its payload names the session; older posts
 * are told apart by the same person and the same length). */
function sharesWorkout(post: { authorUsername?: string; type?: string; payloadJson?: string | null }, w: { username?: string; sessionId?: string; duration?: number }): boolean {
  if (post.type !== "WorkoutSession" || !post.payloadJson || post.authorUsername !== w.username) return false;
  try {
    const p = JSON.parse(post.payloadJson) as { sessionId?: string; duration?: number };
    return p.sessionId ? p.sessionId === w.sessionId : !!w.duration && Math.abs((p.duration ?? 0) - w.duration) < 1000;
  } catch {
    return false;
  }
}

export type FeedItem<P, F, W = never> =
  | { kind: "post"; post: P; at: number }
  | { kind: "forum"; post: F; at: number }
  | { kind: "workout"; post: W; at: number };

/** The Following feed's posts with forum title cards (canvas F1) and friends' finished workouts
 * (round 30, call H) slotted in by time, newest first; one that came with more than one page
 * shows once, and a workout its owner posted shows as the post only. */
export function withForumCards<
  P extends { createdAt: string; authorUsername?: string; type?: string; payloadJson?: string | null },
  F extends { id: string; createdAtMs: number },
  W extends { id: string; atMs: number; username?: string; sessionId?: string; duration?: number } = never,
>(
  posts: P[],
  cards: F[],
  workouts: W[] = [],
): FeedItem<P, F, W>[] {
  const once = <T extends { id: string }>(xs: T[]) => {
    const seen = new Set<string>();
    return xs.filter((x) => !seen.has(x.id) && seen.add(x.id));
  };
  return [
    ...posts.map((p) => ({ kind: "post" as const, post: p, at: Date.parse(p.createdAt) })),
    ...once(cards).map((c) => ({ kind: "forum" as const, post: c, at: c.createdAtMs })),
    // When the owner also posted the workout, the post is the one shown.
    ...once(workouts).filter((w) => !posts.some((p) => sharesWorkout(p, w))).map((w) => ({ kind: "workout" as const, post: w, at: w.atMs })),
  ].sort((a, b) => b.at - a.at);
}
