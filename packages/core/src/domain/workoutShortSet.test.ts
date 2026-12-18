import { describe, expect, it } from "vitest";
import { createSession, replanAfterSet, replanForOrder, stepUpAfterEasySet, targetRepsAt, useReplan, type SetEntry, type SetTarget, type StrengthBlockData, type WorkoutSession } from "./workout";

type S = { reps: number; weight: number; completed?: boolean; setType?: string; target?: SetTarget };
function session(sets: S[]): WorkoutSession {
  return {
    ...createSession(0),
    blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "Lateral Raise", sets: sets.map((s, i) => ({ id: `s${i + 1}`, setType: "normal", orderIndex: i, ...s })) } }],
  } as unknown as WorkoutSession;
}
const sets = (s: WorkoutSession) => (s.blocks[0]!.data as { sets: S[] }).sets;
const loads = { round: (kg: number) => Math.round(kg / 2.5) * 2.5, down: (kg: number) => kg - 2.5 };
const plan = (reps: number, weight: number): S => ({ reps: 0, weight, target: { reps, weight } });

describe("a short set re-plans the sets after it", () => {
  // The screenshot: 12 ✓, then 7 of 10 at 17.5; 17.5 × 8 and 12.5 × 8 still to go.
  const s = session([
    { reps: 12, weight: 17.5, completed: true, target: { reps: 12, weight: 17.5 } },
    { reps: 7, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } },
    plan(8, 17.5),
    plan(8, 12.5),
  ]);

  it("keeps the reps and lowers the weight, remembering the original plan", () => {
    const out = sets(replanAfterSet(s, "b", "s2", loads));
    expect(out[2]).toMatchObject({ weight: 15, target: { reps: 8, weight: 15, planned: { reps: 8, weight: 17.5 } } });
    // 12.5 × 0.93 rounds back to 12.5, where 8 would be ~5: a step lighter keeps the 8.
    expect(out[3]).toMatchObject({ weight: 10, target: { reps: 8, weight: 10, planned: { reps: 8, weight: 12.5 } } });
    expect(out.slice(0, 2)).toEqual(sets(s).slice(0, 2));
  });

  it("a small dumbbell isn't halved: same weight, fewer reps (round 30, 5 kg lateral raise → 2.5)", () => {
    const small = session([
      { reps: 6, weight: 5, completed: true, target: { reps: 12, weight: 5 } },
      plan(12, 5),
    ]);
    const out = sets(replanAfterSet(small, "b", "s1", loads))[1]!;
    expect(out.weight).toBe(5);
    expect(out.target!.reps).toBeLessThan(12);
    expect(out.target!.reps).toBeGreaterThan(0);
  });

  it("a short set fixed back to its aim puts the sets it re-planned back (round 27, J2)", () => {
    const shortened = replanAfterSet(s, "b", "s2", loads);
    const fixed = sets(shortened).map((x, i) => (i === 1 ? { ...x, reps: 10 } : x));
    const back = sets(replanAfterSet({ ...shortened, blocks: [{ ...shortened.blocks[0]!, data: { ...(shortened.blocks[0]!.data as object), sets: fixed } }] } as WorkoutSession, "b", "s2", loads));
    expect(back[2]).toEqual(sets(s)[2]);
    expect(back[3]).toEqual(sets(s)[3]);
  });

  it("an earlier set still short keeps the re-plan when a later one is fixed", () => {
    const two = session([
      { reps: 6, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } },
      { reps: 10, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } },
      plan(8, 17.5),
    ]);
    const shortened = replanAfterSet(two, "b", "s1", loads);
    expect(sets(replanAfterSet(shortened, "b", "s2", loads))[2]).toEqual(sets(shortened)[2]);
  });

  it("does nothing for one rep short, an unticked set, or a set with no plan", () => {
    const oneShort = session([{ reps: 9, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } }, plan(8, 17.5)]);
    expect(replanAfterSet(oneShort, "b", "s1", loads)).toEqual(oneShort);
    const notTicked = session([{ reps: 5, weight: 17.5, target: { reps: 10, weight: 17.5 } }, plan(8, 17.5)]);
    expect(replanAfterSet(notTicked, "b", "s1", loads)).toEqual(notTicked);
    const noPlan = session([{ reps: 5, weight: 17.5, completed: true }, plan(8, 17.5)]);
    expect(replanAfterSet(noPlan, "b", "s1", loads)).toEqual(noPlan);
  });

  it("judges a set done at another weight by the reps it's worth at the plan", () => {
    // 8 at 20 kg ≈ 13 at 17.5: not short of 10 but 3 over, so the next set goes up.
    const heavier = session([{ reps: 8, weight: 20, completed: true, target: { reps: 10, weight: 17.5 } }, plan(8, 17.5)]);
    expect(sets(replanAfterSet(heavier, "b", "s1", loads))[1]).toMatchObject({ weight: 20, target: { reps: 8, weight: 20 } });
  });

  it("leaves sets the lifter has typed into", () => {
    const typed = session([
      { reps: 6, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } },
      { reps: 0, weight: 20, target: { reps: 8, weight: 17.5 } },
      { reps: 6, weight: 17.5, target: { reps: 8, weight: 17.5 } },
    ]);
    expect(replanAfterSet(typed, "b", "s1", loads)).toEqual(typed);
  });

  it("lowers the reps when the weight can't come down a step", () => {
    const machine = { round: (kg: number) => Math.round(kg / 10) * 10, down: (kg: number) => kg - 10 }; // 10 kg plates
    const m = session([{ reps: 8, weight: 50, completed: true, target: { reps: 10, weight: 50 } }, plan(10, 50)]);
    expect(sets(replanAfterSet(m, "b", "s1", machine))[1]).toMatchObject({ weight: 50, target: { reps: 8, weight: 50, planned: { reps: 10, weight: 50 } } });
  });

  it("a second short set keeps the first original plan", () => {
    const once = replanAfterSet(s, "b", "s2", loads);
    const third = sets(once).map((x, i) => (i === 2 ? { ...x, reps: 5, completed: true } : x));
    const twice = sets(replanAfterSet(session(third), "b", "s3", loads));
    // 7.5 would be a quarter off 10: it keeps 10 with fewer reps (round 30, 30.149).
    expect(twice[3]).toMatchObject({ weight: 10, target: { weight: 10, planned: { reps: 8, weight: 12.5 } } });
    expect(twice[3]!.target!.reps).toBeLessThan(8);
    expect(twice[2]!.target!.planned).toEqual({ reps: 8, weight: 17.5 });
  });

  it("Keep the plan and Use lighter swap back and forth", () => {
    const re = replanAfterSet(s, "b", "s2", loads);
    expect(sets(re)[2]!.target!.replanned).toEqual({ reps: 8, weight: 15, why: "short" });
    const kept = useReplan(re, "b", "plan");
    expect(sets(kept).slice(2).map((x) => [x.weight, x.target!.weight])).toEqual([[17.5, 17.5], [12.5, 12.5]]);
    const back = useReplan(kept, "b", "replan");
    expect(sets(back).slice(2).map((x) => [x.weight, x.target!.weight])).toEqual([[15, 15], [10, 10]]);
    // A set started in between keeps what it has.
    const started = session(sets(kept).map((x, i) => (i === 2 ? { ...x, reps: 8 } : x)));
    expect(sets(useReplan(started, "b", "replan"))[2]!.weight).toBe(17.5);
  });
});

