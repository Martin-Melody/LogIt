import { describe, expect, it } from "vitest";
import { get } from "svelte/store";
import type { WorkoutRepo } from "@logit/core/data/workoutRepo";
import type { WorkoutSession } from "@logit/core/domain/workout";
import { withSessionCache, workoutsVersion } from "./sessionCache";

function fakeRepo() {
  let rows: WorkoutSession[] = [];
  const calls = { all: 0, recent: 0 };
  let gate: Promise<void> = Promise.resolve();
  const repo: WorkoutRepo = {
    async saveSession(s) { rows = [...rows.filter((r) => r.id !== s.id), s]; },
    async getSession(id) { return rows.find((r) => r.id === id) ?? null; },
    async listRecentSessions({ limit }) { calls.recent++; return rows.slice(0, limit); },
    async listAllSessions() { calls.all++; const snap = rows; await gate; return snap; },
    async deleteSession(id) { rows = rows.filter((r) => r.id !== id); },
    async clearAllSessions() { rows = []; },
    async saveDraftSession(s) { await this.saveSession(s); },
    async loadDraftSession() { return null; },
    async clearDraftSession() {},
  };
  return { repo, calls, hold: () => { let open!: () => void; gate = new Promise((r) => (open = r)); return () => { gate = Promise.resolve(); open(); }; } };
}
const s = (id: string) => ({ id, startedAtMs: 1, endedAtMs: 2, blocks: [] }) as unknown as WorkoutSession;

describe("withSessionCache", () => {
  it("reads the history once until something is saved", async () => {
    const { repo, calls } = fakeRepo();
    const cached = withSessionCache(repo);
    await cached.saveSession(s("a"));
    const [x, y] = await Promise.all([cached.listAllSessions(), cached.listAllSessions()]);
    await cached.listAllSessions();
    expect(calls.all).toBe(1);
    expect(x).not.toBe(y); // each caller gets its own array
    const v = get(workoutsVersion);
    await cached.saveDraftSession(s("b"));
    expect(get(workoutsVersion)).toBeGreaterThan(v);
    expect((await cached.listAllSessions()).map((r) => r.id)).toEqual(["a", "b"]);
    expect(calls.all).toBe(2);
    await cached.deleteSession("a");
    expect((await cached.listAllSessions()).map((r) => r.id)).toEqual(["b"]);
    await cached.listRecentSessions({ limit: 5 });
    await cached.listRecentSessions({ limit: 5 });
    expect(calls.recent).toBe(1);
  });

  it("doesn't keep a read that started before a save", async () => {
    const { repo, hold } = fakeRepo();
    const cached = withSessionCache(repo);
    const release = hold();
    const stale = cached.listAllSessions();
    await cached.saveSession(s("a"));
    release();
    expect(await stale).toEqual([]);
    expect((await cached.listAllSessions()).map((r) => r.id)).toEqual(["a"]);
  });
});
