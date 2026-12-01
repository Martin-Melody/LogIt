// A coach's clients at a glance and what needs them (canvas T2, W1, W6): one list for the web's Today and the
// coach's phone, so both say the same thing about the same client.
import { PROGRAM_END_SHOWN_MS, programEndedAt } from "./programEnd";
import { SHARE_ALL, awayExcuse, type CheckinInboxItem, type LeftClient, type CoachingRequest, type RosterEntry, type SentInvite, type Sharing } from "../api/coachApi";
import { getProgramProgress, handoffDue, maxTestDue, type CoachProgram, type ProgramPhase } from "./CoachProgram";
import { missedCheckin, type CheckinSchedule, type CheckinSubmission } from "./Checkin";
import type { MyCoachProgram } from "../data/coachProgramRepo";
import type { MyCheckinSchedule } from "../data/checkinRepo";
import { offerStateNow } from "./coachRequest";
import { ago, daysBetween, weekdayDate, when } from "./coachFormat";

const DAY = 86_400_000;

/** A client's program copy and where they are in it. */
export type ProgramStatus = {
  program: CoachProgram;
  /** "running" week n of total, "scheduled" from a date, "waiting" for Start, "finished". */
  state: "running" | "scheduled" | "waiting" | "finished";
  week: number | null;
  totalWeeks: number;
  startsAtMs: number | null;
  /** Planned sessions a week (days in the current or first week). */
  daysPerWeek: number;
  /** When the last week ends (epoch ms), while running. */
  endsAtMs: number | null;
};

export type ClientSummary = {
  /** Their last program ended lately and nothing came after it (decision 8): the coach plans what's next. */
  finished: { program: CoachProgram; endedAtMs: number } | null;
  relationshipId: string;
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  /** A sandbox sample client. */
  isSample: boolean;
  sharing: Sharing;
  since: string | null;
  sessions7d: number;
  /** Canvas K3: their answers when they asked to be coached. */
  answers: import("@logit/core/domain/coachRequest").RequestAnswer[];
  /** Canvas W1: days of the last 7 with food logged (null: not shared). */
  foodDays7d: number | null;
  lastSessionAtMs: number | null;
  unread: number;
  program: ProgramStatus | null;
  /** Submitted check-ins from this client not yet reviewed. */
  toReview: CheckinInboxItem[];
  lastCheckinAtMs: number | null;
  missed: { schedule: CheckinSchedule; dueMs: number; inARow?: number } | null;
  scheduleCount: number;
  /** Their first message since your last reply (canvas Z2). */
  waitingSinceMs: number | null;
  lastCoachMessageMs?: number | null;
  /** You paused coaching until then (canvas E1). */
  pausedUntil: string | null;
  /** Coaching ends then (they stopped, or moved coach). */
  endsAt: string | null;
  /** Canvas Q8: an unread "for the rest of the program" swap. */
  lastingSwap: boolean;
  /** Canvas PG8: what they said about each plugin your programs use. */
  pluginConsent: import("@logit/core/api/coachApi").PluginConsent;
};

export type CoachingOverview = {
  clients: ClientSummary[];
  inbox: CheckinInboxItem[];
  schedules: MyCheckinSchedule[];
  programs: MyCoachProgram[];
  requests: CoachingRequest[];
  sent: SentInvite[];
  /** Clients who stopped coaching, until the coach says Got it (J16). */
  left?: LeftClient[];
};

export function programStatus(program: CoachProgram, now = Date.now()): ProgramStatus {
  const p = getProgramProgress(program, now);
  const totalWeeks = program.weeks.length;
  const weekDays = (n: number) => program.weeks.find((w) => w.weekNumber === n)?.days.length ?? 0;
  const base = { program, totalWeeks, startsAtMs: null, endsAtMs: null };
  switch (p.status) {
    case "running": {
      const start = program.startMode === "fixed-date" ? program.startDateMs! : program.clientStartedAtMs!;
      return { ...base, state: "running", week: p.weekNumber, daysPerWeek: weekDays(p.weekNumber), endsAtMs: start + totalWeeks * 7 * DAY };
    }
    case "scheduled":
      return { ...base, state: "scheduled", week: null, daysPerWeek: weekDays(1), startsAtMs: p.startsAtMs };
    case "not-started":
      return { ...base, state: "waiting", week: null, daysPerWeek: weekDays(1) };
    default:
      return { ...base, state: "finished", week: null, daysPerWeek: 0 };
  }
}

/** The program a client is on now: running first, then the next one scheduled, then one
 * waiting for Start. Archived (ended) and finished ones don't count. */
