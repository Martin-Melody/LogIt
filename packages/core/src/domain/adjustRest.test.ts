import { describe, expect, it } from "vitest";
import { adjustRest, getRunningRests, restForSet, type WorkoutSession } from "./workout";

const session: WorkoutSession = {
  id: "s",
  startedAtMs: 0,
  blocks: [
    { id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "Row", sets: [
      { id: "x", setType: "normal", reps: 8, weight: 80, orderIndex: 0, completed: true, restStartedAtMs: 1000 },
      { id: "y", setType: "normal", reps: 0, weight: 80, orderIndex: 1 },
    ] } },
  ],
};

describe("adjustRest", () => {
  it("adds to the running rest, from the default when the set has none", () => {
    const next = adjustRest(session, "x", 15_000, { normal: 120_000 });
    expect(getRunningRests(next, { normal: 120_000 })[0]!.endsAtMs).toBe(1000 + 135_000);
  });

  it("never goes under 0 and leaves sets without a running rest alone", () => {
    const shorter = adjustRest(session, "x", -999_000, { normal: 120_000 });
    expect(getRunningRests(shorter, {})[0]!.endsAtMs).toBe(1000);
    expect(adjustRest(session, "y", 15_000, {})).toBe(session);
  });

  it("a stretch's rest taken to nothing ends, it doesn't restart at the block's rest", () => {
    const stretch: WorkoutSession = { id: "s", startedAtMs: 0, blocks: [
      { id: "m", type: "mobility", orderIndex: 0, data: { drillName: "Pigeon", metric: "hold", restBetweenSetsMs: 30_000, sets: [
        { id: "h", orderIndex: 0, targetSec: 30, durationSec: 30, restStartedAtMs: 1000 },
      ] } },
    ] };
    const done = adjustRest(adjustRest(stretch, "h", -15_000, {}), "h", -15_000, {});
    expect(getRunningRests(done, {})[0]!.endsAtMs).toBeLessThan(1002);
  });
});

describe("restForSet", () => {
  const set = { id: "a", setType: "normal", reps: 8, weight: 1, orderIndex: 0 } as never;
  it("group, else own, else default; 0 or missing means no rest", () => {
    expect(restForSet(set, 45_000, { normal: 90_000 })).toBe(45_000);
    expect(restForSet({ ...(set as object), restDurationMs: 30_000 } as never, undefined, { normal: 90_000 })).toBe(30_000);
    expect(restForSet(set, undefined, { normal: 90_000 })).toBe(90_000);
    expect(restForSet(set, undefined, { normal: 0 })).toBeNull();
    expect(restForSet(set, undefined, {})).toBeNull();
    expect(restForSet(set, 0, { normal: 0 })).toBeNull();
  });
});
