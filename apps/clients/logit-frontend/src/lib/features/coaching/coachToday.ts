import { get as getStore } from "svelte/store";
import { profile } from "$lib/stores/profile.store";
// The coach's phone (canvas W6): what needs you, grouped by what you'll do. Replying and a quick
// look at a check-in happen here; building programs, meal plans, forms and payments stay on
// the web, and the phone says so.

import { awayExcuse, coachApi, isRealClient, type CheckinInboxItem, type CoachingRequest, type RosterEntry } from "@logit/core/api/coachApi";
import { clientSummary, needsYou, needsYouDetail, needsYouTitle, NUDGE, QUIET_NUDGE, type NeedsYou } from "@logit/core/domain/coachOverview";
import { getProgramProgress, type CoachProgram } from "@logit/core/domain/CoachProgram";
import { questionsFor, type CheckinSchedule, type CheckinSubmission } from "@logit/core/domain/Checkin";
import { answerText } from "@logit/core/domain/coachCards";
import { getMessagesRepo } from "$lib/data/repoProvider";
import { notificationsApi } from "@logit/core/api/socialApi";
import { createRemoteCheckinRepo } from "@logit/core/data/remote/remoteCheckinRepo";
import { createRemoteCoachProgramRepo } from "@logit/core/data/remote/remoteCoachProgramRepo";

/** A Needs you row: the shared words (core coachOverview), and where tapping goes. */
export type NeedsRow = { key: string; title: string; detail: string; href: string; button?: string; web?: boolean; onTap?: () => Promise<void>;
  /** The client's page: the row itself opens it (mock-up F13). */
  clientHref?: string;
  /** Already nudged in the last three days: the button says so (mock-up F13). */
  nudgedAtMs?: number };
export type CheckinRow = { item: CheckinInboxItem; submission: CheckinSubmission; previous: CheckinSubmission | null; schedule: CheckinSchedule | null; name: string; line: string; roster: RosterEntry };
export type CoachToday = { reply: NeedsRow[]; checkins: CheckinRow[]; decide: NeedsRow[]; known: NeedsRow[]; roster: RosterEntry[]; programs: { clientId: string; program: CoachProgram }[] };

const nameOf = (u: { displayName?: string | null; username: string }) => u.displayName || u.username;
const first = (n: string) => n.split(" ")[0] || n;
const parse = (i: CheckinInboxItem): CheckinSubmission | null => { try { return JSON.parse(i.dataJson) as CheckinSubmission; } catch { return null; } };

/** "Energy 7 · 70.9 kg": the first scale answer and the weight. */
export function checkinGlance(s: CheckinSubmission, schedule: CheckinSchedule | null): string {
  const qs = questionsFor(s, schedule);
  const get = (id: string) => s.answers.find((a) => a.questionId === id);
  const scale = qs.find((q) => q.type === "scale");
  const weight = qs.find((q) => q.type === "weight");
  return [scale ? `${scale.prompt.replace(/\s*\(.*\)$/, "")} ${get(scale.id)?.number ?? "–"}` : "", weight && get(weight.id)?.number != null ? answerText(weight, get(weight.id), getStore(profile).weightUnit) : ""].filter(Boolean).join(" · ") || "Sent";
}