describe("a set that beat its aim re-plans the sets after it up", () => {
  // Martin's T-Bar Row, 24 Nov: planned 42.5 × 13, 8, 6; set 1 hit its 13, set 2 was 45 × 8.
  it("goes up to the weight the set was worth, keeping the reps and the first plan", () => {
    const s = session([
      { reps: 13, weight: 42.5, completed: true, target: { reps: 13, weight: 42.5 } },
      { reps: 8, weight: 45, completed: true, target: { reps: 8, weight: 42.5 } },
      plan(6, 42.5),
    ]);
    expect(replanAfterSet(s, "b", "s1", loads)).toEqual(s);
    expect(sets(replanAfterSet(s, "b", "s2", loads))[2]).toMatchObject({
      weight: 45, target: { reps: 6, weight: 45, planned: { reps: 6, weight: 42.5 }, replanned: { reps: 6, weight: 45, why: "over" } },
    });
  });

  it("adds reps, at most 2, when the next weight up is too far", () => {
    const machine = { round: (kg: number) => Math.round(kg / 10) * 10, down: (kg: number) => kg - 10 };
    const m = session([{ reps: 13, weight: 50, completed: true, target: { reps: 10, weight: 50 } }, plan(10, 50)]);
    expect(sets(replanAfterSet(m, "b", "s1", machine))[1]).toMatchObject({ weight: 50, target: { reps: 12, weight: 50, replanned: { why: "over" } } });
  });

  it("never rounds up past what the set was worth (Martin's lb stack, 3 Dec)", () => {
    // 155 lb × 14 of 11 is worth ~166 lb; the nearest stack weight is 175 (+13%), so it stays at 155 with 2 more reps.
    const stack = [70.31, 79.38, 88.45];
    const lb = { round: (kg: number) => stack.reduce((a, b) => (Math.abs(b - kg) < Math.abs(a - kg) ? b : a)), down: (kg: number) => [...stack].reverse().find((w) => w < kg - 0.01) ?? kg };
    const m = session([{ reps: 14, weight: 70.31, completed: true, target: { reps: 11, weight: 70.31 } }, plan(8, 70.31)]);
    expect(sets(replanAfterSet(m, "b", "s1", lb))[1]).toMatchObject({ weight: 70.31, target: { reps: 10, weight: 70.31, replanned: { why: "over" } } });
  });

  it("does nothing for one rep over", () => {
    const oneOver = session([{ reps: 11, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5 } }, plan(8, 17.5)]);
    expect(replanAfterSet(oneOver, "b", "s1", loads)).toEqual(oneOver);
  });
});

