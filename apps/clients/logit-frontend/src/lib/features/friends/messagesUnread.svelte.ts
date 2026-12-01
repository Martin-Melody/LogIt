// How many conversations have something unread, for the Messages button in the top bar: chats
// with people (message requests never count, as on Instagram) plus coach threads, plus a coach's offer
// waiting for an answer (21.60: it lives under Requests, which otherwise doesn't count).
import { dmApi } from "@logit/core/api/dmApi";
import { coachApi } from "@logit/core/api/coachApi";
import { offerStateNow } from "@logit/core/domain/coachRequest";
import { authStore } from "$lib/api/authStore.svelte";
import { getMessagesRepo } from "$lib/data/repoProvider";

export const messagesUnread = $state({ count: 0 });

/** `pull`: fetch new coach messages first (they reach the phone by sync), e.g. when a push came in. */
export async function refreshMessagesUnread(pull = false): Promise<void> {
  if (!authStore.isAuthenticated) {
    messagesUnread.count = 0;
    return;
  }
  if (pull) await import("$lib/sync/syncService").then((m) => m.pullAndMergeMessages()).catch(() => {});
  const [chats, coach, offers] = await Promise.all([
    dmApi.unread().then((u) => u.chats).catch(() => null),
    getMessagesRepo().unreadCount().catch(() => 0),
    coachApi.listMyRequests().then((rs) => rs.filter((r) => r.offer && offerStateNow(r.offer, Date.now()) === "open").length).catch(() => 0),
  ]);
  if (chats !== null) messagesUnread.count = chats + (coach > 0 ? 1 : 0) + offers;
}
