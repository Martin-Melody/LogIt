import { describe, expect, it } from "vitest";
import { blockDisplayName, loggedBlocks, loggedSetsInBlock, type SessionBlock } from "./workout";

const set = (id: string, reps: number, completed: boolean) => ({ id, setType: "normal", reps, weight: 100, orderIndex: 0, completed });
const lift = (id: string, name: string, sets: ReturnType<typeof set>[]) =>
  ({ id, type: "strength", orderIndex: 0, data: { exerciseName: name, sets } }) as unknown as SessionBlock;

describe("what a workout list counts", () => {
  const blocks = [
    lift("a", "Bench", [set("a1", 5, true), set("a2", 0, false)]),
    lift("b", "Row", [set("b1", 0, false)]),
    lift("c", "Squat", [set("c1", 8, false)]),
  ];

  it("counts sets that have reps or are ticked", () => {
    expect(blocks.map(loggedSetsInBlock)).toEqual([1, 0, 1]);
  });

  it("keeps only exercises with at least one logged set", () => {
    expect(loggedBlocks(blocks).map(blockDisplayName)).toEqual(["Bench", "Squat"]);
  });
});