describe("moving an exercise re-plans its untouched sets", () => {
  it("set by set, keeping the first plan; nothing when the plan is the same", () => {
    const s = session([plan(10, 20), plan(9, 20), plan(8, 20)]);
    const moved = sets(replanForOrder(s, "b", [{ reps: 10, weight: 17.5 }, { reps: 9, weight: 17.5 }, { reps: 8, weight: 20 }]));
    expect(moved[0]).toMatchObject({ weight: 17.5, target: { weight: 17.5, planned: { reps: 10, weight: 20 }, replanned: { why: "order" } } });
    expect(moved[2]!.target!.replanned).toBeUndefined();
    expect(replanForOrder(s, "b", [{ reps: 10, weight: 20 }])).toEqual(s);
  });

  it("never swaps a weight for a plan with none (a lift with no history)", () => {
    const s = session([plan(8, 20), plan(8, 20)]);
    expect(replanForOrder(s, "b", [{ reps: 8, weight: 0 }, { reps: 8, weight: 0 }])).toEqual(s);
  });

  it("leaves logged and typed-into sets", () => {
    const s = session([{ reps: 10, weight: 20, completed: true, target: { reps: 10, weight: 20 } }, { reps: 0, weight: 22.5, target: { reps: 9, weight: 20 } }, plan(8, 20)]);
    const out = sets(replanForOrder(s, "b", [{ reps: 8, weight: 15 }]));
    expect(out.map((x) => x.weight)).toEqual([20, 22.5, 15]);
  });
});

describe("targetRepsAt: a planned set's weight changed by hand before doing it", () => {
  it("a bit lighter means a few more reps, never more than 2", () => {
    expect(targetRepsAt({ reps: 8, weight: 60 }, 57)).toBe(10); // Epley 9.6
    expect(targetRepsAt({ reps: 10, weight: 50 }, 47)).toBe(12); // Epley 12.6, capped
    expect(targetRepsAt({ reps: 10, weight: 50 }, 30)).toBe(12);
  });
  it("heavier means fewer, at most 2 fewer and never under 1", () => {
    expect(targetRepsAt({ reps: 10, weight: 50 }, 52.5)).toBe(8); // Epley 8.1
    expect(targetRepsAt({ reps: 1, weight: 100 }, 120)).toBe(1);
  });
  it("the plan's reps at the plan's weight or without a load", () => {
    expect(targetRepsAt({ reps: 8, weight: 60 }, 60)).toBe(8);
    expect(targetRepsAt({ reps: 8, weight: 0 }, 20)).toBe(8);
    expect(targetRepsAt({ reps: 8, weight: 60 }, 0)).toBe(8);
  });
});

describe("first time on a lift: 3+ left moves the next sets up (decision 2)", () => {
  const planned = (id: string, k: number, completed = false, reps = 0, weight = 20): SetEntry =>
    ({ id, orderIndex: k, setType: "normal", reps, weight, completed, target: { reps: 10, weight: 20 } }) as SetEntry;
  const session = (sets: SetEntry[]) =>
    ({ id: "s", blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "Squat", sets } }] }) as unknown as WorkoutSession;
  const up = (kg: number) => kg + 5;

  it("the sets not done yet go up a step from the easy one, and remember the plan", () => {
    const out = stepUpAfterEasySet(session([planned("a", 0, true, 10), planned("b", 1), planned("c", 2)]), "b", "a", up);
    const sets = (out.blocks[0]!.data as StrengthBlockData).sets;
    expect(sets.map((x) => x.weight)).toEqual([20, 25, 25]);
    expect(sets[1]!.target).toMatchObject({ weight: 25, reps: 10, planned: { weight: 20, reps: 10 }, replanned: { why: "easy" } });
  });

  it("a set changed by hand, or one already done, stays", () => {
    const touched = { ...planned("b", 1), weight: 30 };
    const out = stepUpAfterEasySet(session([planned("a", 0, true, 10), touched, planned("c", 2, true, 8)]), "b", "a", up);
    expect((out.blocks[0]!.data as StrengthBlockData).sets.map((x) => x.weight)).toEqual([20, 30, 20]);
  });
});

