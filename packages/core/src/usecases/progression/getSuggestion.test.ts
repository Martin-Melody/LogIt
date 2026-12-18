import { describe, expect, it } from "vitest";
import { getSuggestion, applySessionProgression } from "./getSuggestion";
import type { ProgressionAlgorithm } from "../../domain/progression";
import type { ProgressionDeps } from "./deps";

const NUDGE_ID = "test-algorithm:some-nudge";

const testAlgorithm: ProgressionAlgorithm = {
  id: "test-algorithm",
  name: "Test",
  description: "Always asks the same nudge, for testing the generic dismissal filter.",
  defaultState: null,
  suggest: () => ({
    sets: [{ reps: 5, weight: 100 }],
    nextState: null,
    nudge: { id: NUDGE_ID, message: "Please help me learn." },
  }),
};

function deps(dismissedNudges: string[] | undefined): ProgressionDeps {
  return {
    workoutRepo: { listRecentSessions: async () => [], listAllSessions: async () => [] },
    exerciseRepo: { getById: async () => null, getByName: async () => null },
    progressionRepo: {
      getConfig: async () => ({ algorithmId: "test-algorithm" }),
      getExerciseState: async () =>
        dismissedNudges
          ? {
              key: "bench",
              exerciseName: "Bench",
              algorithmId: "test-algorithm",
              state: null,
              updatedAtMs: 0,
              dismissedNudges,
            }
          : null,
      getAlgorithmPreferences: async () => null,
    },
    algorithmRegistry: { get: async (id: string) => (id === "test-algorithm" ? testAlgorithm : null) },
  } as unknown as ProgressionDeps;
}

describe("getSuggestion — nudge dismissal filtering", () => {
  it("passes the nudge through when it hasn't been dismissed", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps(undefined));
    expect(output?.nudge?.id).toBe(NUDGE_ID);
  });

  it("passes the nudge through when a different nudge was dismissed", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps(["some-other-nudge"]));
    expect(output?.nudge?.id).toBe(NUDGE_ID);
  });

  it("suppresses the nudge once its id has been dismissed", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps([NUDGE_ID]));
    expect(output?.nudge).toBeUndefined();
    // Everything else from the algorithm still comes through untouched.
    expect(output?.sets[0]!.weight).toBe(100);
  });
});

const exclusiveAlgorithm: ProgressionAlgorithm = {
  ...testAlgorithm,
  suggest: () => ({
    sets: [{ reps: 5, weight: 100 }],
    nextState: null,
    nudge: { id: NUDGE_ID, message: "Start an experiment?", exclusive: true },
  }),
};

describe("getSuggestion — exclusive nudge suppression", () => {
  function depsWithStates(states: { key: string; activeExperiment?: { id: string; startedAtMs: number } }[]) {
    return {
      workoutRepo: { listRecentSessions: async () => [], listAllSessions: async () => [] },
      exerciseRepo: { getById: async () => null, getByName: async () => null },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "test-algorithm" }),
        getExerciseState: async () => null,
        getAlgorithmPreferences: async () => null,
        listExerciseStates: async () => states,
      },
      algorithmRegistry: { get: async () => exclusiveAlgorithm },
    } as unknown as ProgressionDeps;
  }

  it("suppresses an exclusive nudge when a different exercise already has one running", async () => {
    const output = await getSuggestion(
      { name: "Bench" },
      depsWithStates([{ key: "squat", activeExperiment: { id: "rep-range-trial", startedAtMs: 0 } }]),
    );
    expect(output?.nudge).toBeUndefined();
  });

  it("still offers an exclusive nudge when no other exercise has one running", async () => {
    const output = await getSuggestion({ name: "Bench" }, depsWithStates([{ key: "squat" }]));
    expect(output?.nudge?.id).toBe(NUDGE_ID);
  });

  it("doesn't suppress based on this same exercise's own (about-to-be-superseded) state", async () => {
    const output = await getSuggestion(
      { name: "Bench" },
      depsWithStates([{ key: "bench", activeExperiment: { id: "rep-range-trial", startedAtMs: 0 } }]),
    );
    expect(output?.nudge?.id).toBe(NUDGE_ID);
  });
});

