import { describe, expect, it } from "vitest";
import { blockRecords, blockSoFar, nextBlockSets, placeSetChanges, whatWorked } from "./blockReview";
import { newMesocycle } from "./mesocycle";
import type { WorkoutSession } from "./workout";
import type { WorkoutSplit } from "./WorkoutSplit";

const DAY = 86_400_000;
const MON = new Date("2026-09-07T00:00:00").getTime();
const musclesOf = (n: string) => (n === "Bench Press" ? ["chest" as const] : n === "Row" ? ["back" as const] : undefined);
const w = (at: number, ex: [string, number, number, number][]): WorkoutSession => ({ id: `s${at}`, startedAtMs: at, endedAtMs: at + 3_600_000,
  blocks: ex.map(([name, sets, weight, reps], i) => ({ id: `b${i}`, type: "strength", orderIndex: i, data: { exerciseName: name, sets: Array.from({ length: sets }, (_, k) => ({ id: `x${k}`, orderIndex: k, reps, weight, completed: true, setType: "normal" })) } })) } as unknown as WorkoutSession);

describe("what worked and next block's sets (B42, B43)", () => {
  const a = { ...newMesocycle({ plan: { kind: "none" }, startAtMs: MON, length: 4, deload: "off", nowMs: MON }), endedAtMs: MON + 28 * DAY };
  const b = { ...newMesocycle({ plan: { kind: "none" }, startAtMs: MON + 28 * DAY, length: 4, deload: "off", nowMs: MON }), endedAtMs: MON + 56 * DAY };
  const s: WorkoutSession[] = [];
  for (let i = 0; i < 4; i++) {
    s.push(w(MON + i * 7 * DAY, [["Bench Press", 10, 80 + i * 0.5, 8], ["Row", 14, 70 + i, 8]]));
    s.push(w(MON + (28 + i * 7) * DAY, [["Bench Press", 13, 82.5 + i * 2.5, 8], ["Row", 16, 74, 8]]));
  }
  it("says more sets helped chest and didn't help back", () => {
    const rows = whatWorked(b, a, s, musclesOf);
    expect(rows.find((r) => r.muscle === "chest")).toMatchObject({ verdict: "more-helped", now: { sets: 13 }, prev: { sets: 10 } });
    expect(rows.find((r) => r.muscle === "back")).toMatchObject({ verdict: "more-didnt" });
    const next = nextBlockSets(rows);
    expect(next.find((n) => n.muscle === "chest")).toMatchObject({ from: 13, to: 14 });
    expect(next.find((n) => n.muscle === "back")).toMatchObject({ from: 16, to: 14 });
  });
  it("puts a set change on the muscle's lift", () => {
    const split = { id: "sp", name: "UL", days: [{ id: "d1", orderIndex: 0, blocks: [{ id: "p1", type: "strength", orderIndex: 0, exerciseName: "Bench Press", targets: { sets: 3 } }] }] } as unknown as WorkoutSplit;
    expect(placeSetChanges(split, [{ muscle: "chest", delta: 1 }], musclesOf)).toEqual({ "d1|p1": 1 });
  });
  it("finds the records set in the block", () => {
    expect(blockRecords(b, s).map((r) => r.exerciseName)).toContain("Bench Press");
  });
});

describe("how the main lifts are moving (B25)", () => {
  const blk = newMesocycle({ plan: { kind: "none" }, startAtMs: MON, length: 6, deload: "off", nowMs: MON });
  it("shows a lift's change once it's done twice, before the first week ends", () => {
    const s = [w(MON, [["Bench Press", 3, 80, 8]]), w(MON + 3 * DAY, [["Bench Press", 3, 85, 8], ["Row", 3, 70, 8]])];
    expect(blockSoFar(blk, s).lifts).toEqual([{ name: "Bench Press", startKg: 102.5, nowKg: 107.5, changeKg: 5 }]);
  });
  it("compares the first week with the latest in week 2, not both weeks with themselves", () => {
    const s = [w(MON, [["Bench Press", 3, 80, 8]]), w(MON + 7 * DAY, [["Bench Press", 3, 85, 8]])];
    expect(blockSoFar(blk, s).lifts[0]).toMatchObject({ startKg: 102.5, nowKg: 107.5 });
  });
});

describe("a block on a program (F2, 30.102)", () => {
  it("counts that program's workouts, not another's", async () => {
    const { blockSessions } = await import("./blockReview");
    const at = Date.parse("2027-01-04T12:00:00Z");
    const b = newMesocycle({ plan: { kind: "program", programId: "p1" }, length: 4, startAtMs: at, nowMs: at });
    const s = (parentId: string) => ({ id: parentId, startedAtMs: at + 86_400_000, endedAtMs: at + 90_000_000, blocks: [], source: { kind: "program", parentId } }) as unknown as WorkoutSession;
    expect(blockSessions(b, [s("p1"), s("p2")]).map((x) => x.id)).toEqual(["p1"]);
  });
});
