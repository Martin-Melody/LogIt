// "Plan my weights" (Settings › Training): the one switch for suggested weights. Its value is the progression
// config (none = off, what "Disable suggestions" always did); this store only keeps a copy the screens can read
// straight away, re-read from the config when an account loads (syncPlanning).
import { browser } from "$app/environment";
import { get, writable } from "svelte/store";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { onActiveOwnerChange } from "$lib/data/activeOwner";
import { planningOn as configPlans } from "@logit/core/domain/planning";
import { DEFAULT_PROGRESSION_ALGORITHM_ID } from "@logit/core/progression/localAlgorithmRegistry";
import { setProgressionAlgorithm } from "@logit/core/usecases/progression/getProgressionConfig";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { bumpProgression, progressionRevision } from "$lib/progression/store";

const KEY = "logit:planning:v1";
const read = () => !browser || getAccountItem(KEY) !== "0";

export const planning = writable(read());
onActiveOwnerChange(() => planning.set(read()));

function remember(on: boolean) {
  setAccountItem(KEY, on ? "1" : "0");
  planning.set(on);
  bumpProgression();
}

export const planningOn = () => get(planning);

/** Reads the stored progression config: an account that disabled suggestions before this switch has it off. */
export async function syncPlanning(): Promise<void> {
  let config;
  try {
    config = await getProgressionDeps().progressionRepo.getConfig();
  } catch {
    return; // repos not ready yet: appInit's sync follows
  }
  const on = configPlans(config);
  setAccountItem(KEY, on ? "1" : "0");
  planning.set(on);
}

/** On: the bundled algorithm again (it plans from what's already logged). Off: no algorithm, nothing suggested. */
export async function setPlanning(on: boolean): Promise<void> {
  await setProgressionAlgorithm(on ? DEFAULT_PROGRESSION_ALGORITHM_ID : "", getProgressionDeps());
  remember(on);
}

// Any change to the config (the Progression page, "Train your way", a built algorithm) comes through here.
let first = true;
progressionRevision.subscribe(() => {
  if (first) { first = false; return; }
  void syncPlanning();
});
