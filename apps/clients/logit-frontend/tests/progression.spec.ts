import { test, expect, type Page } from "@playwright/test";

// ── Factories ─────────────────────────────────────────────────────────────────

function makeSet(id: string, orderIndex: number, reps: number, weight: number) {
  return { id, setType: "normal", reps, weight, orderIndex, completed: true };
}

function makeStrengthBlock(
  id: string,
  exerciseName: string,
  sets: object[],
  exerciseId?: string,
) {
  return {
    id,
    type: "strength",
    orderIndex: 0,
    data: { exerciseName, exerciseId, sets },
  };
}

function makeCompletedSession(id: string, block: object) {
  const now = Date.now();
  return {
    id,
    startedAtMs: now - 86_400_000,
    endedAtMs: now - 83_000_000,
    blocks: [block],
  };
}

function makeDraftSession(block: object) {
  return {
    id: "current-sess",
    startedAtMs: Date.now() - 600_000,
    blocks: [block],
  };
}

// ── Seed ─────────────────────────────────────────────────────────────────────

type SeedOpts = {
  draft: object;
  history?: object[];
  progressionState?: {
    key: string;
    exerciseName: string;
    workingWeight: number;
    failedAttempts?: number;
    // When the state was saved. Defaults to just now, i.e. after the history
    // sessions (already applied); earlier means the newest session is still to apply.
    savedAtMs?: number;
  };
};

async function seed(page: Page, opts: SeedOpts) {
  await page.addInitScript((o) => {
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem(
      "logit:tours:v1",
      JSON.stringify({ home: true, session: true, splits: true }),
    );
    localStorage.setItem(
      "logit:profile:v1",
      JSON.stringify({ blocksCollapsedByDefault: false }),
    );
    localStorage.setItem("logit:progression:config:v1", JSON.stringify({ algorithmId: "linear-progression" }));
    localStorage.setItem("logit:draft:v1", JSON.stringify(o.draft));

    if (o.history) {
      localStorage.setItem("logit:sessions:v1", JSON.stringify(o.history));
    }

    if (o.progressionState) {
      const s = o.progressionState;
      localStorage.setItem(
        "logit:progression:states:v1",
        JSON.stringify({
          [s.key]: {
            key: s.key,
            exerciseName: s.exerciseName,
            algorithmId: "linear-progression",
            state: {
              workingWeight: s.workingWeight,
              failedAttempts: s.failedAttempts ?? 0,
              increment: 2.5,
              repRange: [5, 8],
            },
            updatedAtMs: s.savedAtMs ?? Date.now() - 100_000,
          },
        }),
      );
    }
  }, opts);
}

async function goToSession(page: Page) {
  await page.goto("/session/current");
  await page.waitForLoadState("networkidle");
}

// ── Plan helpers ──────────────────────────────────────────────────────────────

/** Waits for the planned set rows and returns what each plans, compacted:
 * "7×80kg|6×80kg|6×80kg" (or "5–8reps" when there's no weight yet). The plan is
 * in the boxes as placeholder text until a set is done. */
async function getTargetText(page: Page): Promise<string> {
  const reps = page.getByTestId("set-reps");
  await expect(reps.first()).toBeVisible({ timeout: 5_000 });
  const weights = page.getByTestId("set-weight");
  const n = await reps.count();
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = (await reps.nth(i).inputValue()) || (await reps.nth(i).getAttribute("placeholder")) || "";
    const w = (await weights.nth(i).inputValue()) || (await weights.nth(i).getAttribute("placeholder")) || "";
    out.push(w === "" || w === "0" ? `${r}reps` : `${r}×${w}kg`);
  }
  return out.join("|");
}

// ── History lookup — name fallback ────────────────────────────────────────────