describe("getSuggestion — rep-range trial muscle-group warm start", () => {
  function deps(siblingTrial: { switched: boolean } | null) {
    const linearAlgorithm: ProgressionAlgorithm = {
      id: "linear-progression",
      name: "Linear Progression",
      description: "test double",
      defaultState: null,
      suggest: (input) => ({
        sets: [],
        nextState: null,
        // Echo the computed warm-start value back so the test can assert on it.
        label: input.suggestedTrialRepRange ? `warm:${input.suggestedTrialRepRange.join("-")}` : undefined,
      }),
    };

    return {
      workoutRepo: { listRecentSessions: async () => [], listAllSessions: async () => [] },
      exerciseRepo: {
        getById: async (id: string) => {
          if (id === "bench") return { id, name: "Bench", primaryMuscles: ["chest"], secondaryMuscles: [] };
          if (id === "incline") return { id, name: "Incline Press", primaryMuscles: ["chest"], secondaryMuscles: [] };
          if (id === "squat") return { id, name: "Squat", primaryMuscles: ["quads"], secondaryMuscles: [] };
          return null;
        },
        getByName: async (name: string) => {
          if (name === "Bench") return { id: "bench", name, primaryMuscles: ["chest"], secondaryMuscles: [] };
          if (name === "Incline Press") return { id: "incline", name, primaryMuscles: ["chest"], secondaryMuscles: [] };
          if (name === "Squat") return { id: "squat", name, primaryMuscles: ["quads"], secondaryMuscles: [] };
          return null;
        },
      },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "linear-progression" }),
        getExerciseState: async () => null,
        getAlgorithmPreferences: async () => null,
        listExerciseStates: async () =>
          siblingTrial
            ? [
                {
                  key: "incline",
                  exerciseId: "incline",
                  exerciseName: "Incline Press",
                  algorithmId: "linear-progression",
                  state: {
                    repRangeLadder: [
                      {
                        trialRepRange: [10, 15],
                        result: { switched: siblingTrial.switched },
                      },
                    ],
                  },
                  updatedAtMs: 0,
                },
              ]
            : [],
      },
      algorithmRegistry: { get: async () => linearAlgorithm },
    } as unknown as ProgressionDeps;
  }

  it("passes a sibling exercise's winning trial range as the warm start for a same-muscle exercise", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps({ switched: true }));
    expect(output?.label).toBe("warm:10-15");
  });

  it("doesn't warm-start from a sibling trial that didn't win", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps({ switched: false }));
    expect(output?.label).toBeUndefined();
  });

  it("doesn't warm-start from a different muscle group's trial", async () => {
    const output = await getSuggestion({ name: "Squat" }, deps({ switched: true }));
    expect(output?.label).toBeUndefined();
  });

  it("doesn't warm-start when there's no sibling trial at all", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps(null));
    expect(output?.label).toBeUndefined();
  });
});

describe("applySessionProgression", () => {
  function deps(existing: { dismissedNudges?: string[] } | null) {
    const saved: { state: unknown } = { state: existing };
    return {
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "linear-progression" }),
        getExerciseState: async () => saved.state,
        saveExerciseState: async (s: unknown) => {
          saved.state = s;
        },
      },
      _saved: saved,
    } as unknown as Pick<import("./deps").ProgressionDeps, "progressionRepo"> & { _saved: { state: unknown } };
  }

  it("carries forward dismissedNudges from the existing row instead of wiping it", async () => {
    const d = deps({ dismissedNudges: ["linear-progression:order-variety"] });
    await applySessionProgression({ name: "Bench" }, { sets: [], nextState: { repRange: [5, 8] } }, d);
    expect((d._saved.state as { dismissedNudges: string[] }).dismissedNudges).toEqual([
      "linear-progression:order-variety",
    ]);
  });

  it("derives activeExperiment from an active rung in the rep-range ladder", async () => {
    const d = deps(null);
    await applySessionProgression(
      { name: "Bench" },
      { sets: [], nextState: { repRange: [5, 8], repRangeLadder: [{ status: "active", startedAtMs: 123 }] } },
      d,
    );
    expect((d._saved.state as { activeExperiment: { id: string; startedAtMs: number } }).activeExperiment).toEqual({
      id: "rep-range-trial",
      startedAtMs: 123,
    });
  });

  it("clears activeExperiment once no rung is active (e.g. all concluded)", async () => {
    const d = deps(null);
    await applySessionProgression(
      { name: "Bench" },
      { sets: [], nextState: { repRange: [5, 8], repRangeLadder: [{ status: "concluded", startedAtMs: 123 }] } },
      d,
    );
    expect((d._saved.state as { activeExperiment?: unknown }).activeExperiment).toBeUndefined();
  });
});