/** When a program from you ends (or ended): its start plus its weeks; null before it starts. */
export function programEndMs(program: CoachProgram): number | null {
  const start = program.startMode === "fixed-date" ? program.startDateMs : program.clientStartedAtMs;
  return start ? start + program.weeks.length * 7 * DAY : null;
}

export function currentProgram(programs: CoachProgram[], now = Date.now()): ProgramStatus | null {
  const order = { running: 0, scheduled: 1, waiting: 2, finished: 3 } as const;
  const live = programs
    .filter((p) => !p.archived)
    .map((p) => programStatus(p, now))
    .filter((s) => s.state !== "finished")
    .sort((a, b) => order[a.state] - order[b.state] || b.program.updatedAtMs - a.program.updatedAtMs);
  return live[0] ?? null;
}

/** The program that ended in the last two weeks, while nothing newer is on or waiting. */
export function justFinished(programs: CoachProgram[], now = Date.now()): { program: CoachProgram; endedAtMs: number } | null {
  if (currentProgram(programs, now)) return null;
  return programs
    .filter((p) => !p.archived)
    .map((program) => ({ program, endedAtMs: programEndedAt(program, [], now) }))
    .filter((x): x is { program: CoachProgram; endedAtMs: number } => x.endedAtMs != null && now - x.endedAtMs < PROGRAM_END_SHOWN_MS)
    .sort((a, b) => b.endedAtMs - a.endedAtMs)[0] ?? null;
}

export function parseSubmission(item: CheckinInboxItem): CheckinSubmission | null {
  try {
    return JSON.parse(item.dataJson) as CheckinSubmission;
  } catch {
    return null;
  }
}

export function clientSummary(
  r: RosterEntry,
  inbox: CheckinInboxItem[],
  schedules: MyCheckinSchedule[],
  programs: MyCoachProgram[],
  now: number,
  excuse: ReturnType<typeof awayExcuse> = null,
): ClientSummary {
  const sharing = r.sharing ?? SHARE_ALL;
  const mine = inbox.filter((i) => i.clientUserId === r.client.id);
  const subs = mine.map(parseSubmission).filter((s): s is CheckinSubmission => s != null);
  const clientSchedules = schedules.filter((s) => s.recipientUserId === r.client.id && !s.schedule.archived);
  let missed: ClientSummary["missed"] = null;
  // Paused by you: check-ins due meanwhile aren't missed.
  const paused = !!r.pausedUntil && Date.parse(r.pausedUntil) > now;
  if (sharing.checkins && !paused) {
    for (const s of clientSchedules) {
      const m = missedCheckin(s.schedule, subs, now, excuse);
      if (m && (!missed || m.dueMs > missed.dueMs)) missed = { schedule: s.schedule, dueMs: m.dueMs, inARow: missedInARow(s.schedule, subs, m.periodIndex) };
    }
  }
  return {
    relationshipId: r.relationshipId,
    id: r.client.id,
    username: r.client.username,
    name: r.client.displayName || r.client.username,
    avatarUrl: r.client.avatarUrl,
    isSample: !!r.client.isSample,
    sharing,
    since: r.since ?? null,
    sessions7d: r.sessions7d,
    foodDays7d: r.foodDays7d ?? null,
    answers: r.answers ?? [],
    lastSessionAtMs: r.lastSessionAtMs,
    unread: r.unreadFromClient,
    lastingSwap: !!r.lastingSwap,
    pluginConsent: r.pluginConsent ?? {},
    program: currentProgram(
      programs.filter((p) => p.recipientUserId === r.client.id).map((p) => p.program),
      now,
    ),
    finished: justFinished(programs.filter((p) => p.recipientUserId === r.client.id).map((p) => p.program), now),
    toReview: mine.filter((i) => i.reviewedAtMs == null),
    lastCheckinAtMs: r.lastCheckinSubmittedAtMs,
    missed,
    scheduleCount: clientSchedules.length,
    waitingSinceMs: r.waitingSinceMs ?? null,
    lastCoachMessageMs: r.lastCoachMessageMs ?? null,
    pausedUntil: r.pausedUntil ?? null,
    endsAt: r.endsAt ?? null,
  };
}