test.describe("progression history — name fallback", () => {
  test("uses history from past session with a different exerciseId", async ({ page }) => {
    // Past session has "Pec Deck" saved under OLD_ID.
    // Current draft has "Pec Deck" under NEW_ID (different — as if re-created).
    // Bug before fix: history lookup failed because IDs didn't match.
    const OLD_ID = "exdb_old_pec_deck";
    const NEW_ID = "exdb_new_pec_deck";

    const historySets = [
      makeSet("hs1", 0, 6, 80),
      makeSet("hs2", 1, 6, 80),
      makeSet("hs3", 2, 6, 80),
    ];

    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Pec Deck", [], NEW_ID)),
      history: [
        makeCompletedSession(
          "hist-sess-1",
          makeStrengthBlock("pb1", "Pec Deck", historySets, OLD_ID),
        ),
      ],
    });
    await goToSession(page);

    // Should seed from history (80kg), not the default 20kg.
    const target = await getTargetText(page);
    expect(target).toContain("80kg");
    expect(target).not.toContain("20kg");
  });

  test("uses history from past session that had no exerciseId (split-generated block)", async ({
    page,
  }) => {
    // Split-generated sessions store blocks without exerciseId.
    // Ad-hoc blocks always have an exerciseId. The lookup must still match by name.
    const historySets = [
      makeSet("hs1", 0, 7, 60),
      makeSet("hs2", 1, 7, 60),
      makeSet("hs3", 2, 7, 60),
    ];

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Overhead Press", [], "ex_core_ohp"),
      ),
      history: [
        makeCompletedSession(
          "hist-sess-1",
          // no exerciseId — as created by startSessionFromSplitDay with no id on block
          makeStrengthBlock("pb1", "Overhead Press", historySets, undefined),
        ),
      ],
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("60kg");
    expect(target).not.toContain("20kg");
  });

  test("uses history across multiple sessions with mismatched ids, taking the most recent", async ({
    page,
  }) => {
    // Two past sessions: older at 60kg, newer at 70kg (different IDs both).
    // Should seed from the most recent (70kg).
    const older = makeCompletedSession(
      "hist-old",
      makeStrengthBlock(
        "pb1",
        "Romanian Deadlift",
        [makeSet("s1", 0, 6, 60), makeSet("s2", 1, 6, 60), makeSet("s3", 2, 6, 60)],
        "exdb_rdl_v1",
      ),
    );
    // Make the older session actually older
    (older as any).endedAtMs = Date.now() - 172_800_000;
    (older as any).startedAtMs = Date.now() - 180_000_000;

    const newer = makeCompletedSession(
      "hist-new",
      makeStrengthBlock(
        "pb2",
        "Romanian Deadlift",
        [makeSet("s1", 0, 6, 70), makeSet("s2", 1, 6, 70), makeSet("s3", 2, 6, 70)],
        "exdb_rdl_v2",
      ),
    );

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Romanian Deadlift", [], "exdb_rdl_v3"),
      ),
      history: [older, newer],
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("70kg");
  });
});

// ── State recovery — stale 20 kg default ──────────────────────────────────────

test.describe("progression state — stale default recovery", () => {
  test("history weight overrides a stale 20kg saved state", async ({ page }) => {
    // The saved state has workingWeight: 20 because when it was written, history
    // lookup failed (ID mismatch). History now shows the real working weight.
    const historySets = [
      makeSet("hs1", 0, 6, 100),
      makeSet("hs2", 1, 6, 100),
      makeSet("hs3", 2, 6, 100),
    ];

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Squat", [], "exdb_squat_new"),
      ),
      history: [
        makeCompletedSession(
          "hist-1",
          makeStrengthBlock("pb1", "Squat", historySets, "exdb_squat_old"),
        ),
      ],
      // Stale state saved under new ID — workingWeight stuck at default.
      progressionState: {
        key: "exdb_squat_new",
        exerciseName: "Squat",
        workingWeight: 20,
      },
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("100kg");
    expect(target).not.toContain("20kg");
  });

  test("legitimate low working weight is not overridden when history matches", async ({ page }) => {
    // User genuinely trains at 30kg. State correctly says 30kg, history also
    // shows 30kg. Should not be bumped up to anything else.
    const historySets = [
      makeSet("hs1", 0, 6, 30),
      makeSet("hs2", 1, 6, 30),
      makeSet("hs3", 2, 6, 30),
    ];

    const EXERCISE_ID = "ex_core_ohp";

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Overhead Press", [], EXERCISE_ID),
      ),
      history: [
        makeCompletedSession(
          "hist-1",
          makeStrengthBlock("pb1", "Overhead Press", historySets, EXERCISE_ID),
        ),
      ],
      progressionState: {
        key: EXERCISE_ID,
        exerciseName: "Overhead Press",
        workingWeight: 30,
      },
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("30kg");
  });
});

// ── State key fallback — name key → id key migration ─────────────────────────

