// Runs the coach sandbox's sample clients against the API. The coach's app (web or phone)
// calls runSampleClients() every few seconds while the sandbox exists; each sample is signed
// in with a short-lived token and uses the normal client calls. What they do is decided by
// planSampleActions() in sandbox.ts.

import { apiClient, withToken } from "../api/client";
import { coachApi, coachApiFor } from "../api/coachApi";
import { checkinApi, checkinApiFor } from "../api/checkinApi";
import { coachProgramApi, coachProgramApiFor } from "../api/coachProgramApi";
import { messagesApi, messagesApiFor } from "../api/messagesApi";
import { sandboxApi, type SandboxClient } from "../api/sandboxApi";
import { syncApiFor } from "../api/syncApi";
import { checkinSubmissionDto, nutritionRowDto, sessionDto } from "../api/syncDtos";
import type { CheckinSchedule, CheckinSubmission } from "../domain/Checkin";
import { parseProgram, type CoachProgram } from "../domain/CoachProgram";
import { createId } from "../domain/ids";
import type { WorkoutSession } from "../domain/workout";
import { SAMPLE_CLIENTS, planSampleActions, sampleLibrary, sampleSpec, sampleStory, type SampleKey, type SampleAction } from "./sandbox";
import { offerStateNow } from "../domain/coachRequest";
import { sampleAnswers } from "./sandbox";

const TOKEN_TTL_MS = 10 * 60_000;
const tokens = new Map<string, { token: string; at: number }>();

async function as(userId: string) {
  const cached = tokens.get(userId);
  let token = cached && Date.now() - cached.at < TOKEN_TTL_MS ? cached.token : null;
  if (!token) {
    token = await sandboxApi.token(userId);
    tokens.set(userId, { token, at: Date.now() });
  }
  const f = withToken(token);
  return {
    sync: syncApiFor(f), coach: coachApiFor(f), programs: coachProgramApiFor(f),
    checkins: checkinApiFor(f), messages: messagesApiFor(f),
  };
}

const parse = <T>(rows: { dataJson: string | null; deletedAtMs?: number | null }[]): T[] =>
  rows.filter((r) => r.dataJson && !r.deletedAtMs).map((r) => JSON.parse(r.dataJson!) as T);

/** Adds Niamh, Conor and Dara with their story so far (sandbox.ts sampleStory): their own app's history pushed as
 * them; your program, form, reviews and messages saved as you, dated in the past. */
export async function addSampleClients(now = Date.now()): Promise<SandboxClient[]> {
  const created = await sandboxApi.create(
    SAMPLE_CLIENTS.map((s) => ({ key: s.key, displayName: s.displayName, active: s.active, sharing: s.sharing, sinceDaysAgo: s.sinceDaysAgo })),
  );
  const coachId = apiClient.getUser()?.id;
  // Your other templates: one to give Niamh, one archived.
  for (const t of sampleLibrary()) await coachProgramApi.upsert({ programId: t.id, dataJson: JSON.stringify(t), updatedAtMs: t.updatedAtMs }).catch(() => null);
  for (const c of created) {
    const story = sampleStory(c.key as SampleKey, now);
    const api = await as(c.userId);
    // As you: the program (yours, and their copy) and the weekly form, before the workouts that follow them.
    if (story.program) {
      const { template, copy } = story.program;
      await coachProgramApi.upsert({ programId: template.id, dataJson: JSON.stringify(template), updatedAtMs: template.updatedAtMs });
      await coachProgramApi.upsert({ programId: copy.id, dataJson: JSON.stringify(copy), updatedAtMs: copy.updatedAtMs, recipientUsername: c.username });
    }
    if (story.form) {
      const { template, copy } = story.form;
      await checkinApi.upsert({ scheduleId: template.id, dataJson: JSON.stringify(template), updatedAtMs: template.updatedAtMs });
      await checkinApi.upsert({ scheduleId: copy.id, dataJson: JSON.stringify(copy), updatedAtMs: copy.updatedAtMs, recipientUsername: c.username });
    }
    // As them: what their app has.
    const sessions = story.sessions.map((s) => (s.source?.kind === "program" && coachId ? { ...s, source: { ...s.source, coachId } } : s));
    if (sessions.length) await api.sync.pushSessions(sessions.map(sessionDto));
    if (story.days.length) await api.sync.pushNutritionDays(story.days.map((d) => nutritionRowDto(d.id, d)));
    if (story.weights.length) await api.sync.pushWeightEntries(story.weights.map((w) => nutritionRowDto(w.id, w)));
    if (story.checkins.length) await api.sync.pushCheckinSubmissions(story.checkins.map((x) => checkinSubmissionDto(x.submission)));
    // As you: the check-ins you reviewed, then the conversation, each message on its own date.
    for (const x of story.checkins) {
      if (x.review) await coachApi.setCheckinReviewed(c.userId, x.submission.id, true, x.review.reply, x.review.atMs).catch(() => null);
    }
    if (c.relationshipId && story.thread.length) {
      for (const m of story.thread) {
        const card = m.checkinReplyTo && story.form
          ? { kind: "checkin-reply" as const, cardJson: JSON.stringify({ scheduleName: story.form.copy.name, periodStartMs: m.checkinReplyTo.periodStartMs, submissionId: m.checkinReplyTo.id }) }
          : {};
        const msg = { relationshipId: c.relationshipId, messageId: createId("msg"), body: m.body, createdAtMs: m.atMs, ...card };
        await (m.from === "coach" ? messagesApi : api.messages).send(msg).catch(() => null);
      }
      // Read up to your last word: what came after it is waiting for you, as a real unanswered message would be.
      const lastCoach = story.thread.filter((m) => m.from === "coach").at(-1)?.atMs;
      if (lastCoach) await messagesApi.markRead(c.relationshipId, lastCoach).catch(() => {});
      await api.messages.markRead(c.relationshipId, story.thread.at(-1)!.atMs).catch(() => {});
    }
  }
  return created;
}