/** Things waiting for the coach, newest first. */
export type NeedsYou =
  | { kind: "checkin"; at: number; client: ClientSummary; item: CheckinInboxItem }
  | { kind: "message"; at: number; client: ClientSummary }
  | { kind: "missed"; at: number; client: ClientSummary; dueMs: number }
  | { kind: "quiet"; at: number; client: ClientSummary; days: number }
  | { kind: "ending"; at: number; client: ClientSummary; program: ProgramStatus }
  // Decision 8: their program is over and nothing came after it.
  | { kind: "finished"; at: number; client: ClientSummary; program: CoachProgram }
  | { kind: "request"; at: number; request: CoachingRequest }
  // J16: a client stopped coaching; the conversation went with it, so this is where the coach hears.
  | { kind: "left"; at: number; left: LeftClient }
  // Canvas Z2: a client has waited 5+ days for a reply (at 7 they can stop with a refund).
  | { kind: "waiting"; at: number; client: ClientSummary; days: number }
  // Canvas Q8: a client changed an exercise for the rest of the program.
  | { kind: "lasting-swap"; at: number; client: ClientSummary }
  // Canvas SP4: a phase that finds weights is done; check the numbers the next phase starts from.
  | { kind: "weights-found"; at: number; client: ClientSummary; program: ProgramStatus; phase: ProgramPhase }
  // Canvas PX4: a max test is done; how far they've come.
  | { kind: "maxes-found"; at: number; client: ClientSummary; program: ProgramStatus; phase: ProgramPhase };

export function needsYou(o: CoachingOverview, now = Date.now()): NeedsYou[] {
  const out: NeedsYou[] = [];
  for (const c of o.clients) {
    for (const item of c.toReview) out.push({ kind: "checkin", at: item.submittedAtMs, client: c, item });
    const waitedDays = c.waitingSinceMs ? Math.floor((now - c.waitingSinceMs) / DAY) : 0;
    if (waitedDays >= 5) out.push({ kind: "waiting", at: c.waitingSinceMs!, client: c, days: waitedDays });
    else if (c.lastingSwap) out.push({ kind: "lasting-swap", at: now, client: c });
    // Until they get an answer, not just until it's read: "I'm going to stop" left the list on opening (agent round 26).
    else if (c.unread > 0 || c.waitingSinceMs != null) out.push({ kind: "message", at: now, client: c });
    // Messaged since it was due (a nudge): handled until the next one is missed (agent round 26, Tom stayed on the list).
    const nudgedAfter = (ms: number) => (c.lastCoachMessageMs ?? 0) >= ms;
    if (c.missed && !nudgedAfter(c.missed.dueMs)) out.push({ kind: "missed", at: c.missed.dueMs, client: c, dueMs: c.missed.dueMs });
    const p = c.program;
    // Gone quiet (Martin, 2026-12-01, call 5): a program running and no workout for a week. Today said
    // "Nothing waiting" while a client missed two sessions and went silent over Christmas.
    const paused = !!c.pausedUntil && Date.parse(c.pausedUntil) > now;
    const since = c.lastSessionAtMs ?? p?.startsAtMs ?? null;
    const quietDays = since != null ? Math.floor((now - since) / DAY) : 0;
    if (p?.state === "running" && c.sharing.workouts && !paused && quietDays >= QUIET_DAYS && !nudgedAfter(since! + QUIET_DAYS * DAY)) {
      out.push({ kind: "quiet", at: since! + QUIET_DAYS * DAY, client: c, days: quietDays });
    }
    const found = p?.state === "running" && p.week != null ? handoffDue(p.program, p.week) : null;
    if (found) out.push({ kind: "weights-found", at: now, client: c, program: p!, phase: found });
    const maxed = p?.state === "running" && p.week != null ? maxTestDue(p.program, p.week) : null;
    if (maxed) out.push({ kind: "maxes-found", at: now, client: c, program: p!, phase: maxed });
    if (c.finished) out.push({ kind: "finished", at: c.finished.endedAtMs, client: c, program: c.finished.program });
    if (p?.state === "running" && p.endsAtMs != null && p.endsAtMs - now <= 7 * DAY) {
      out.push({ kind: "ending", at: p.endsAtMs - 7 * DAY, client: c, program: p });
    }
  }
  // A request needs you while it's unanswered or its offer ran out; not while an offer is out or
  // they're on the waiting list (canvas C1, C4).
  for (const r of o.requests) {
    const stage = r.stage ?? "asked";
    const ranOut = stage === "offered" && r.offer && offerStateNow(r.offer, now) === "expired";
    if (stage === "asked" || ranOut) out.push({ kind: "request", at: Date.parse(r.requestedAt), request: r });
  }
  for (const l of o.left ?? []) out.push({ kind: "left", at: l.atMs, left: l });
  return out.sort((a, b) => b.at - a.at);
}

/** A client's program in one line, the same in the Clients list, their page and the hover card:
 * "Strength 4, week 2 of 4", "Strength 4, starts Mon", "Strength 4, not started yet"; null without one. */
export function programLine(p: ProgramStatus | null, now = Date.now()): string | null {
  if (!p) return null;
  if (p.state === "running") return `${p.program.name}, week ${p.week} of ${p.totalWeeks}`;
  if (p.state === "scheduled") return `${p.program.name}, starts ${when(p.startsAtMs!, now)}`;
  if (p.state === "finished") return `${p.program.name}, finished`;
  return `${p.program.name}, not started yet`;
}

