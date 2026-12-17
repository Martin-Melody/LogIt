import { socialApi, type FollowStatus } from "@logit/core/api/socialApi";

/** Follow state by username, shared by every card so one tap updates them all. */
export const followStatus = $state<Record<string, FollowStatus>>({});

/** Bumped after every follow or unfollow, wherever it was made, so the Following feed and
 * "People you might know" can reload. `by` is who made the change, so a card doesn't reload itself. */
export const followChanges = $state<{ n: number; by: string }>({ n: 0, by: "" });

/** The one way to follow or unfollow: asks the server, updates the shared state, tells the screens. Throws what the API throws. */
export async function setFollowing(username: string, follow: boolean, by = ""): Promise<FollowStatus> {
  if (follow) followStatus[username] = await socialApi.follow(username);
  else {
    await socialApi.unfollow(username);
    followStatus[username] = "none";
  }
  followChanges.n++;
  followChanges.by = by;
  return followStatus[username]!;
}