export async function loadCoachToday(webUrl: string, now = Date.now()): Promise<CoachToday> {
  const [roster, inbox, requests, programs, schedules, away, left] = await Promise.all([
    coachApi.getRoster().then((xs) => xs.filter(isRealClient)),
    coachApi.checkinInbox().catch(() => [] as CheckinInboxItem[]),
    coachApi.listRequests().then((xs) => xs.filter(isRealClient)).catch(() => [] as CoachingRequest[]),
    // From the server: programs made on the web aren't kept on the phone.
    createRemoteCoachProgramRepo().listMyPrograms().catch(() => []),
    createRemoteCheckinRepo().listMySchedules().catch(() => []),
    coachApi.getAway().catch(() => null),
    coachApi.leftClients().catch(() => []),
  ]);
  const byRel = new Map(roster.map((r) => [r.relationshipId, r]));
  // The same list the web's Today shows (core coachOverview), laid out for the phone.
  const clients = roster.map((r) => clientSummary(r, inbox, schedules, programs, now, awayExcuse(away)));
  const items = needsYou({ clients, inbox, schedules, programs, requests, sent: [], left }, now);
  const row = (i: NeedsYou, key: string, href: string, extra: Partial<NeedsRow> = {}): NeedsRow => {
    const client = (i as { client?: { id: string } }).client;
    return { key, title: needsYouTitle(i, now), detail: needsYouDetail(i, now), href, ...(client ? { clientHref: `/clients/${client.id}` } : {}), ...extra };
  };
  /** A nudge sent in the last three days: the coach's message that starts as the nudge's draft does. Any other
   * message isn't one (a reply about Thursday hid the Nudge button). */
  const nudged = async (relationshipId: string): Promise<number | undefined> => {
    const starts = [NUDGE, QUIET_NUDGE].map((t) => t.slice(0, 24));
    const last = (await getMessagesRepo().listThread(relationshipId).catch(() => []))
      .filter((m) => m.mine && now - m.createdAtMs < 3 * 86_400_000 && starts.some((t) => m.body?.startsWith(t))).at(-1);
    return last?.createdAtMs;
  };

  const reply: NeedsRow[] = [];
  const decide: NeedsRow[] = [];
  // Nothing to decide (a client left): told, then Got it (21.96).
  const known: NeedsRow[] = [];
  for (const i of items) {
    switch (i.kind) {
      case "message": {
        // On the phone the last thing they wrote says more than "1 unread".
        const thread = await getMessagesRepo().listThread(i.client.relationshipId).catch(() => []);
        const last = thread.filter((m) => !m.mine).at(-1);
        const preview = last ? (last.body ? `"${last.body.length > 48 ? `${last.body.slice(0, 47)}…` : last.body}"` : last.photo ? "Photo" : last.voice ? "Voice message" : "") : "";
        reply.push(row(i, `m:${i.client.id}`, `/messages/${i.client.relationshipId}`, preview ? { detail: preview } : {}));
        break;
      }
      case "waiting": case "lasting-swap":
        reply.push(row(i, `m:${i.client.id}`, `/messages/${i.client.relationshipId}`));
        break;
      case "missed":
        reply.push(row(i, `n:${i.client.id}`, `/messages/${i.client.relationshipId}?draft=${encodeURIComponent(NUDGE)}`, { button: "Nudge", nudgedAtMs: await nudged(i.client.relationshipId) }));
        break;
      case "quiet":
        reply.push(row(i, `q:${i.client.id}`, `/messages/${i.client.relationshipId}?draft=${encodeURIComponent(QUIET_NUDGE)}`, { button: "Nudge", nudgedAtMs: await nudged(i.client.relationshipId) }));
        break;
      case "request": {
        const who = nameOf(i.request.client);
        decide.push(row(i, `r:${i.request.relationshipId}`, `/messages/request/${i.request.relationshipId}?name=${encodeURIComponent(who)}`, { button: "Open" }));
        break;
      }
      case "ending": case "finished":
        decide.push(row(i, `p:${i.client.id}`, `${webUrl}/clients/${i.client.id}/next-block`, { button: "Plan it on the web", web: true }));
        break;
      case "left":
        // J16: a client stopped coaching. Got it clears it here and on the web.
        known.push(row(i, `l:${i.left.notificationId}`, "/clients", { button: "Got it", onTap: () => notificationsApi.markRead([i.left.notificationId]) }));
        break;
      case "weights-found": case "maxes-found":
        decide.push(row(i, `w:${i.client.id}:${i.phase.id}`, `${webUrl}/clients/${i.client.id}?tab=training`, { button: "Check on the web", web: true }));
        break;
    }
  }

  const checkins: CheckinRow[] = inbox
    .filter((i) => i.reviewedAtMs == null && byRel.has(i.relationshipId))
    .sort((a, b) => a.submittedAtMs - b.submittedAtMs)
    .flatMap((i) => {
      const submission = parse(i);
      if (!submission) return [];
      const schedule = schedules.find((s) => s.schedule.id === i.scheduleId)?.schedule ?? null;
      const before = inbox.filter((x) => x.clientUserId === i.clientUserId && x.scheduleId === i.scheduleId && x.submittedAtMs < i.submittedAtMs).sort((a, b) => b.submittedAtMs - a.submittedAtMs)[0];
      const roster = byRel.get(i.relationshipId)!;
      return [{ item: i, submission, previous: before ? parse(before) : null, schedule, name: first(nameOf(roster.client)), line: checkinGlance(submission, schedule), roster }];
    });

  const live = programs.filter((p) => p.recipientUserId && !p.program.archived);
  return { reply, checkins, decide, known, roster, programs: live.map((p) => ({ clientId: p.recipientUserId!, program: p.program })) };
}

/** "Upper/Lower, week 2 of 8 · 1 of 4 sessions this week" for a client's conversation header. */
export function clientLine(roster: RosterEntry, program: CoachProgram | null, now = Date.now()): string {
  const p = program ? getProgramProgress(program, now) : null;
  const days = p?.status === "running" ? (program!.weeks.find((w) => w.weekNumber === p.weekNumber)?.days.length ?? 0) : 0;
  const parts = [p?.status === "running" ? `${program!.name}, week ${p.weekNumber} of ${program!.weeks.length}` : "", roster.sharing?.workouts === false ? "" : `${roster.sessions7d}${days ? ` of ${days}` : ""} session${roster.sessions7d === 1 && !days ? "" : "s"} in the last 7 days`];
  return parts.filter(Boolean).join(" · ");
}
