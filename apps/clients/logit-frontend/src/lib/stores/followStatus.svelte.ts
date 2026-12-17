import type { FollowStatus } from "@logit/core/api/socialApi";

/** Follow state by username, shared by every card so one tap updates them all. */
export const followStatus = $state<Record<string, FollowStatus>>({});
