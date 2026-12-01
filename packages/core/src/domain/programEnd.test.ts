import { describe, expect, it } from "vitest";
import { endedProgram, programEndedAt } from "./programEnd";
import type { CoachProgram } from "./CoachProgram";
import type { WorkoutSession } from "./workout";

const DAY = 86_400_000;
const start = new Date("2026-11-30T00:00:00").getTime(); // a Monday
const set = (weight: number, reps: number) => ({ id: `s${weight}${reps}`, orderIndex: 0, setType: "normal", reps, weight, completed: true });
const day = (id: string, name: string, lift: string) => ({ id, orderIndex: id === "lo" ? 0 : 1, name, blocks: [{ type: "strength", id: `b${id}`, orderIndex: 0, exerciseName: lift, sets: [{ id: "x", orderIndex: 0, setType: "normal", reps: 5 }] }] });
const program = (over: Partial<CoachProgram> = {}) =>
  ({ id: "p", name: "Strength block 1", coachId: "c", archived: false, startMode: "manual", clientStartedAtMs: start, weeks: [{ id: "w1", weekNumber: 1, days: [day("lo", "Lower", "Squat"), day("up", "Upper", "Bench Press")] }], ...over }) as unknown as CoachProgram;
const did = (dayId: string, at: number, lift: string, ...sets: ReturnType<typeof set>[]) =>
  ({ startedAtMs: at, endedAtMs: at + 3_600_000, source: { kind: "program", parentId: "p", dayId }, blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: lift, sets } }] }) as unknown as WorkoutSession;

describe("the end of a coach's program (decision 8)", () => {
  const sessions = [did("lo", start + 18 * 3_600_000, "Squat", set(60, 5), set(62.5, 5)), did("up", start + 3 * DAY + 18 * 3_600_000, "Bench Press", set(40, 6))];

  it("ends when the last week's days are all done, not on Sunday", () => {
    expect(programEndedAt(program(), sessions.slice(0, 1), start + 3 * DAY)).toBeNull();
    expect(programEndedAt(program(), sessions, start + 4 * DAY)).toBe(sessions[1]!.endedAtMs);
  });

  it("says what was done: sessions and each lift's best set, in the program's order", () => {
    expect(endedProgram([program()], sessions, start + 4 * DAY)).toMatchObject({
      sessionsDone: 2, sessionsPlanned: 2,
      best: [{ exerciseName: "Squat", weight: 62.5, reps: 5 }, { exerciseName: "Bench Press", weight: 40, reps: 6 }],
    });
  });

  it("not when the coach already sent what's next, and not weeks later", () => {
    const next = program({ id: "p2", clientStartedAtMs: undefined } as Partial<CoachProgram>);
    expect(endedProgram([program(), next], sessions, start + 4 * DAY)).toBeNull();
    expect(endedProgram([program()], sessions, start + 30 * DAY)).toBeNull();
  });
});