export async function removeSampleClients(): Promise<number> {
  tokens.clear();
  return sandboxApi.remove();
}

/** Remove and add again: back to the starting history. */
export async function resetSampleClients(now = Date.now()): Promise<SandboxClient[]> {
  await removeSampleClients();
  return addSampleClients(now);
}

/**
 * "Try it as Niamh" (canvas V3): Niamh asks through this link now, answering the coach's
 * questions, so the coach sees exactly what a real request looks like. Null when she can't
 * (she has asked already, or there's no Niamh).
 */
export async function sampleAsksThrough(code: string): Promise<string | null> {
  const niamh = (await sandboxApi.list()).find((c) => c.key === "niamh");
  if (!niamh || niamh.status !== "None") return null;
  const api = await as(niamh.userId);
  const coach = apiClient.getUser()?.username;
  const questions = coach ? (await api.coach.askInfo(coach).catch(() => null))?.questions : null;
  const spec = sampleSpec("niamh")!;
  await api.coach.requestCoaching(code, spec.sharing, questions ? sampleAnswers(questions) : undefined);
  return niamh.displayName;
}

let running: Promise<number> | null = null;

/** One round: every sample client looks at its state and acts. Returns how many things they did. */
/**
 * "Answer as Niamh" (canvas V2): the coach writes what a sample client says, sent with the
 * sample's own token, so it arrives as a message from them like a real client's would.
 */
export async function sampleSays(userId: string, relationshipId: string, body: string, now = Date.now()): Promise<void> {
  const api = await as(userId);
  await api.messages.send({ relationshipId, messageId: createId("msg"), body, createdAtMs: now });
}

export function runSampleClients(now = Date.now()): Promise<number> {
  // Never two rounds at once, or a sample could answer the same message twice.
  running ??= runOnce(now).finally(() => { running = null; });
  return running;
}

async function runOnce(now: number): Promise<number> {
  const clients = await sandboxApi.list();
  if (clients.length === 0) return 0;
  const needLinks = clients.some((c) => c.status === "None");
  // Trying Studio, links are real but not live: Niamh can still use them (canvas V3).
  const activeLinkCodes = needLinks
    ? (await coachApi.listLinks().catch(() => [])).filter((l) => l.state === "active").map((l) => l.code)
    : [];

  let acted = 0;
  for (const c of clients) {
    const spec = sampleSpec(c.key);
    if (!spec) continue;
    const api = await as(c.userId);
    let state = {
      key: spec.key, status: c.status, activeLinkCodes,
      programs: [] as (CoachProgram & { startedAtMs?: number | null })[],
      sessions: [] as WorkoutSession[], schedules: [] as CheckinSchedule[], submissions: [] as CheckinSubmission[],
      thread: [] as Awaited<ReturnType<typeof api.messages.list>>, coachId: "", openOfferId: null as string | null,
    };
    let relationshipId: string | null = null;
    if (c.status === "Pending") {
      const mine = await api.coach.listMyRequests().catch(() => []);
      const offer = mine.map((r) => r.offer).find((o) => o && offerStateNow(o, now) === "open");
      state = { ...state, openOfferId: offer?.card.offerId ?? null };
    }
    if (c.status === "Active") {
      const [programs, sessions, schedules, submissions, coaches] = await Promise.all([
        api.programs.pullAssigned(0),
        api.sync.pullSessions(0),
        api.checkins.pullAssigned(0),
        api.sync.pullCheckinSubmissions(0),
        api.coach.listCoaches(),
      ]);
      const coach = coaches[0];
      relationshipId = coach?.relationshipId ?? null;
      state = {
        ...state,
        coachId: coach?.coach.id ?? "",
        programs: programs.filter((p) => p.dataJson && !p.deletedAtMs)
          .map((p) => ({ ...parseProgram(p.dataJson!), startedAtMs: p.startedAtMs })),
        sessions: parse<WorkoutSession>(sessions.sessions),
        schedules: parse<CheckinSchedule>(schedules),
        submissions: parse<CheckinSubmission>(submissions.submissions),
        thread: relationshipId
          ? (await api.messages.list(relationshipId)).sort((a, b) => a.createdAtMs - b.createdAtMs)
          : [],
      };
    }
    for (const action of planSampleActions(state, now)) {
      await perform(api, action, spec.sharing, relationshipId, now);
      acted++;
    }
  }
  return acted;
}

async function perform(
  api: Awaited<ReturnType<typeof as>>, action: SampleAction,
  sharing: Parameters<typeof api.coach.requestCoaching>[1], relationshipId: string | null, now: number,
) {
  switch (action.kind) {
    case "request": {
      // She answers whatever the coach asks, as a real person would.
      const coach = apiClient.getUser()?.username;
      const questions = coach ? (await api.coach.askInfo(coach).catch(() => null))?.questions : null;
      await api.coach.requestCoaching(action.code, sharing, questions ? sampleAnswers(questions) : undefined);
      break;
    }
    case "start": await api.programs.startAssigned(action.programId, action.startedAtMs); break;
    case "log": await api.sync.pushSessions([sessionDto(action.session)]); break;
    case "submit": await api.sync.pushCheckinSubmissions([checkinSubmissionDto(action.submission)]); break;
    case "take": await api.coach.takeOffer(action.offerId); break;
    case "reply":
      if (relationshipId) await api.messages.send({ relationshipId, messageId: createId("msg"), body: action.body, createdAtMs: now });
      break;
  }
}
