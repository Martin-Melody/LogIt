import { log } from "@logit/core/platform/log";
import { markAllToursSeen } from "$lib/tour/index";
import { browser } from "$app/environment";
import { get, writable } from "svelte/store";
import { profile } from "$lib/stores/profile.store";
import { isNativePlatform } from "$lib/platform/isNative";
import { apiClient } from "@logit/core/api/client";
import { getServerMode } from "@logit/core/api/serverConfig";

const STORAGE_KEY = "logit:onboarding:v1";

type OnboardingState = { completed: boolean; step: number };

let _nativeRepo: typeof import("$lib/data/localAccountRepo") | null = null;
let _getOwnerId: (() => string | null) | null = null;

function loadFromStorage(): OnboardingState {
  if (!browser) return { completed: true, step: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { completed: false, step: 0 };
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return { completed: parsed.completed === true, step: parsed.step ?? 0 };
  } catch {
    return { completed: false, step: 0 };
  }
}

function createOnboardingStore() {
  const store = writable<OnboardingState>(loadFromStorage());

  function persist(state: OnboardingState) {
    if (!browser) return;
    if (isNativePlatform() && _nativeRepo && _getOwnerId) {
      const ownerId = _getOwnerId();
      if (ownerId) {
        _nativeRepo.updateLocalAccount(ownerId, {
          onboardingCompleted: state.completed,
          onboardingStep: state.step,
        }).catch((e) => log.error("onboarding", "Could not update the local account", e));
      }
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }

  return {
    subscribe: store.subscribe,

    /** Called by initRepos() after the active account is resolved. */
    init(
      account: { onboardingCompleted: boolean; onboardingStep: number },
      nativeRepo: typeof import("$lib/data/localAccountRepo"),
      getOwnerId: () => string | null,
    ) {
      _nativeRepo = nativeRepo;
      _getOwnerId = getOwnerId;
      store.set({ completed: account.onboardingCompleted, step: account.onboardingStep });
    },

    setStep(step: number) {
      store.update((s) => {
        const next = { ...s, step };
        persist(next);
        return next;
      });
    },

    complete() {
      const next: OnboardingState = { completed: true, step: 0 };
      store.set(next);
      persist(next);
      if (browser && getServerMode() !== "offline" && apiClient.isAuthenticated()) {
        apiClient.updateOnboardingCompleted(true).catch((e) => log.warn("onboarding", "Could not save onboarding status to the server", e));
        // Someone who signed up first and typed their name in onboarding afterwards: the
        // account was made with the username as its name, and the name typed here used to
        // stay on the phone (others saw the username on Social, and signing in again brought
        // the username back).
        const name = get(profile).name.trim();
        if (name && name !== apiClient.getUser()?.displayName) {
          apiClient.updateDisplayName(name).catch((e) => log.warn("onboarding", "Could not save the name to the server", e));
        }
      }
    },

    /** Signed in on the web (the phone does this per account in authStore): onboarding done on
     * either side is done on both, so a second browser doesn't start onboarding again. */
    syncWithServer(serverCompleted: boolean) {
      if (serverCompleted && !get(store).completed) {
        const next: OnboardingState = { completed: true, step: 0 };
        store.set(next);
        persist(next);
        markAllToursSeen();
      } else if (!serverCompleted && get(store).completed) {
        apiClient.updateOnboardingCompleted(true).catch((e) => log.warn("onboarding", "Could not save onboarding status to the server", e));
      }
    },

    reset() {
      const next: OnboardingState = { completed: false, step: 0 };
      store.set(next);
      if (isNativePlatform()) {
        persist(next);
      } else if (browser) {
        localStorage.removeItem(STORAGE_KEY);
      }
    },
  };
}

export const onboarding = createOnboardingStore();
