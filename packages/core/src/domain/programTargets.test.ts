import { describe, expect, it } from "vitest";
import type { CoachProgram, ProgramDay, ProgramSet } from "./CoachProgram";
import { programNextTargets, weekTargets } from "./programTargets";

const DAY = 86_400_000;
const START = Date.UTC(2026, 10, 2);
const sets = (n: number, over: Partial<ProgramSet> = {}): ProgramSet[] =>
  Array.from({ length: n }, (_, k) => ({ id: `s${k}`, orderIndex: k, setType: "normal", reps: 5, weight: 100, ...over }));
const days: ProgramDay[] = [
  { id: "a", orderIndex: 0, name: "Upper", blocks: [{ type: "strength", id: "bench", orderIndex: 0, exerciseName: "Bench", sets: sets(3, { weight: 60, reps: 8 }) }] },
  { id: "b", orderIndex: 1, name: "Lower", blocks: [{ type: "strength", id: "squat", orderIndex: 0, exerciseName: "Squat", sets: sets(3) }] },
];
const program = (over: Partial<CoachProgram> = {}): CoachProgram => ({
  id: "p", name: "P", lengthWeeks: 3, startMode: "manual", clientStartedAtMs: START, archived: false, createdAtMs: 0, updatedAtMs: 0,
  weeks: [1, 2, 3].map((n) => ({ id: `w${n}`, weekNumber: n, days })),
  ...over,
});

describe("what Home shows of a coach's program (20.20)", () => {
  it("the numbers the workout will use, not the ones typed in week 1", () => {
    const p = program({ rule: { kind: "linear", stepKg: 5 } });
    const t = weekTargets(p, 3, [], START + 15 * DAY);
    expect(t(days[1]!.blocks[0] as never)).toBe("110 kg × 5 / 5 / 5");
  });

  it("as typed when the program doesn't plan", () => {
    expect(weekTargets(program(), 2, [])(days[0]!.blocks[0] as never)).toBe("60 kg × 8 / 8 / 8");
  });

  it("a finding week says so", () => {
    const p = program({ phases: [{ id: "f", name: "Find your weights", weeks: { from: 1, to: 1 }, findsWeights: true }] });
    expect(weekTargets(p, 1, [])(days[1]!.blocks[0] as never)).toBe("Find your weights");
  });

  it("each lift's next numbers, from the next day on", () => {
    const done = [{ id: "s", startedAtMs: START + DAY, endedAtMs: START + DAY + 3600_000, blocks: [], source: { kind: "program" as const, parentId: "p", parentName: "P", dayId: "a", dayName: "Upper" } }];
    const rows = programNextTargets(program({ rule: { kind: "linear", stepKg: 5 } }), done, START + 2 * DAY);
    expect(rows).toEqual([{ exerciseName: "Squat", target: "100 kg × 5 / 5 / 5" }, { exerciseName: "Bench", target: "65 kg × 8 / 8 / 8 · week 2" }]);
  });

  it("nothing when the program isn't running", () => {
    expect(programNextTargets(program({ clientStartedAtMs: undefined }), [], START)).toEqual([]);
  });
});
