import { describe, expect, it } from "vitest";
import { createSession, groupIntoSuperset, nextSetAfter, supersetOffer, type SetEntry, type WorkoutSession } from "./workout";
import { describeWorkoutChange } from "./workoutChange";

const NOW = 1_000_000;
const REST = { normal: 90_000 };
const set = (id: string, x: Partial<SetEntry> = {}): SetEntry => ({ id, setType: "normal", orderIndex: Number(id.slice(1)), reps: 8, weight: 20, ...x }) as SetEntry;
const done = (id: string, x: Partial<SetEntry> = {}) => set(id, { completed: true, ...x });
function workout(blocks: { id: string; name: string; sets: SetEntry[] }[]): WorkoutSession {
  return {
    ...createSession(0),
    blocks: blocks.map((b, i) => ({ id: b.id, type: "strength", orderIndex: i, data: { exerciseName: b.name, sets: b.sets } })),
  } as WorkoutSession;
}
// Bench 2 of 3 done, resting since 10 s ago; Row's set 1 just ticked.
const benchRow = (benchRest: Partial<SetEntry> = { restStartedAtMs: NOW - 10_000 }, benchLeft = true) => workout([
  { id: "bench", name: "Bench Press", sets: [done("a1"), done("a2", benchRest), benchLeft ? set("a3") : done("a3", benchRest)] },
  { id: "fly", name: "Cable Fly", sets: [set("f1")] },
  { id: "row", name: "Seated Cable Row", sets: [done("r1"), set("r2"), set("r3")] },
]);

describe("offering a superset when a set is done in another exercise's rest", () => {
  it("offers Bench and Row as a superset", () => {
    expect(supersetOffer(benchRow(), "r1", NOW, REST)).toEqual({ restingBlockId: "bench", tickedBlockId: "row", kind: "superset", names: ["Bench Press", "Seated Cable Row"] });
  });

  it("doesn't offer when the rest is over, Bench is finished, or there's no rest", () => {
    expect(supersetOffer(benchRow({ restStartedAtMs: NOW - 100_000 }), "r1", NOW, REST)).toBeNull();
    expect(supersetOffer(benchRow(undefined, false), "r1", NOW, REST)).toBeNull();
    expect(supersetOffer(benchRow({}), "r1", NOW, REST)).toBeNull();
    // A set of the same exercise during its own rest is just the next set.
    expect(supersetOffer(benchRow(), "a3", NOW, REST)).toBeNull();
  });

  it("doesn't offer when they're grouped already; one joining a group makes a circuit", () => {
    const paired = groupIntoSuperset(benchRow(), ["bench", "row"]);
    expect(supersetOffer(paired, "r1", NOW, REST)).toBeNull();
    const withFly = groupIntoSuperset(benchRow(), ["bench", "fly"]);
    expect(supersetOffer(withFly, "r1", NOW, REST)).toEqual({
      restingBlockId: "bench", tickedBlockId: "row", kind: "circuit", names: ["Bench Press", "Cable Fly", "Seated Cable Row"], joining: "Seated Cable Row",
    });
  });
});

describe("the set after a rest", () => {
  it("goes round a group from where you are, then on past it", () => {
    // Row joined Bench a set behind: Bench 3, then Row 2, then Row 3, then Fly.
    let w = groupIntoSuperset(benchRow(), ["bench", "row"]);
    expect(w.blocks.map((b) => b.id)).toEqual(["bench", "row", "fly"]);
    expect(nextSetAfter(w, "r1")?.set.id).toBe("a3");
    w = { ...w, blocks: w.blocks.map((b) => (b.id === "bench" ? { ...b, data: { ...(b.data as object), sets: [done("a1"), done("a2"), done("a3")] } } : b)) } as WorkoutSession;
    expect(nextSetAfter(w, "a3")?.set.id).toBe("r2");
    expect(nextSetAfter(w, "r2")?.set.id).toBe("r2");
    expect(nextSetAfter(benchRow(), "a2")?.set.id).toBe("a3");
    expect(nextSetAfter(benchRow(undefined, false), "a3")?.set.id).toBe("f1");
  });

  it("grouping says so in the undo toast", () => {
    const w = benchRow();
    expect(describeWorkoutChange(w, groupIntoSuperset(w, ["bench", "row"]))).toEqual({ label: "Make a superset", toast: { done: "Superset made.", undone: "Superset undone." } });
    const three = groupIntoSuperset(w, ["bench", "fly"]);
    expect(describeWorkoutChange(three, groupIntoSuperset(three, ["bench", "row"], undefined, "circuit"))).toMatchObject({ toast: { done: "Circuit made." } });
  });
});
