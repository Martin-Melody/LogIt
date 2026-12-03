import { log } from "@logit/core/platform/log";
import { browser } from "$app/environment";
import { get, writable } from "svelte/store";
import { isNativePlatform } from "$lib/platform/isNative";
import { pushProfile, setProfileUpdatedAtMs, buildRemoteProfile } from "$lib/sync/syncService";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { parseAskEffort, type AskEffort } from "@logit/core/domain/effortQuestion";

/** On the phone the profile lives in the local account row; this device setting rides beside it. */
const ASK_EFFORT_KEY = "logit:ask-effort:v1";

export type UserProfile = {
  name: string;
  bio: string;
  avatarDataUrl?: string;
  progressPhotoDataUrl?: string;
  height: number | null;
  heightUnit: "cm" | "in";
  weight: number | null;
  weightUnit: "kg" | "lbs";
  blocksCollapsedByDefault: boolean;
  restDefaults: Record<string, number | undefined>;
  /** Which side leads for unilateral mobility drills. */
  mobilityLeadSide: "left" | "right";
  /** After a set is ticked, ask "how many more could you have done?" (design canvas S-D). */
  /** When to ask how hard a set was (domain/effortQuestion.ts). */
  askEffort: AskEffort;
};

const STORAGE_KEY = "logit:profile:v1";

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Weight and height are stored in the profile's own units, so changing a unit
 * on its own must convert the number too — otherwise 91 kg became 91 lb.
 * A patch that sets the value as well is taken as already in the new unit.
 */
export function convertForUnitChange(current: UserProfile, patch: Partial<UserProfile>): Partial<UserProfile> {
  const out = { ...patch };
  if (out.weightUnit && out.weightUnit !== current.weightUnit && out.weight === undefined && current.weight != null) {
    out.weight = round1(out.weightUnit === "lbs" ? current.weight * LB_PER_KG : current.weight / LB_PER_KG);
  }
  if (out.heightUnit && out.heightUnit !== current.heightUnit && out.height === undefined && current.height != null) {
    out.height = round1(out.heightUnit === "in" ? current.height / CM_PER_IN : current.height * CM_PER_IN);
  }
  return out;
}

const defaultRestDefaults: Record<string, number | undefined> = {
  normal:  90_000,
  warmup:  undefined,
  dropset: 30_000,
  amrap:   undefined,
  failure: 90_000,
};

/**
 * A new phone starts in the units of its region (bug hunt 21.45: onboarding never asks): lb and inches in the
 * US, Liberia and Myanmar, kg and cm everywhere else. Changed any time in Settings › Units & equipment.
 */
export function regionUnits(): { weightUnit: "kg" | "lbs"; heightUnit: "cm" | "in" } {
  const tag = typeof navigator !== "undefined" ? (navigator.languages?.[0] ?? navigator.language ?? "") : "";
  const region = tag.split("-")[1]?.toUpperCase() ?? "";
  return ["US", "LR", "MM"].includes(region) ? { weightUnit: "lbs", heightUnit: "in" } : { weightUnit: "kg", heightUnit: "cm" };
}

export const defaultProfile: UserProfile = {
  name: "",
  bio: "",
  height: null,
  heightUnit: "cm",
  weight: null,
  weightUnit: "kg",
  blocksCollapsedByDefault: true,
  restDefaults: defaultRestDefaults,
  mobilityLeadSide: "left",
  askEffort: "last",
};

function loadFromStorage(): UserProfile {
  if (!browser) return { ...defaultProfile };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultProfile, ...regionUnits() };
    const parsed = JSON.parse(raw) as Partial<UserProfile> & { askEffortAfterSet?: boolean };
    const { askEffortAfterSet, ...rest } = parsed;
    return {
      ...defaultProfile,
      ...rest,
      askEffort: parseAskEffort(parsed.askEffort ?? (askEffortAfterSet === undefined ? null : String(askEffortAfterSet))),
      restDefaults: { ...defaultRestDefaults, ...(parsed.restDefaults ?? {}) },
      mobilityLeadSide: parsed.mobilityLeadSide === "right" ? "right" : "left",
    };
  } catch {
    return { ...defaultProfile };
  }
}

// Lazily imported on native to avoid loading SQLite on web
let _nativeRepo: typeof import("$lib/data/localAccountRepo") | null = null;
let _getOwnerId: (() => string | null) | null = null;