describe("sets planned with a share of the first set's strength re-plan from the set just done (Martin, 2026-12-10)", () => {
  const shared = (reps: number, weight: number, share: number): S => ({ reps: 0, weight, target: { reps, weight, share } });

  it("a set that beat its aim doesn't raise a later set past what a set that tired keeps", () => {
    // Was: 17.5 × 10 on set 2 turned set 3 into 17.5 × 10 (he made 6).
    const s = session([
      { reps: 9, weight: 20, completed: true, target: { reps: 9, weight: 20, share: 1 } },
      { reps: 10, weight: 17.5, completed: true, target: { reps: 8, weight: 17.5, share: 0.91 } },
      shared(8, 17.5, 0.85),
      shared(8, 15, 0.73),
    ]);
    expect(sets(replanAfterSet(s, "b", "s2", loads)).slice(2).map((x) => [x.weight, x.target!.reps])).toEqual([[17.5, 8], [15, 8]]);
  });

  it("a set that missed a plan that asked too much re-plans the next one from what it did", () => {
    // Was: 6 of 10 at 17.5 cut set 4 from 15 × 8 to 12.5 × 8, as if he'd got 10% weaker.
    const s = session([
      { reps: 9, weight: 20, completed: true, target: { reps: 9, weight: 20, share: 1 } },
      { reps: 10, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5, share: 0.91 } },
      { reps: 6, weight: 17.5, completed: true, target: { reps: 10, weight: 17.5, share: 0.85 } },
      shared(8, 15, 0.73),
    ]);
    // 17.5 × 6 is ~21 kg; a set 4 keeps 0.73/0.85 of that, ~18 kg: 6 at 15.
    expect(sets(replanAfterSet(s, "b", "s3", loads))[3]).toMatchObject({ weight: 15, target: { reps: 6, weight: 15, replanned: { why: "short" } } });
  });

  it("a set on its aim still moves a later set whose plan is far off what it showed (Martin, 2026-12-17)", () => {
    // 175 lb × 10, 155 × 10, then 115 × 11 planned (scaled from another machine); he made 135 × 11.
    const stack = { round: (kg: number) => [52.16, 61.23, 70.31, 79.38].reduce((a, b) => (Math.abs(b - kg) < Math.abs(a - kg) ? b : a)), down: (kg: number) => kg - 9.07 };
    const s = session([
      { reps: 10, weight: 79.38, completed: true, target: { reps: 9, weight: 79.38, share: 1 } },
      { reps: 10, weight: 70.31, completed: true, target: { reps: 10, weight: 70.31, share: 0.883 } },
      shared(11, 52.16, 0.794),
    ]);
    expect(sets(replanAfterSet(s, "b", "s2", stack))[2]).toMatchObject({ weight: 61.23, target: { reps: 11, weight: 61.23, replanned: { why: "over" } } });
    // A later plan within a rep of it stays.
    const near = session([sets(s)[0]!, sets(s)[1]!, shared(11, 61.23, 0.794)]);
    expect(sets(replanAfterSet(near, "b", "s2", stack))[2]!.target).toEqual({ reps: 11, weight: 61.23, share: 0.794 });
  });
});

describe("weight on top of bodyweight re-plans from the whole load (Martin's dips, 2026-12-18)", () => {
  // BW+25 × 9 where × 5 was planned, at 90 kg: 115 kg × 9.
  const s = session([{ reps: 9, weight: 25, completed: true, target: { reps: 5, weight: 25 } }, plan(5, 10), plan(6, 0)]);

  it("moves the sets after it up, as weight on top of bodyweight", () => {
    const out = sets(replanAfterSet(s, "b", "s1", loads, 90));
    expect(out[1]).toMatchObject({ weight: 22.5, target: { reps: 5, weight: 22.5, planned: { reps: 5, weight: 10 }, replanned: { reps: 5, weight: 22.5, why: "over" } } });
    // A set at bodyweight alone is a load too.
    expect(out[2]!.weight).toBeGreaterThan(0);
    expect(out[0]).toEqual(sets(s)[0]);
  });

  it("a set on its aim changes nothing", () => {
    const onAim = session([{ reps: 5, weight: 25, completed: true, target: { reps: 5, weight: 25 } }, plan(5, 10)]);
    expect(replanAfterSet(onAim, "b", "s1", loads, 90)).toEqual(onAim);
  });

  it("short of its aim at a lighter weight is counted on the whole load", () => {
    // BW+5 × 5 where BW+10 × 5 was planned: 95 kg for 100, under a rep short. On the added weight alone it read as far short.
    const lighter = session([{ reps: 5, weight: 5, completed: true, target: { reps: 5, weight: 10 } }, plan(5, 5)]);
    expect(sets(replanAfterSet(lighter, "b", "s1", loads, 90))[1]!.target).toEqual({ reps: 5, weight: 5 });
  });
});
