import { describe, expect, it, vi } from "vitest";

vi.mock("@logit/core/api/syncApi", () => ({ syncApi: { pullExercises: () => Promise.reject(new Error("offline")) } }));

const { loadExerciseIndex } = await import("./exerciseIndex");

describe("exercise search", () => {
  it("finds the exercise when the coach adds equipment the library name leaves out", async () => {
    const index = await loadExerciseIndex([]);
    const names = (q: string) => index.search(q, 20).map((e) => e.name);
    expect(names("barbell shrug")).toContain("Shrug");
    expect(names("cable front raise")).toContain("Front Raise");
    expect(names("lying leg curl")).toContain("Leg Curl"); // round 30, Pat
    expect(names("barbell row")[0]).toBe("Barbell Row");
    expect(names("triceps").length).toBeGreaterThan(0);
    expect(names("back squat")[0]).toBe("Squat");
    expect(names("RDL")[0]).toBe("Romanian Deadlift");
    expect(names("ohp")[0]).toBe("Overhead Press");
    expect(names("cable").every((n) => n.toLowerCase().includes("cable"))).toBe(true);
  });
});
