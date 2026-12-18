import { describe, expect, it, vi } from "vitest";
import { createSession, addExercise, addSet, finishSession } from "@logit/core/domain/workout";

vi.mock("$lib/deps", () => ({
  getOwnNutritionDeps: () => ({ nutritionRepo: { listWeightEntries: async () => [] } }),
  getWebNutritionDeps: () => ({ nutritionRepo: { listWeightEntries: async () => [] } }),
  getWebDeps: () => ({ exerciseRepo: { list: async () => [] } }),
}));
vi.mock("@logit/core/api/syncApi", () => ({ syncApi: { pullProfile: async () => ({ profile: { weight: 176.4, weightUnit: "lbs" } }) } }));

import { loadSessionVolume } from "./sessionVolume";

describe("loadSessionVolume", () => {
  it("counts pull-ups at bodyweight (the profile's, converted from pounds) like the phone", async () => {
    let s = addExercise(createSession(1000), { exerciseName: "Pull-Up" });
    for (let i = 0; i < 3; i++) s = addSet(s, s.blocks[0]!.id, { reps: 10, weight: 0, setType: "normal" });
    const volume = await loadSessionVolume();
    expect(volume(finishSession(s, 2000))).toBeCloseTo(3 * 10 * 80, 0);
  });
});
