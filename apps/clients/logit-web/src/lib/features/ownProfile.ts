import { syncApi, type RemoteProfile } from "@logit/core/api/syncApi";
import { invalidateOwnProfile } from "$lib/deps";
import { apiClient } from "@logit/core/api/client";

/**
 * Change the logged-in user's synced profile from the dashboard.
 *
 * The server keeps the profile as one blob, replaced whole by any newer push, so this
 * always starts from a fresh pull and changes only the fields asked for. Two kinds of change:
 *
 * - `bump: true` (e.g. the active split): a newer `updatedAtMs`, so the server takes it and
 *   the phone applies it on its next sync.
 * - `bump: false` (goals and the weekly target): the same `updatedAtMs`. The server merges
 *   `goalsJson` key by key on each entry's own timestamp whatever the profile's age, and the
 *   phone does the same, so nothing else in the profile is touched.
 */
export async function updateOwnProfile(
  change: (p: RemoteProfile) => Partial<RemoteProfile>,
  opts: { bump: boolean },
): Promise<RemoteProfile> {
  const { profile } = await syncApi.pullProfile();
  // Dated 0: no phone has synced yet, only the dashboard's placeholder (or nothing). Merged fields (goals, the
  // weekly target, the plugins switch) go into a placeholder dated 0, so the phone's own profile still wins the
  // moment it syncs and keeps these by their own timestamps. A coach who starts on the web couldn't set a goal at
  // all (round 28). Only a change the phone must take (`bump`) still needs the phone first.
  if (!profile || profile.updatedAtMs === 0) {
    if (opts.bump) throw new Error("Your profile hasn't synced from the app yet. Open LogIt on your phone once, then try again.");
    const base = profile ?? placeholderProfile();
    const next: RemoteProfile = { ...base, ...change(base), updatedAtMs: 0 };
    await syncApi.pushProfile(next);
    invalidateOwnProfile();
    return next;
  }
  const next: RemoteProfile = { ...profile, ...change(profile) };
  if (opts.bump) next.updatedAtMs = Math.max(Date.now(), profile.updatedAtMs + 1);
  await syncApi.pushProfile(next);
  invalidateOwnProfile();
  return next;
}

/** A profile with nothing from a phone in it, for an account that has only used the web so far. */
export function placeholderProfile(): RemoteProfile {
  const user = apiClient.getUser();
  return {
    displayName: user?.displayName ?? user?.username ?? "",
    bio: "",
    avatarDataUrl: null,
    progressPhotoDataUrl: null,
    height: null,
    heightUnit: "cm",
    weight: null,
    weightUnit: "kg",
    blocksCollapsedByDefault: false,
    restDefaultsJson: "{}",
    navConfigJson: null,
    homeConfigJson: null,
    activeSplitId: null,
    updatedAtMs: 0,
  } as RemoteProfile;
}
