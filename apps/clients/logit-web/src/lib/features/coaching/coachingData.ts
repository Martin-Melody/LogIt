import { coachAway } from "./away.svelte";
import { coachTrial } from "$lib/workspace";
import { practice } from "$lib/features/guide/sandbox.svelte";
import { coachApi, awayExcuse, type CheckinInboxItem, type CoachingRequest, type LeftClient, type SentInvite } from "@logit/core/api/coachApi";
import { messagesApi } from "@logit/core/api/messagesApi";
import { getWebCheckinRepo, getWebCoachProgramRepo } from "$lib/deps";
import { clientSummary, type CoachingOverview } from "@logit/core/domain/coachOverview";

// The pure part (summaries, Needs you and its wording) is in core, shared with the coach's phone.
export * from "@logit/core/domain/coachOverview";


/** Everything the Today, Clients and Check-ins pages need, in one go. */
export async function loadCoachingOverview(): Promise<CoachingOverview> {
  const [roster, inbox, schedules, programs, requests, sent, , left] = await Promise.all([
    coachApi.getRoster(),
    coachApi.checkinInbox().catch(() => [] as CheckinInboxItem[]),
    getWebCheckinRepo().listMySchedules(),
    getWebCoachProgramRepo().listMyPrograms(),
    // Requests come through invite links, which are Studio-only: none while trying samples.
    coachTrial() ? Promise.resolve([] as CoachingRequest[]) : coachApi.listRequests().catch(() => [] as CoachingRequest[]),
    coachApi.listSentInvites().catch(() => [] as SentInvite[]),
    coachAway.load(),
    // J16: clients who stopped coaching (real ones only: none while trying samples).
    coachTrial() || practice.on ? Promise.resolve([] as LeftClient[]) : coachApi.leftClients().catch(() => [] as LeftClient[]),
  ]);
  const now = Date.now();
  // Canvas Z7: check-ins due while you were away aren't missed.
  const excuse = awayExcuse(coachAway.value);
  // Practice view: the samples, or everyone else (never both). Programs and schedules
  // nobody was given (templates) belong to both.
  const shown = roster.filter((r) => practice.shows(r.client.isSample));
  const ids = new Set(shown.map((r) => r.client.id));
  const mine = <T extends { recipientUserId?: string | null }>(x: T) => !x.recipientUserId || ids.has(x.recipientUserId);
  const clients = shown.map((r) => clientSummary(r, inbox, schedules, programs, now, excuse));
  return {
    clients,
    inbox: inbox.filter((i) => ids.has(i.clientUserId)),
    schedules: schedules.filter(mine),
    programs: programs.filter(mine),
    requests: requests.filter((r) => practice.shows(r.client.isSample)),
    sent: practice.on ? [] : sent,
    left,
  };
}

/** A list of the coach's clients (coachApi.listClients) as Practice view shows it. */
export function inView<T extends { client: { isSample?: boolean } }>(list: T[]): T[] {
  return list.filter((r) => practice.shows(r.client.isSample));
}

export async function unreadTotal(): Promise<number> {
  const counts = await messagesApi.unreadCounts();
  return counts.reduce((n, c) => n + c.unread, 0);
}