// Regression test for a real bug found on-device: history used to be fetched as
// "the most recent HISTORY_WINDOW sessions overall, then filtered to this
// exercise" — so a user training several exercises regularly could see a single
// exercise's own history diluted down to almost nothing, well below what
// calibration/trial thresholds need, even though that exercise itself had plenty
// of history. Fixed by fetching per-exercise (via getExerciseHistory) and capping
// *that*, not the shared cross-exercise session list.
describe("getSuggestion — history isn't diluted by other exercises' more recent sessions", () => {
  it("still sees an exercise's own full history even when many other exercises trained more recently", async () => {
    const echoAlgorithm: ProgressionAlgorithm = {
      id: "test-algorithm",
      name: "Test",
      description: "Echoes history.length back so the test can assert on it.",
      defaultState: null,
      suggest: (input) => ({ sets: [], nextState: null, label: `history:${input.history.length}` }),
    };

    const { createSession, addExercise, addSet, finishSession } = await import("../../domain/workout");
    const now = Date.now();
    const DAY = 86_400_000;

    // Bench: 10 real sessions, all a few months back — nothing unusual.
    const benchSessions = Array.from({ length: 10 }, (_, i) => {
      let s = createSession(now - (200 - i * 5) * DAY);
      s = addExercise(s, { exerciseName: "Bench" });
      s = addSet(s, s.blocks[0]!.id, { weight: 100, reps: 5, setType: "normal" });
      return finishSession(s, now - (200 - i * 5) * DAY + 3_600_000);
    });

    // 25 OTHER exercises' sessions, all more recent than every Bench session —
    // enough to fill (and overflow) the old global HISTORY_WINDOW cap on their own.
    const otherSessions = Array.from({ length: 25 }, (_, i) => {
      const at = now - (24 - i) * DAY;
      let s = createSession(at);
      s = addExercise(s, { exerciseName: `Other ${i}` });
      s = addSet(s, s.blocks[0]!.id, { weight: 50, reps: 8, setType: "normal" });
      return finishSession(s, at + 3_600_000);
    });

    const allSessions = [...benchSessions, ...otherSessions];
    const d = {
      workoutRepo: {
        listRecentSessions: async () => allSessions,
        listAllSessions: async () => allSessions,
      },
      exerciseRepo: { getById: async () => null, getByName: async () => null },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "test-algorithm" }),
        getExerciseState: async () => null,
        getAlgorithmPreferences: async () => null,
      },
      algorithmRegistry: { get: async () => echoAlgorithm },
    } as unknown as ProgressionDeps;

    const output = await getSuggestion({ name: "Bench" }, d);
    // All 10 of Bench's own sessions should be visible, not just whatever
    // fraction survived a global "most recent 20 overall" cut.
    expect(output?.label).toBe("history:10");
  });
});

describe("getSuggestion — liveInput passthrough (§7 autoregulation accommodation)", () => {
  const echoLiveInputAlgorithm: ProgressionAlgorithm = {
    id: "test-algorithm",
    name: "Test",
    description: "Echoes liveInput back so the passthrough can be asserted on.",
    defaultState: null,
    suggest: (input) => ({
      sets: [],
      nextState: null,
      label: input.liveInput ? `live:${input.liveInput.rpe ?? "-"}:${input.liveInput.readiness ?? "-"}` : undefined,
    }),
  };

  function deps(): ProgressionDeps {
    return {
      workoutRepo: { listRecentSessions: async () => [], listAllSessions: async () => [] },
      exerciseRepo: { getById: async () => null, getByName: async () => null },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "test-algorithm" }),
        getExerciseState: async () => null,
        getAlgorithmPreferences: async () => null,
      },
      algorithmRegistry: { get: async () => echoLiveInputAlgorithm },
    } as unknown as ProgressionDeps;
  }

  it("is undefined by default — a built-in/plugin algorithm that ignores it sees nothing", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps());
    expect(output?.label).toBeUndefined();
  });

  it("passes rpe/readiness straight through to the algorithm untouched", async () => {
    const output = await getSuggestion({ name: "Bench" }, deps(), undefined, undefined, { rpe: 8, readiness: 6 });
    expect(output?.label).toBe("live:8:6");
  });
});

