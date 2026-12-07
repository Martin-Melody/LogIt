import { getSplitRepo } from "$lib/data/repoProvider";
import { activeSplit } from "$lib/stores/activeSplit.store";
import { getSplit } from "./getSplit";

export async function setActiveSplit(id: string | null): Promise<void> {
  await getSplitRepo().setActiveSplitId(id);
  // The active split rides on the profile: without this push another phone or the web kept the old one
  // until something else changed the profile (round 29).
  void import("$lib/sync/syncService").then((m) => m.pushNavConfig()).catch(() => {});

  if (!id) {
    activeSplit.clear();
    return;
  }

  const split = await getSplit(id);
  activeSplit.set(split);
}