/** Periods in a row with nothing sent, back from `last` (up to 8): "1 day late" read as one when three were
 * missed (agent round 23, N4). */
function missedInARow(s: CheckinSchedule, subs: CheckinSubmission[], last: number): number {
  let n = 0;
  for (let p = last; p >= 0 && n < 8; p--) {
    if (subs.some((x) => x.scheduleId === s.id && x.periodIndex === p && x.submittedAtMs !== undefined)) break;
    n++;
  }
  return n;
}

/** The message a "Nudge" starts with. */
export const NUDGE = "Hi! Just a reminder your check-in is waiting. Fill it in when you get a minute.";
/** Days with no workout, while a program runs, before Needs you says so. */
export const QUIET_DAYS = 7;
/** The message a nudge to a quiet client starts with. */
export const QUIET_NUDGE = "Hi! Haven't seen a workout from you in a while. Everything OK?";

/** A Needs you item's first line. */
export function needsYouTitle(i: NeedsYou, now = Date.now()): string {
  switch (i.kind) {
    case "checkin": return `${i.client.name} sent a check-in`;
    case "message": return `${i.client.name} messaged you`;
    case "lasting-swap": return `${i.client.name} changed an exercise for the rest of the program`;
    // Due from the phase's last week, so the coach can check before the next one: while that week runs it isn't done yet.
    case "weights-found": return (i.program.week ?? 0) > i.phase.weeks.to ? `${i.client.name} found their weights` : `${i.client.name} is finding their weights`;
    case "maxes-found": return (i.program.week ?? 0) > i.phase.weeks.to ? `${i.client.name} found their maxes` : `${i.client.name} is testing their maxes`;
    case "waiting": return `${i.client.name} has waited ${i.days} days for a reply`;
    case "missed": {
      const row = i.client.missed?.inARow ?? 1;
      if (row > 1) return `${i.client.name} has missed ${row} check-ins in a row`;
      const late = daysBetween(i.dueMs, now);
      return `${i.client.name}'s check-in is ${late <= 0 ? "due" : `${late} day${late === 1 ? "" : "s"} late`}`;
    }
    case "quiet": return `${i.client.name} hasn't trained in ${i.days} days`;
    case "finished": return `${i.client.name} finished ${i.program.name}`;
    case "ending": return `${i.client.name}'s program ends ${when(i.program.endsAtMs!, now) === "today" ? "today" : `on ${weekdayDate(i.program.endsAtMs!)}`}`;
    case "request": {
      const n = i.request.client.displayName || i.request.client.username;
      return i.request.stage === "offered" ? `${n}'s offer ran out` : `${n} asked you to coach them`;
    }
    case "left": return `${i.left.client.displayName || i.left.client.username} stopped coaching`;
  }
}

/** A Needs you item's second line. */
export function needsYouDetail(i: NeedsYou, now = Date.now()): string {
  switch (i.kind) {
    case "checkin": return `Check-in · ${ago(i.item.submittedAtMs, now)}`;
    case "message": return i.client.unread > 0 ? `${i.client.unread} unread` : "Not answered yet";
    case "lasting-swap": return "Keep it, or put it back";
    case "weights-found": return (i.program.week ?? 0) > i.phase.weeks.to
      ? `Applied without your check · week ${i.phase.weeks.to + 1} plans from what they found`
      : `${i.phase.name} ends this week · week ${i.phase.weeks.to + 1} plans from what they find`;
    case "maxes-found": return (i.program.week ?? 0) > i.phase.weeks.to ? `${i.phase.name} is done · see how far they've come` : `${i.phase.name} ends this week`;
    case "waiting": return i.days >= 7 ? "They can now stop coaching with a refund" : "After 7 days they can stop coaching with a refund";
    case "missed": return `${i.client.sessions7d} session${i.client.sessions7d === 1 ? "" : "s"} in the last 7 days`;
    case "quiet": return i.client.program?.week != null ? `${i.client.program.program.name}, week ${i.client.program.week} of ${i.client.program.totalWeeks}` : "Nothing logged since their program started";
    case "ending": return `${i.program.program.name}, week ${i.program.week} of ${i.program.totalWeeks}`;
    case "finished": return `${i.program.weeks.length} ${i.program.weeks.length === 1 ? "week" : "weeks"} · nothing sent after it yet`;
    case "request": return `${i.request.linkName ? `Via "${i.request.linkName}"` : "From your profile"} · ${ago(Date.parse(i.request.requestedAt), now)}`;
    case "left": return `${ago(i.left.atMs, now)} · they no longer share anything with you`;
  }
}
