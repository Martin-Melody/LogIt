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
