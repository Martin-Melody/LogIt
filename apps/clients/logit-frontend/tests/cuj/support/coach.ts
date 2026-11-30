// The coach's side of a client journey, done straight on the server (J7 is the client's journey; J8 is the
// coach's, on the web). Talks to the journey APIs' "cloud" server (scripts/journey-apis.sh).
import { API } from "./journey";

const ADMIN_KEY = process.env.JOURNEY_ADMIN_KEY ?? "dev-admin-key";

async function call<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, ...rest } = init;
  const res = await fetch(`${API}${path}`, {
    ...rest,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers as Record<string, string>) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${rest.method ?? "GET"} ${path}: ${res.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export function newName(label: string) {
  return `${label}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toLowerCase();
}

/** A coach on Studio with an invite link (free, no package). */
export async function createCoach(displayName = "Pat Coach") {
  const username = newName("pat");
  const reg = await call<{ accessToken: string; user: { id: string } }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email: `${username}@journey.test`, password: "journey-pass-123", displayName }),
  });
  await call(`/admin/api/users/${reg.user.id}`, { method: "PATCH", headers: { "X-Admin-Key": ADMIN_KEY }, body: JSON.stringify({ tier: "Studio" }) });
  const token = reg.accessToken;
  const link = await call<{ code: string }>("/coach/links", { method: "POST", token, body: JSON.stringify({ name: "Start", payAndStart: false }) });
  return { username, token, code: link.code };
}

/** A Studio account with nothing set up: no link, no program (J9 sets those up on the web). */
export async function createStudioAccount(displayName = "Pat Coach") {
  const username = newName("pat");
  const reg = await call<{ accessToken: string; user: { id: string } }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email: `${username}@journey.test`, password: "journey-pass-123", displayName }),
  });
  // Stands in for buying Studio: payments are a journey of their own, later.
  await call(`/admin/api/users/${reg.user.id}`, { method: "PATCH", headers: { "X-Admin-Key": ADMIN_KEY }, body: JSON.stringify({ tier: "Studio" }) });
  return { username, token: reg.accessToken };
}

const SHARE_ALL = { workouts: true, checkins: true, nutrition: true, bodyweight: true, photos: true, habits: true };

/** The client takes the spot the coach offered (no payment through LogIt). */
export async function clientTakesOffer(client: { token: string; relationshipId: string }) {
  const { requests } = await call<{ requests: { relationshipId: string; offer?: { card: { offerId: string } } | null }[] }>("/coach/requests/mine", { token: client.token });
  const offer = requests.find((r) => r.relationshipId === client.relationshipId)?.offer;
  if (!offer) throw new Error(`No offer for ${client.relationshipId}: ${JSON.stringify(requests)}`);
  await call(`/coach/offers/${offer.card.offerId}/take`, { method: "POST", token: client.token, body: JSON.stringify({ sharing: SHARE_ALL, agreed: true }) });
}

/** A client who asked on their phone takes the coach's offer, as the website's /take page does (signs in first). */
export async function clientTakesOfferAs(username: string) {
  const login = await call<{ accessToken: string }>("/auth/login", { method: "POST", body: JSON.stringify({ usernameOrEmail: username, password: "journey-pass-123" }) });
  const { requests } = await call<{ requests: { relationshipId: string; offer?: { card: { offerId: string } } | null }[] }>("/coach/requests/mine", { token: login.accessToken });
  const withOffer = requests.find((r) => r.offer);
  if (!withOffer) throw new Error(`No offer for ${username}: ${JSON.stringify(requests)}`);
  await clientTakesOffer({ token: login.accessToken, relationshipId: withOffer.relationshipId });
}

/** The coach says yes to the request waiting from `clientUsername`. */
export async function acceptRequest(coach: { token: string }, clientUsername: string) {
  const { requests } = await call<{ requests: { relationshipId: string; client: { username: string } }[] }>("/coach/requests", { token: coach.token });
  const req = requests.find((r) => r.client.username === clientUsername);
  if (!req) throw new Error(`No request from ${clientUsername}: ${JSON.stringify(requests)}`);
  await call(`/coach/requests/${req.relationshipId}/accept`, { method: "POST", token: coach.token, body: "{}" });
}

let n = 0;
const id = (p: string) => `${p}_journey${++n}`;
const sets = (count: number, s: Record<string, unknown>) =>
  Array.from({ length: count }, (_, i) => ({ id: id("pset"), orderIndex: i, setType: "normal", ...s }));

/** A one-week program: Monday lower, Thursday upper, with the coach's words on the lifts. */
export function weekOneProgram() {
  const now = Date.now();
  return {
    schemaVersion: 2,
    rule: { kind: "fixed" },
    id: id("cprog"),
    name: "Strength block 1",
    lengthWeeks: 1,
    startMode: "manual",
    archived: false,
    createdAtMs: now,
    updatedAtMs: now,
    weeks: [
      {
        id: id("pweek"),
        weekNumber: 1,
        days: [
          {
            id: id("pday"), orderIndex: 0, name: "Lower", weekday: 1,
            blocks: [
              { type: "strength", id: id("pblock"), orderIndex: 0, exerciseName: "Squat", note: "Brace, then sit between your hips.", sets: sets(3, { reps: 5, weight: 60, rpe: 7 }) },
              { type: "strength", id: id("pblock"), orderIndex: 1, exerciseName: "Romanian Deadlift", sets: sets(3, { reps: 8, weight: 50 }) },
            ],
          },
          {
            id: id("pday"), orderIndex: 1, name: "Upper", weekday: 4,
            blocks: [
              { type: "strength", id: id("pblock"), orderIndex: 0, exerciseName: "Bench Press", sets: sets(3, { reps: 6, weight: 40 }) },
              { type: "strength", id: id("pblock"), orderIndex: 1, exerciseName: "Barbell Row", sets: sets(3, { reps: 8, weight: 40 }) },
            ],
          },
        ],
      },
    ],
  };
}

/** The coach sends a program to the client. */
export async function sendProgram(coach: { token: string }, clientUsername: string, program = weekOneProgram()) {
  await call("/coach/programs", {
    method: "POST",
    token: coach.token,
    body: JSON.stringify({ programId: program.id, dataJson: JSON.stringify(program), updatedAtMs: program.updatedAtMs, recipientUsername: clientUsername }),
  });
  return program;
}

/** A client account (Free) that asks the coach through their link, which the coach accepts. */
export async function coachedClient(coach: { token: string; code: string }, displayName = "Ava Client") {
  const username = newName(displayName.split(" ")[0]!.toLowerCase());
  const reg = await call<{ accessToken: string }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email: `${username}@journey.test`, password: "journey-pass-123", displayName }),
  });
  const req = await call<{ relationshipId: string }>(`/coach/links/code/${coach.code}/request`, { method: "POST", token: reg.accessToken, body: JSON.stringify({}) });
  await acceptRequest(coach, username);
  // They already use the app (J7 is the journey that starts from nothing): no first-run questions on their phone.
  await call("/users/me", { method: "PATCH", token: reg.accessToken, body: JSON.stringify({ onboardingCompleted: true }) });
  return { username, token: reg.accessToken, relationshipId: req.relationshipId };
}

/** The client writes to their coach (what their phone sends). */
export async function clientMessage(client: { token: string; relationshipId: string }, body: string) {
  const now = Date.now();
  await call("/coach/messages", {
    method: "POST",
    token: client.token,
    body: JSON.stringify({ relationshipId: client.relationshipId, messageId: id("msg"), body, createdAtMs: now }),
  });
}

/** A weekly check-in form for the client, started a week ago (more: the first one is late). */
export async function sendCheckinForm(coach: { token: string }, clientUsername: string, startedDaysAgo = 7) {
  const now = Date.now();
  const form = {
    id: id("ckin"),
    name: "Weekly check-in",
    cadence: "weekly",
    anchorMs: now - startedDaysAgo * 24 * 3600_000,
    questions: [
      { id: "q_training", prompt: "How did training go this week?", type: "text", required: true },
      { id: "q_weight", prompt: "Bodyweight", type: "weight" },
      { id: "q_energy", prompt: "Energy (1–10)", type: "scale", scaleMin: 1, scaleMax: 10 },
    ],
    archived: false,
    createdAtMs: now,
    updatedAtMs: now,
  };
  await call("/coach/checkins", {
    method: "POST",
    token: coach.token,
    body: JSON.stringify({ scheduleId: form.id, dataJson: JSON.stringify(form), updatedAtMs: now, recipientUsername: clientUsername }),
  });
  return form;
}

/** The client sends this week's check-in (what their phone pushes when they tap Send). */
export async function sendCheckin(client: { token: string }, form: { id: string; anchorMs: number; questions: { id: string; prompt: string; type: string }[] }) {
  const now = Date.now();
  const sub = {
    id: id("cksub"),
    scheduleId: form.id,
    // The week that ends now: the form started a week ago, so this is its first check-in.
    periodIndex: 0,
    periodStartMs: form.anchorMs,
    answers: [
      { questionId: "q_training", text: "Squats felt heavy on Monday, bench went well." },
      { questionId: "q_weight", number: 72.4 },
      { questionId: "q_energy", number: 6 },
    ],
    asked: form.questions.map(({ id, prompt, type }) => ({ id, prompt, type })),
    submittedAtMs: now,
    createdAtMs: now,
    updatedAtMs: now,
  };
  await call("/sync/checkins", {
    method: "POST",
    token: client.token,
    body: JSON.stringify({ submissions: [{ id: sub.id, createdAtMs: now, updatedAtMs: now, dataJson: JSON.stringify(sub) }] }),
  });
  return sub;
}

/** The client's copy of the program, as their phone pulls it. */
export async function clientProgram(client: { token: string }) {
  const { programs: list } = await call<{ programs: { programId: string; dataJson: string }[] }>("/coach/programs/assigned?since=0", { token: client.token });
  return list.map((p) => JSON.parse(p.dataJson) as ReturnType<typeof weekOneProgram>);
}

/** The coach's check-in inbox, as the web's Check-ins page loads it. */
export async function coachInbox(coach: { token: string }) {
  const { items } = await call<{ items: { clientUserId: string; reviewedAtMs: number | null }[] }>("/coach/checkins/inbox?days=120", { token: coach.token });
  return items;
}

/** The client opens LogIt on their own phone and signs in (journey.phone). */
export async function clientSignsIn(phone: { page: import("@playwright/test").Page; tap: (l: import("@playwright/test").Locator) => Promise<void> }, username: string) {
  const { page, tap } = phone;
  await page.goto("/");
  await tap(page.getByRole("button", { name: "I already have an account" }));
  await page.getByRole("textbox", { name: "Username or email" }).fill(username);
  await page.getByRole("textbox", { name: "Password" }).fill("journey-pass-123");
  await tap(page.getByRole("button", { name: "Sign in" }).last());
  await page.waitForURL((u) => !u.pathname.startsWith("/onboarding"));
}

type PhoneLike = { page: import("@playwright/test").Page; tap: (l: import("@playwright/test").Locator) => Promise<void>; step: (name: string) => Promise<void> };

/** A new lifter on their phone: "I have a coach", an account, the coach's code, the coach's questions (J7, J9). */
export async function askCoachOnPhone({ page, tap, step }: PhoneLike, code: string, username: string, coachFirstName = "Pat") {
  await page.goto("/");
  await tap(page.getByRole("button", { name: "Get started" }));
  await tap(page.getByRole("button", { name: "I have a coach" }));
  await step("connect with your coach");
  await tap(page.getByRole("button", { name: "Create a free account" }));
  for (const [field, value] of [["Username", username], ["Email", `${username}@journey.test`], ["Password", "journey-pass-123"], ["Confirm password", "journey-pass-123"]]) {
    await tap(page.getByRole("textbox", { name: field, exact: true }));
    await page.getByRole("textbox", { name: field, exact: true }).fill(value);
  }
  await step("create account");
  await tap(page.getByRole("button", { name: "Create account" }).last());

  await tap(page.getByRole("textbox", { name: "Coach's code" }));
  await page.getByRole("textbox", { name: "Coach's code" }).fill(code);
  await tap(page.getByRole("button", { name: "Connect" }));
  const ask = page.getByRole("dialog", { name: `Ask ${coachFirstName} to coach you` });
  await tap(ask.getByRole("textbox", { name: "What do you want from coaching?" }));
  await ask.getByRole("textbox", { name: "What do you want from coaching?" }).fill("Get strong for my first meet");
  await tap(ask.getByRole("radio", { name: "Under a year" }));
  await tap(ask.getByRole("radio", { name: "3", exact: true }));
  await tap(ask.getByRole("radio", { name: "No", exact: true }));
  await step("the coach's questions");
  await tap(ask.getByRole("button", { name: `Send to ${coachFirstName}` }));
  await page.getByText(`You asked ${coachFirstName} to coach you`).waitFor();
  await step("request sent");
}
