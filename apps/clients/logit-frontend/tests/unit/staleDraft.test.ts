import { describe, expect, it, vi } from "vitest";

const repo = { loadDraftSession: vi.fn(), clearDraftSession: vi.fn(async () => {}) };
vi.mock("$lib/data/repoProvider", () => ({ getWorkoutRepo: () => repo }));
const { loadDraftSession, STALE_EMPTY_MS } = await import("$lib/usecases/loadDraftSession");

const strength = (completed: boolean) => ({ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "Squat", sets: [{ id: "s", orderIndex: 0, setType: "normal", weight: 20, reps: 5, completed }] } });

describe("a workout left open with nothing logged (round 30, Orla's 71-hour one)", () => {
  it("closes itself after 12 hours; one with a ticked set stays", async () => {
    const now = 1_000_000_000_000;
    repo.loadDraftSession.mockResolvedValueOnce({ id: "w", startedAtMs: now - STALE_EMPTY_MS - 1, blocks: [strength(false)] });
    expect(await loadDraftSession(now)).toBeNull();
    expect(repo.clearDraftSession).toHaveBeenCalledOnce();
    const ticked = { id: "w2", startedAtMs: now - STALE_EMPTY_MS - 1, blocks: [strength(true)] };
    repo.loadDraftSession.mockResolvedValueOnce(ticked);
    expect(await loadDraftSession(now)).toBe(ticked);
    const fresh = { id: "w3", startedAtMs: now - 60_000, blocks: [] };
    repo.loadDraftSession.mockResolvedValueOnce(fresh);
    expect(await loadDraftSession(now)).toBe(fresh);
  });
});