async function planTyped(algorithmId: string, sessions: unknown[] = [], enteredAtMs = Date.now(), typed = true, lift = { weightKg: 150, reps: 5 }, extra: Record<string, unknown> = {}) {
  const { adaptiveProgression } = await import("../../progression/algorithms/adaptiveProgression");
  const { linearProgression } = await import("../../progression/algorithms/linearProgression");
  const { recipeAlgorithm } = await import("../../progression/algorithms/recipe");
  const { createProgressionRecipe } = await import("../../domain/progressionRecipe");
  const algorithms: Record<string, ProgressionAlgorithm> = {
    "logit-adaptive": adaptiveProgression,
    "linear-progression": linearProgression,
    wave: recipeAlgorithm({ ...createProgressionRecipe("5/3/1 waves"), weightFrom: "wave" }),
  };
  return getSuggestion({ name: "Squat" }, {
    workoutRepo: { listRecentSessions: async () => sessions, listAllSessions: async () => sessions },
    exerciseRepo: { getById: async () => null, getByName: async () => null },
    progressionRepo: {
      getConfig: async () => ({ algorithmId }),
      getExerciseState: async () => null,
      getAlgorithmPreferences: async () => null,
      listExerciseStates: async () => [],
      // The best lift lives on the exercise's settings row (synced).
      getExerciseSettings: async (key: string) => (key === "squat"
        ? { key, exerciseName: "Squat", createdAtMs: 0, updatedAtMs: 0, ...extra, ...(typed ? { startingLift: { ...lift, enteredAtMs } } : {}) }
        : null),
      listExerciseSettings: async () => [],
    },
    algorithmRegistry: { get: async (id: string) => algorithms[id] ?? null },
  } as unknown as ProgressionDeps);
}

describe("getSuggestion — a best lift typed in at onboarding", () => {
  const plan = planTyped;

  it("plans LogIt Adaptive's sets from it and says so in Why", async () => {
    const out = await plan("logit-adaptive");
    const weight = out!.sets[0]!.weight;
    // Estimated max 175 kg; day one is planned about 10% under it (decision D4), so well under 150 × 5.
    expect(weight).toBeGreaterThan(105);
    expect(weight).toBeLessThanOrEqual(135);
    expect(out!.reasoning!.summary![0]).toContain("best lift you entered: 150 kg × 5");
    expect(out!.reasoning!.summary!.join(" ")).not.toContain("today");
    expect(out!.change?.text).toBe("From your best lift");
    expect(out!.change?.detail).toBe("Your best lift was 150 kg × 5, so this first session is lighter. It goes up from what you do today.");
    expect(out!.reasoning!.inputs.startingLift).toBe("150 × 5");
  });

  it("starts 5/3/1 waves from it instead of waiting a session for a training max", async () => {
    const out = await plan("wave");
    expect(out!.sets.length).toBeGreaterThan(0);
    expect(out!.sets.every((s) => s.weight > 0 && s.weight < 175)).toBe(true);
  });

  it("gives Linear a working set, not the max, so its +1 rep isn't too heavy", async () => {
    const out = await plan("linear-progression");
    const weight = out!.sets[0]!.weight;
    expect(weight).toBeGreaterThan(110);
    expect(weight).toBeLessThan(150);
  });
});

