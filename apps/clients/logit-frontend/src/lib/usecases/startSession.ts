import { withStartingPlace } from "$lib/features/places/sessionPlace";
import { getWorkoutRepo } from "$lib/data/repoProvider";
import { createSession } from "@logit/core/domain/workout";
import { blockWeekFor } from "$lib/features/blocks/blocksStore";

export async function startSession(): Promise<
  ReturnType<typeof createSession>
> {
  const repo = getWorkoutRepo();

  // A free workout in a block with no split takes the block's week (B48: a deload halves what's suggested).
  const bw = await blockWeekFor(null).catch(() => null);
  const session = withStartingPlace({ ...createSession(), ...(bw ? { week: bw.week } : {}) });

  await repo.saveDraftSession(session);

  return session;
}
