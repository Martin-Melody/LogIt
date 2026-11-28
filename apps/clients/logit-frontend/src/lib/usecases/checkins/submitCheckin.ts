import { getCheckinRepo } from "$lib/data/repoProvider";
import { pushCheckinSubmission } from "$lib/sync/syncService";
import { checkinBodyweightKg, type CheckinSubmission } from "@logit/core/domain/Checkin";
import { saveBodyweight } from "$lib/features/bodyweight/bodyweight";

/** Persist a check-in submission (draft or submitted) locally, then sync it to the coach
 * (queued if offline). The submission carries its own updatedAtMs. A sent bodyweight is
 * logged as today's weigh-in. */
export async function saveCheckinSubmission(submission: CheckinSubmission): Promise<void> {
  await getCheckinRepo().saveSubmission(submission);
  pushCheckinSubmission(submission);
  // The bodyweight they sent is that day's weigh-in, so Progress and the coach's week agree.
  const kg = checkinBodyweightKg(submission);
  if (kg != null) await saveBodyweight(kg, "kg").catch(() => {});
}