describe("getSuggestion — the typed best lift once sessions are logged (round 30, call C follow-up)", () => {
  const DAY = 86_400_000;
  const now = Date.now();
  // A lighter first session, as the cautious first plan asks: 125 × 5, three sets.
  async function squat(daysAgo: number) {
    const { createSession, addExercise, addSet, finishSession } = await import("../../domain/workout");
    let s = createSession(now - daysAgo * DAY);
    s = addExercise(s, { exerciseName: "Squat" });
    for (let i = 0; i < 3; i++) s = addSet(s, s.blocks[0]!.id, { weight: 125, reps: 5, setType: "normal" });
    return finishSession(s, now - daysAgo * DAY + 3_600_000);
  }
  const top = (out: Awaited<ReturnType<typeof getSuggestion>>) => Math.max(...out!.sets.map((x) => x.weight));
  const plan = (sessions: unknown[], enteredDaysAgo: number, typed = true) => planTyped("logit-adaptive", sessions, now - enteredDaysAgo * DAY, typed);

  it("still plans from it after the first logged session, as the estimate on the exercise page does", async () => {
    const sessions = [await squat(2)];
    const [withIt, without] = [await plan(sessions, 9), await plan(sessions, 9, false)];
    expect(top(withIt)).toBeGreaterThan(top(without));
    // Not the first-session 10% any more, and never over what they said they lift.
    expect(top(withIt)).toBeLessThanOrEqual(150);
    expect(withIt!.reasoning!.summary!.join(" ")).toContain("the best lift you entered");
    // A typed lift isn't a session: "last time" is still the logged one.
    expect(withIt!.change?.text).not.toBe("From your best lift");
  });

  it("lets it go after four logged sessions", async () => {
    const sessions = [await squat(8), await squat(6), await squat(4), await squat(2)];
    expect(top(await plan(sessions, 9))).toBe(top(await plan(sessions, 9, false)));
  });

  it("lets it go six weeks on", async () => {
    const sessions = [await squat(2)];
    expect(top(await plan(sessions, 50))).toBe(top(await plan(sessions, 50, false)));
  });
});

describe("getSuggestion — Tom: a typed 180 x 1 squat and one logged session (round 30)", () => {
  const DAY = 86_400_000;
  const now = Date.now();
  async function session(daysAgo: number, weight: number, reps: number, sets: number) {
    const { createSession, addExercise, addSet, finishSession } = await import("../../domain/workout");
    let s = createSession(now - daysAgo * DAY);
    s = addExercise(s, { exerciseName: "Squat" });
    for (let i = 0; i < sets; i++) s = addSet(s, s.blocks[0]!.id, { weight, reps, setType: "normal" });
    return finishSession(s, now - daysAgo * DAY + 3_600_000);
  }
  const plan = (sessions: unknown[]) => planTyped("logit-adaptive", sessions, now - 3 * DAY, true, { weightKg: 180, reps: 1 }, { repRange: [3, 5] });
  const top = (o: Awaited<ReturnType<typeof getSuggestion>>) => Math.max(...o!.sets.map((x) => x.weight));

  it("goes from 127.5 x 5 to about 10% up (140 x 4 in a 3-5 range), not 160 x 3", async () => {
    const out = await plan([await session(1, 127.5, 5, 2)]);
    expect(top(out)).toBeLessThanOrEqual(140);
    expect(top(out)).toBeGreaterThanOrEqual(127.5);
    // Reps stay where the range puts them, not dropped to 3 by a heavier weight.
    expect(out!.sets[0]!.reps as number).toBeGreaterThanOrEqual(3);
    expect(out!.sets[0]!.reps as number).toBeLessThanOrEqual(5);
  });

  it("lets the cap go once his own sets reach the typed lift's level", async () => {
    const out = await plan([await session(1, 170, 3, 2), await session(4, 160, 3, 2)]);
    expect(top(out)).toBeGreaterThanOrEqual(170);
  });
});

describe("getSuggestion — set count outside a workout", () => {
  const echo: ProgressionAlgorithm = {
    id: "echo",
    name: "Echo",
    description: "test double",
    defaultState: null,
    suggest: (input) => ({ sets: [], nextState: null, label: `sets:${input.plannedTargets?.sets ?? "none"}` }),
  };
  const set = (orderIndex: number, setType = "normal") => ({ id: `s${orderIndex}`, setType, reps: 10, weight: 4, orderIndex, completed: true });
  const session = {
    id: "sess_1",
    startedAtMs: 1_000,
    endedAtMs: 2_000,
    blocks: [
      { id: "b1", type: "strength", orderIndex: 0, data: { exerciseName: "Lateral Raise", sets: [set(0, "warmup"), set(1), set(2)] } },
    ],
  };
  const deps = {
    workoutRepo: { listRecentSessions: async () => [session], listAllSessions: async () => [session] },
    exerciseRepo: { getById: async () => null, getByName: async () => null },
    progressionRepo: {
      getConfig: async () => ({ algorithmId: "echo" }),
      getExerciseState: async () => null,
      getAlgorithmPreferences: async () => null,
      listExerciseStates: async () => [],
    },
    algorithmRegistry: { get: async () => echo },
  } as unknown as ProgressionDeps;

  it("plans as many working sets as last time (warm-ups not counted), like Home's Progression card", async () => {
    expect((await getSuggestion({ name: "Lateral Raise" }, deps))?.label).toBe("sets:2");
  });

  it("leaves a given plan alone", async () => {
    expect((await getSuggestion({ name: "Lateral Raise" }, deps, { sets: 4 }))?.label).toBe("sets:4");
  });
});