test.describe("progression state — name key fallback", () => {
  test("finds state saved under name key when current exercise has an id", async ({ page }) => {
    // State was originally saved with key = name (no exerciseId at the time).
    // Now the exercise has an id. Should find the name-keyed state.
    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Bench Press", [], "ex_core_bench"),
      ),
      progressionState: {
        key: "bench press",     // name-based key — written before exerciseId existed
        exerciseName: "Bench Press",
        workingWeight: 120,
      },
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("120kg");
  });
});

// ── Correct progression still works end-to-end ───────────────────────────────

test.describe("progression — correct behaviour unchanged", () => {
  test("shows default 0kg when there is genuinely no history", async ({ page }) => {
    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Farmers Carry", [], "exdb_farmers"),
      ),
    });
    await goToSession(page);

    // No weight to suggest yet: just the rep range.
    const target = await getTargetText(page);
    expect(target).toContain("5reps"); // the box shows the number a tick logs; the range is under the Reps heading
    expect(target).not.toContain("kg");
  });

  test("plans the next weight when last session hit the rep ceiling", async ({ page }) => {
    const EXERCISE_ID = "ex_core_bench";
    const ceilingSets = [
      makeSet("s1", 0, 8, 100),
      makeSet("s2", 1, 8, 100),
      makeSet("s3", 2, 8, 100),
    ];

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Bench Press", [], EXERCISE_ID),
      ),
      history: [
        makeCompletedSession(
          "hist-1",
          makeStrengthBlock("pb1", "Bench Press", ceilingSets, EXERCISE_ID),
        ),
      ],
      progressionState: {
        key: EXERCISE_ID,
        exerciseName: "Bench Press",
        workingWeight: 100,
        savedAtMs: Date.now() - 2 * 86_400_000,
      },
    });
    await goToSession(page);

    // Ceiling hit → today steps up, from the bottom of the range
    expect(await getTargetText(page)).toBe("5×102.5kg|5×102.5kg|5×102.5kg");
    await expect(page.getByText("+2.5kg", { exact: true })).toBeVisible();
  });

  test("plans a deload after two consecutive failures", async ({ page }) => {
    const EXERCISE_ID = "ex_core_squat";
    const failureSets = [
      makeSet("s1", 0, 3, 100),
      makeSet("s2", 1, 4, 100),
      makeSet("s3", 2, 3, 100),
    ];

    await seed(page, {
      draft: makeDraftSession(
        makeStrengthBlock("b1", "Squat", [], EXERCISE_ID),
      ),
      history: [
        makeCompletedSession(
          "hist-1",
          makeStrengthBlock("pb1", "Squat", failureSets, EXERCISE_ID),
        ),
      ],
      progressionState: {
        key: EXERCISE_ID,
        exerciseName: "Squat",
        workingWeight: 100,
        failedAttempts: 1, // second failure triggers deload
        savedAtMs: Date.now() - 2 * 86_400_000,
      },
    });
    await goToSession(page);

    expect(await getTargetText(page)).toContain("5×90kg");
    await expect(page.getByText("Deload", { exact: true })).toBeVisible();
  });
});

// ── excludeFromProgression ───────────────────────────────────────────────────

test.describe("excludeFromProgression", () => {
  test("excluded session is not counted in progression history", async ({ page }) => {
    // History has one session at 80kg that is excluded from progression.
    // With no valid history the suggestion should fall back to 0kg default.
    const EXERCISE_ID = "ex_core_bench";
    const historySets = [
      makeSet("hs1", 0, 8, 80),
      makeSet("hs2", 1, 8, 80),
      makeSet("hs3", 2, 8, 80),
    ];

    const excludedSession = {
      ...makeCompletedSession("hist-excluded", makeStrengthBlock("pb1", "Bench Press", historySets, EXERCISE_ID)),
      excludeFromProgression: true,
    };

    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Bench Press", [], EXERCISE_ID)),
      history: [excludedSession],
    });
    await goToSession(page);

    // Excluded history means no valid data → no weight yet, just the rep range
    const target = await getTargetText(page);
    expect(target).toContain("5reps"); // the box shows the number a tick logs; the range is under the Reps heading
    expect(target).not.toContain("80kg");
  });

  test("non-excluded session still contributes to history", async ({ page }) => {
    // One excluded session at 50kg, one valid session at 80kg.
    // Should use the 80kg session.
    const EXERCISE_ID = "ex_core_bench";
    const sets80 = [makeSet("s1", 0, 6, 80), makeSet("s2", 1, 6, 80), makeSet("s3", 2, 6, 80)];
    const sets50 = [makeSet("s4", 0, 6, 50), makeSet("s5", 1, 6, 50), makeSet("s6", 2, 6, 50)];

    const validSession = makeCompletedSession("hist-valid", makeStrengthBlock("pb1", "Bench Press", sets80, EXERCISE_ID));
    const excludedSession = {
      ...makeCompletedSession("hist-excl", makeStrengthBlock("pb2", "Bench Press", sets50, EXERCISE_ID)),
      excludeFromProgression: true,
    };

    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Bench Press", [], EXERCISE_ID)),
      history: [excludedSession, validSession],
    });
    await goToSession(page);

    const target = await getTargetText(page);
    expect(target).toContain("80kg");
    expect(target).not.toContain("50kg");
  });
});

