import { browser } from "$app/environment";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { onActiveOwnerChange } from "$lib/data/activeOwner";
import { get, writable } from "svelte/store";
import type { BarbellConfig } from "@logit/core/domain/plates";
import { DEFAULT_BARBELL, barbellForUnit } from "@logit/core/domain/plates";
import { profile, regionUnits } from "./profile.store";

/**
 * Gym equipment config — barbell weight + available plates. Kept in localStorage,
 * NOT synced through the profile: it's device / gym specific, and the profile
 * sync path (account row → remote → .NET API) isn't worth the plumbing for it.
 * All weights are kg (canonical); the UI converts for display.
 */

export type EquipmentConfig = {
  barbell: BarbellConfig;
};

const STORAGE_KEY = "logit:equipment:v1";

export const defaultEquipment: EquipmentConfig = {
  barbell: { ...DEFAULT_BARBELL, platesKg: [...DEFAULT_BARBELL.platesKg] },
};

function load(): EquipmentConfig {
  if (!browser) return defaultEquipment;
  try {
    const raw = getAccountItem(STORAGE_KEY);
    // A new phone's bar matches its region's units (45 lb in the US).
    if (!raw) return { barbell: barbellForUnit(defaultEquipment.barbell, regionUnits().weightUnit) };
    const parsed = JSON.parse(raw) as { barbell?: Partial<BarbellConfig> };
    const bar: Partial<BarbellConfig> = parsed.barbell ?? {};
    return {
      barbell: {
        barKg: typeof bar.barKg === "number" && bar.barKg > 0 ? bar.barKg : DEFAULT_BARBELL.barKg,
        platesKg:
          Array.isArray(bar.platesKg) && bar.platesKg.length > 0
            ? bar.platesKg.filter((p): p is number => typeof p === "number" && p > 0)
            : [...DEFAULT_BARBELL.platesKg],
      },
    };
  } catch {
    return defaultEquipment;
  }
}

function createEquipmentStore() {
  const store = writable<EquipmentConfig>(load());

  return {
    subscribe: store.subscribe,
    reloadForAccount: () => store.set(load()),
    save(patch: Partial<EquipmentConfig>) {
      store.update((cur) => {
        const next = { ...cur, ...patch };
        if (browser) {
          try {
            setAccountItem(STORAGE_KEY, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    },
    /** The weight unit changed: an untouched default bar follows it (45 lb in lb). */
    matchUnit(unit: "kg" | "lbs") {
      const cur = get(store).barbell;
      const next = barbellForUnit(cur, unit);
      if (next !== cur) this.save({ barbell: next });
    },
    reset() {
      this.save({ barbell: { ...DEFAULT_BARBELL, platesKg: [...DEFAULT_BARBELL.platesKg] } });
    },
  };
}

export const equipment = createEquipmentStore();
// Each account on the phone has its own copy (lib/data/accountStorage.ts): reload on a switch.
onActiveOwnerChange(() => equipment.reloadForAccount());
// An untouched default bar follows the weight unit however it was set (onboarding, settings, sync): on a US phone
// in kg it was a 45 lb bar, "Start with the empty bar: 20.5 kg" (agent round A6).
if (browser) profile.subscribe((p) => equipment.matchUnit(p.weightUnit));