describe("getSuggestion — a machine's own start is still a weight you can load", () => {
  it("rounds a rebased plan on a plate-loaded machine (no stack) to its increment", async () => {
    const { createSession, addExercise, addSet, finishSession } = await import("../../domain/workout");
    const now = Date.now();
    const DAY = 86_400_000;
    const at = (d: number) => now - d * DAY;
    // Last time on the other machine at 82.5; on this one, 77.5 the time before.
    const session = (d: number, kg: number, machineId: string) => {
      let s = createSession(at(d));
      s = addExercise(s, { exerciseName: "Leg Press" });
      s = addSet(s, s.blocks[0]!.id, { weight: kg, reps: 8, setType: "normal", machineId });
      return finishSession(s, at(d) + 3_600_000);
    };
    const sessions = [session(14, 77.5, "plates"), session(7, 82.5, "other")];
    const d = {
      workoutRepo: { listRecentSessions: async () => sessions, listAllSessions: async () => sessions },
      exerciseRepo: { getById: async () => null, getByName: async () => null },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "test-algorithm" }),
        getExerciseState: async () => null,
        getAlgorithmPreferences: async () => null,
      },
      algorithmRegistry: {
        get: async () => ({ ...testAlgorithm, suggest: () => ({ sets: [{ reps: 8, weight: 80 }], nextState: null }) }),
      },
    } as unknown as ProgressionDeps;

    const output = await getSuggestion({ name: "Leg Press" }, d, undefined, undefined, undefined, undefined, {
      machine: { id: "plates", name: "Plate leg press", incrementKg: 2.5 },
    });
    // 80 × 77.5 / 82.5 = 75.15…: rounded to the machine's 2.5 kg steps, not left at 75.15.
    expect(output?.sets[0]?.weight).toBe(75);
  });
});

describe("getSuggestion — the lifter's unit sets the weight step", () => {
  const echoStep: ProgressionAlgorithm = {
    id: "test-algorithm",
    name: "Echo",
    description: "Echoes the step it was given.",
    defaultState: null,
    suggest: (input) => ({ sets: [], nextState: null, label: `step:${input.incrementOverride ?? "none"}` }),
  };
  function unitDeps(weightUnit: "kg" | "lbs" | undefined, prefs: object | null = null): ProgressionDeps {
    return {
      ...deps(undefined),
      progressionRepo: { ...deps(undefined).progressionRepo, getAlgorithmPreferences: async () => prefs },
      algorithmRegistry: { get: async () => echoStep },
      ...(weightUnit ? { weightUnit: () => weightUnit } : {}),
    } as unknown as ProgressionDeps;
  }

  it("plans an lb lifter in 5 lb steps, not 2.5 kg ones", async () => {
    const out = await getSuggestion({ name: "Bench" }, unitDeps("lbs"));
    expect(Number(out?.label?.slice(5))).toBeCloseTo(2.26796, 4);
  });

  it("leaves kg lifters, and an lb lifter's own step, alone", async () => {
    expect((await getSuggestion({ name: "Bench" }, unitDeps("kg")))?.label).toBe("step:none");
    expect((await getSuggestion({ name: "Bench" }, unitDeps(undefined)))?.label).toBe("step:none");
    expect((await getSuggestion({ name: "Bench" }, unitDeps("lbs", { increment: 1.25 })))?.label).toBe("step:none");
  });
  it("a plan that starts on the empty bar starts on the lifter's own bar (21.46)", async () => {
    const echoWeight: ProgressionAlgorithm = { ...echoStep, suggest: (input) => ({ sets: [], nextState: null, label: `w:${input.plannedTargets?.weight}` }) };
    const d = { ...unitDeps("lbs"), algorithmRegistry: { get: async () => echoWeight }, emptyBarKg: () => 20.41 } as unknown as ProgressionDeps;
    expect((await getSuggestion({ name: "Squat" }, d, { sets: 3, weight: 20, emptyBar: true }))?.label).toBe("w:20.41");
    expect((await getSuggestion({ name: "Squat" }, d, { sets: 3, weight: 60 }))?.label).toBe("w:60");
  });
});