// ── Exercise type — assisted ─────────────────────────────────────────────────

const CUSTOM_EXERCISE_KEY = "logit:exercises:custom";

function makeCustomExercise(id: string, name: string, exerciseType: string) {
  return {
    id,
    name,
    notes: null,
    isCore: false,
    createdAtMs: Date.now() - 1_000_000,
    primaryMuscles: [],
    secondaryMuscles: [],
    exerciseType,
  };
}

async function seedExercises(page: Page, exercises: object[]) {
  await page.addInitScript((items) => {
    localStorage.setItem("logit:exercises:custom", JSON.stringify(items));
  }, exercises);
}

test.describe("exercise type — assisted", () => {
  test("hitting the rep ceiling decreases assistance weight", async ({ page }) => {
    // Assisted dips with 30kg assistance; user hit ceiling (8 reps all sets).
    // Next suggestion should be 30 - 2.5 = 27.5kg assistance.
    const EXERCISE_ID = "ex_assisted_dips";
    const historySets = [
      makeSet("hs1", 0, 8, 30),
      makeSet("hs2", 1, 8, 30),
      makeSet("hs3", 2, 8, 30),
    ];

    await seedExercises(page, [makeCustomExercise(EXERCISE_ID, "Assisted Dips", "assisted")]);
    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Assisted Dips", [], EXERCISE_ID)),
      history: [makeCompletedSession("hist-1", makeStrengthBlock("pb1", "Assisted Dips", historySets, EXERCISE_ID))],
    });
    await goToSession(page);

    // Should plan the reduced assistance weight
    expect(await getTargetText(page)).toContain("5×27.5kg");
    await expect(page.getByText("−2.5kg assist", { exact: true })).toBeVisible();
  });

  test("missing the rep floor increases assistance weight on deload", async ({ page }) => {
    // Assisted dips at 20kg; user failed twice (failedAttempts saved as 1, second failure triggers deload).
    // Deload for assisted = add more assistance: 20 + 2.5 = 22.5kg.
    const EXERCISE_ID = "ex_assisted_dips2";
    const failureSets = [
      makeSet("s1", 0, 3, 20),
      makeSet("s2", 1, 4, 20),
      makeSet("s3", 2, 3, 20),
    ];

    await seedExercises(page, [makeCustomExercise(EXERCISE_ID, "Assisted Dips", "assisted")]);
    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Assisted Dips", [], EXERCISE_ID)),
      history: [makeCompletedSession("hist-1", makeStrengthBlock("pb1", "Assisted Dips", failureSets, EXERCISE_ID))],
      progressionState: {
        key: EXERCISE_ID,
        exerciseName: "Assisted Dips",
        workingWeight: 20,
        failedAttempts: 1,
        savedAtMs: Date.now() - 2 * 86_400_000,
      },
    });
    await goToSession(page);

    // Deload for assisted = more assistance
    expect(await getTargetText(page)).toContain("5×22.5kg");
    await expect(page.getByText("Deload", { exact: true })).toBeVisible();
  });
});

// ── Analytics — exercise type and excluded sessions ───────────────────────────

async function goToProgress(page: Page, exerciseName: string) {
  await page.goto("/progress?tab=exercises");
  await page.waitForLoadState("networkidle");
  // Click the exercise in the list if it's not already auto-selected
  const btn = page.getByRole("button", { name: exerciseName, exact: false });
  if (await btn.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await btn.click();
    await page.waitForLoadState("networkidle");
  }
}

/** The value shown in the analytics metric tile with the given label. */
function metricTile(page: Page, label: string) {
  return page
    .locator("div.text-center", { has: page.getByText(label, { exact: true }) })
    .locator("p")
    .first();
}