function createProfileStore() {
  const store = writable<UserProfile>(loadFromStorage());

  return {
    subscribe: store.subscribe,

    /** Called by initRepos() on native after SQLite and local account are ready. */
    initFromLocalAccount(account: {
      displayName: string;
      bio: string;
      avatarDataUrl: string | null;
      progressPhotoDataUrl: string | null;
      height: number | null;
      heightUnit: "cm" | "in";
      weight: number | null;
      weightUnit: "kg" | "lbs";
      blocksCollapsedByDefault: boolean;
      restDefaultsJson: string;
      mobilityLeadSide: "left" | "right";
    }, nativeRepo: typeof import("$lib/data/localAccountRepo"), getOwnerId: () => string | null) {
      _nativeRepo = nativeRepo;
      _getOwnerId = getOwnerId;

      let restDefaults: Record<string, number | undefined> = { ...defaultRestDefaults };
      try { restDefaults = { ...restDefaults, ...JSON.parse(account.restDefaultsJson) }; } catch {}

      store.set({
        name: account.displayName,
        bio: account.bio,
        avatarDataUrl: account.avatarDataUrl ?? undefined,
        progressPhotoDataUrl: account.progressPhotoDataUrl ?? undefined,
        height: account.height,
        heightUnit: account.heightUnit,
        weight: account.weight,
        weightUnit: account.weightUnit,
        blocksCollapsedByDefault: account.blocksCollapsedByDefault,
        restDefaults,
        mobilityLeadSide: account.mobilityLeadSide ?? "left",
        askEffort: parseAskEffort(getAccountItem(ASK_EFFORT_KEY)),
      });
    },

    save(rawPatch: Partial<UserProfile>) {
      const patch = convertForUnitChange(get(store), rawPatch);
      applyLocally(patch);

      if (browser) {
        // Async, so after applyLocally()'s store.update() above — buildRemoteProfile() reads
        // the store via get(profile), which must see the patched value, not the pre-patch
        // one. Built through the shared builder (not a one-off literal here) because the
        // server stores this as one replace-on-write blob: a literal missing a field (e.g.
        // activeSplitId, which this patch knows nothing about) would silently wipe that
        // field for the next puller.
        void (async () => {
          const remote = await buildRemoteProfile();
          pushProfile(remote);
          setProfileUpdatedAtMs(remote.updatedAtMs);
        })();
      }
    },

    /**
     * Apply a profile pulled from the server, without pushing it straight back.
     * pullAndApplyProfile() (syncService.ts) used to call save() for this, which — like
     * every local edit — always re-pushes with a fresh Date.now() timestamp. That meant
     * every routine background sync silently re-pushed the *just-downloaded* data stamped as
     * if it were newer, which could race with and clobber a real edit made around the same
     * time (this is exactly what let a widget-layout toggle vanish after a reinstall: a
     * background sync's pull-triggered re-push landed with a newer timestamp than the
     * user's own edit, using the state a moment before it). A pull should only ever update
     * local state — never fabricate a new "edit."
     */
    applyRemote(patch: Partial<UserProfile>) {
      applyLocally(patch);
    },
  };

  function applyLocally(patch: Partial<UserProfile>): void {
    store.update((p) => {
      const next = { ...p, ...patch };

      if (browser) {
        if (isNativePlatform() && _nativeRepo && _getOwnerId) {
          const ownerId = _getOwnerId();
          if (ownerId) {
            const accountPatch: Record<string, unknown> = {};
            if (patch.name !== undefined)                    accountPatch.displayName = patch.name;
            if (patch.bio !== undefined)                     accountPatch.bio = patch.bio;
            if (patch.avatarDataUrl !== undefined)           accountPatch.avatarDataUrl = patch.avatarDataUrl;
            if (patch.progressPhotoDataUrl !== undefined)    accountPatch.progressPhotoDataUrl = patch.progressPhotoDataUrl;
            if (patch.height !== undefined)                  accountPatch.height = patch.height;
            if (patch.heightUnit !== undefined)              accountPatch.heightUnit = patch.heightUnit;
            if (patch.weight !== undefined)                  accountPatch.weight = patch.weight;
            if (patch.weightUnit !== undefined)              accountPatch.weightUnit = patch.weightUnit;
            if (patch.blocksCollapsedByDefault !== undefined) accountPatch.blocksCollapsedByDefault = patch.blocksCollapsedByDefault;
            if (patch.restDefaults !== undefined)            accountPatch.restDefaultsJson = JSON.stringify(patch.restDefaults);
            if (patch.mobilityLeadSide !== undefined)        accountPatch.mobilityLeadSide = patch.mobilityLeadSide;
            if (patch.askEffort !== undefined)               setAccountItem(ASK_EFFORT_KEY, patch.askEffort);

            _nativeRepo.updateLocalAccount(ownerId, accountPatch as Parameters<typeof _nativeRepo.updateLocalAccount>[1]).catch((e) => log.error("profile", "Could not update the local account", e));
          }
        } else {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      }

      return next;
    });
  }
}

export const profile = createProfileStore();