describe("getSuggestion — a week that pauses the progression", () => {
  const withGoal: ProgressionAlgorithm = {
    ...testAlgorithm,
    suggest: () => ({ sets: [{ reps: 5, weight: 100 }], nextState: null, progressGoal: { reps: 6, plan: true } }),
  };
  const d = { ...deps(undefined), algorithmRegistry: { get: async () => withGoal } } as unknown as ProgressionDeps;

  it("has nothing to beat in a deload week, and says the plan picks up after it", async () => {
    const week = { number: 5, kind: "deload" as const, name: "Deload", progression: "pauses" as const };
    const out = await getSuggestion({ name: "Bench" }, d, undefined, undefined, undefined, undefined, { week });
    expect(out?.progressGoal).toBeUndefined();
    expect(out?.change).toMatchObject({ kind: "deload", text: "Deload week" });
    const normal = await getSuggestion({ name: "Bench" }, d);
    expect(normal?.progressGoal).toBeTruthy();
  });
});

describe("getSuggestion — one plan for a lift not logged yet (round 31)", () => {
  // Typed bests are the setup answers; `repRange` is what the starter plan saves for the exercise.
  async function planFor(name: string, typed: Record<string, { weightKg: number; reps: number }>, repRange?: [number, number]) {
    const { adaptiveProgression } = await import("../../progression/algorithms/adaptiveProgression");
    const rows = Object.entries(typed).map(([n, l]) => ({ key: n.toLowerCase(), exerciseName: n, createdAtMs: 0, updatedAtMs: 0, ...(n === name && repRange ? { repRange } : {}), startingLift: { ...l, enteredAtMs: Date.now() } }));
    const deps = {
      workoutRepo: { listRecentSessions: async () => [], listAllSessions: async () => [] },
      exerciseRepo: { getById: async () => null, getByName: async () => null },
      progressionRepo: {
        getConfig: async () => ({ algorithmId: "logit-adaptive" }), getExerciseState: async () => null, getAlgorithmPreferences: async () => null, listExerciseStates: async () => [],
        getExerciseSettings: async (k: string) => rows.find((r) => r.key === k) ?? (name.toLowerCase() === k ? { key: k, exerciseName: name, createdAtMs: 0, updatedAtMs: 0, ...(repRange ? { repRange } : {}) } : null),
        listExerciseSettings: async () => rows,
      },
      algorithmRegistry: { get: async () => adaptiveProgression },
    } as unknown as ProgressionDeps;
    const session = { id: "s", blocks: [], startedAtMs: Date.now() } as never;
    const text = (o: Awaited<ReturnType<typeof getSuggestion>>) => o!.sets.map((s) => `${s.weight}x${s.reps}`).join(" ");
    return {
      // The split day's plan (preview, Home, Today's plan, workout start): the day says 3 sets.
      day: text(await getSuggestion({ name }, deps, { sets: 3 })),
      // The workout's own re-plan.
      inWorkout: text(await getSuggestion({ name }, deps, undefined, session)),
      // The first-workout summary and any screen outside a workout: no day to say how many sets.
      outside: text(await getSuggestion({ name }, deps)),
    };
  }

  it("Tom's squat and bench read the same wherever they're planned", async () => {
    const typed = { Squat: { weightKg: 180, reps: 3 }, "Bench Press": { weightKg: 120, reps: 3 } };
    for (const name of Object.keys(typed)) {
      const p = await planFor(name, typed, [3, 6]);
      expect(p.outside).toBe(p.day);
      expect(p.inWorkout).toBe(p.day);
    }
  });

  it("Eoin's bench reads the same wherever it's planned", async () => {
    const p = await planFor("Bench Press", { "Bench Press": { weightKg: 90, reps: 5 } }, [4, 8]);
    expect(p.outside).toBe(p.day);
    expect(p.inWorkout).toBe(p.day);
  });

  it("an overhead press guessed from a bench of 120 × 3 isn't cut a second time", async () => {
    const p = await planFor("Overhead Press", { "Bench Press": { weightKg: 120, reps: 3 } });
    // Bench 132 → press about 46.9 after the ratios and the 0.55 caution; the old plan was 30 × 9 (another 10% off).
    const [w] = p.day.split(" ")[0]!.split("x").map(Number);
    expect(w).toBeGreaterThanOrEqual(32.5);
    expect(w).toBeLessThanOrEqual(40);
  });
});