async function seedHistory(page: Page, opts: { history: object[]; exercises?: object[] }) {
  await page.addInitScript((o) => {
    localStorage.setItem("logit:onboarding:v1", JSON.stringify({ completed: true }));
    localStorage.setItem("logit:tours:v1", JSON.stringify({ home: true, session: true, splits: true }));
    localStorage.setItem("logit:progression:config:v1", JSON.stringify({ algorithmId: "linear-progression" }));
    localStorage.setItem("logit:analytics:config:v1", JSON.stringify({ analyticsId: "basic-analytics" }));
    localStorage.setItem("logit:sessions:v1", JSON.stringify(o.history));
    if (o.exercises) {
      localStorage.setItem("logit:exercises:custom", JSON.stringify(o.exercises));
    }
  }, opts);
}

test.describe("analytics — excluded sessions", () => {
  test("excluded session is not counted in analytics", async ({ page }) => {
    const EXERCISE_ID = "ex_core_bench";
    // Two sessions: one normal at 100kg, one excluded at 120kg.
    // Analytics should only see the 100kg session → max weight shown as 100kg.
    const sets100 = [makeSet("s1", 0, 6, 100), makeSet("s2", 1, 6, 100), makeSet("s3", 2, 6, 100)];
    const sets120 = [makeSet("s4", 0, 6, 120), makeSet("s5", 1, 6, 120), makeSet("s6", 2, 6, 120)];

    const validSession = makeCompletedSession("sess-a", makeStrengthBlock("b1", "Bench Press", sets100, EXERCISE_ID));
    const excludedSession = {
      ...makeCompletedSession("sess-b", makeStrengthBlock("b2", "Bench Press", sets120, EXERCISE_ID)),
      excludeFromProgression: true,
    };

    await seedHistory(page, { history: [validSession, excludedSession] });
    await goToProgress(page, "Bench Press");

    // The excluded 120kg session must not lift Max weight (would be 120kg) or
    // the Sessions count (would be 2). Est. 1RM legitimately reads 120kg here
    // (Epley of 100kg × 6), so assert the tiles rather than raw text.
    await expect(metricTile(page, "Max weight")).toHaveText("100 kg");
    await expect(metricTile(page, "Sessions")).toHaveText("1");
  });
});

test.describe("analytics — assisted exercise", () => {
  test("shows assistance weight and reduction trend, not max weight", async ({ page }) => {
    const EXERCISE_ID = "ex_custom_adips";
    // Two sessions: 30kg assist then 27.5kg assist (progress = lower).
    const sets30 = [makeSet("s1", 0, 8, 30), makeSet("s2", 1, 8, 30), makeSet("s3", 2, 8, 30)];
    const sets275 = [makeSet("s4", 0, 8, 27.5), makeSet("s5", 1, 8, 27.5), makeSet("s6", 2, 8, 27.5)];

    const sess1 = { ...makeCompletedSession("sess-1", makeStrengthBlock("b1", "Assisted Dips", sets30, EXERCISE_ID)), startedAtMs: Date.now() - 200_000_000, endedAtMs: Date.now() - 190_000_000 };
    const sess2 = makeCompletedSession("sess-2", makeStrengthBlock("b2", "Assisted Dips", sets275, EXERCISE_ID));

    await seedHistory(page, {
      history: [sess1, sess2],
      exercises: [makeCustomExercise(EXERCISE_ID, "Assisted Dips", "assisted")],
    });
    await goToProgress(page, "Assisted Dips");

    // Should show "Min assistance" metric and reduction insight, not "Est. 1RM"
    await expect(page.getByText("Min assistance", { exact: false })).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/Reduced assistance/)).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText("Est. 1RM")).not.toBeVisible();
  });
});

test.describe("analytics — bodyweight exercise", () => {
  test("shows rep-based metrics for zero-weight sets", async ({ page }) => {
    const EXERCISE_ID = "ex_custom_pullup";
    // Two sessions of bodyweight pull-ups (weight = 0).
    const sets10 = [makeSet("s1", 0, 10, 0), makeSet("s2", 1, 10, 0), makeSet("s3", 2, 9, 0)];
    const sets12 = [makeSet("s4", 0, 12, 0), makeSet("s5", 1, 11, 0), makeSet("s6", 2, 11, 0)];

    const sess1 = { ...makeCompletedSession("sess-1", makeStrengthBlock("b1", "Pull-Up", sets10, EXERCISE_ID)), startedAtMs: Date.now() - 200_000_000, endedAtMs: Date.now() - 190_000_000 };
    const sess2 = makeCompletedSession("sess-2", makeStrengthBlock("b2", "Pull-Up", sets12, EXERCISE_ID));

    await seedHistory(page, {
      history: [sess1, sess2],
      exercises: [makeCustomExercise(EXERCISE_ID, "Pull-Up", "bodyweight")],
    });
    await goToProgress(page, "Pull-Up");

    // Should show "Max reps" metric and rep trend, not "Est. 1RM"
    await expect(metricTile(page, "Max reps")).toHaveText("12 reps");
    await expect(page.getByText(/Up \d+ reps from last session/)).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText("Est. 1RM")).not.toBeVisible();
  });
});

// ── Bodyweight-relative loads ─────────────────────────────────────────────────

test.describe("bodyweight loads", () => {
  test("plans each dip set from its own weight last time, shown relative to BW", async ({ page }) => {
    // Two sets at bodyweight, then two with 25 kg of help once tired.
    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Dips", [])),
      history: [
        makeCompletedSession(
          "h1",
          makeStrengthBlock("hb1", "Dips", [
            makeSet("a", 0, 10, 0),
            makeSet("b", 1, 6, 0),
            makeSet("c", 2, 10, -25),
            makeSet("d", 3, 7, -25),
          ]),
        ),
      ],
    });
    await goToSession(page);

    // Sets 1 and 3 hit 8 → up 2.5 (BW+2.5, BW−22.5); sets 2 and 4 aim for one more rep.
    await expect.poll(() => getTargetText(page)).toBe("5×2.5kg|7reps|5×-22.5kg|8×-25kg");
    await expect(page.getByTestId("set-last")).toHaveText(["BW × 10", "BW × 6", "BW−25 × 10", "BW−25 × 7"]);
    await expect(page.getByText("+2.5kg on 2 sets")).toBeVisible();
    await expect(page.getByRole("button", { name: /Warm-up ramp/ })).toHaveCount(0);
  });

  test("a set's details open under it from the swipe's edit; the last tick asks how hard it was", async ({ page }) => {
    await seed(page, {
      draft: makeDraftSession(makeStrengthBlock("b1", "Dips", [])),
      history: [
        makeCompletedSession("h1", makeStrengthBlock("hb1", "Dips", [makeSet("a", 0, 6, -25), makeSet("b", 1, 6, -25), makeSet("c", 2, 6, -25)])),
      ],
    });
    await goToSession(page);
    await expect.poll(() => getTargetText(page)).toBe("7×-25kg|7×-25kg|7×-25kg");

    // Swipe left shows edit and delete; edit opens the set's options sheet (design canvas
    // S-set-options). Tapping the set number does nothing but drag. Every tap in it saves.
    await page.getByTestId("set-number").nth(1).click();
    await expect(page.getByTestId("set-options")).toHaveCount(0);
    await page.getByRole("button", { name: "Edit set" }).nth(1).dispatchEvent("click");
    const options = page.getByTestId("set-options");
    await expect(options).toBeVisible();
    await expect(options.getByRole("button", { name: /Delete/ })).toHaveCount(1);
    await options.getByRole("button", { name: "2 left (RPE 8)" }).click();
    await expect(page.getByTestId("set-number").nth(1)).toContainText("2 left");
    await page.keyboard.press("Escape");
    await expect(options).toHaveCount(0);

    // How many more were in it (S-D) is asked once per exercise, after its last set (decision 7).
    const ask = page.getByTestId("effort-prompt");
    await page.getByRole("button", { name: "Mark complete" }).first().click();
    await expect(ask).toHaveCount(0);
    await page.getByRole("button", { name: "Mark complete" }).first().click();
    await expect(ask).toHaveCount(0);
    await page.getByRole("button", { name: "Mark complete" }).first().click();
    await expect(ask).toBeVisible();
    await page.waitForTimeout(450); // the question ignores taps in its first 400 ms
    await page.waitForTimeout(450); // the question ignores taps in its first 400 ms
  await ask.getByRole("button", { name: "1 left" }).click();
    await expect(ask).toHaveCount(0);
    await expect(page.getByTestId("set-number").nth(2)).toContainText("1 left");
    await expect(page.getByTestId("set-reps").nth(2)).toHaveValue("7");
  });
});
