// "Plan my weights" is the progression config: none (what "Disable suggestions" left) means off.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";

const repo = vi.hoisted(() => ({ config: null as { algorithmId: string } | null }));
vi.mock("$lib/usecases/progressionDeps", () => ({
  getProgressionDeps: () => ({
    progressionRepo: {
      getConfig: async () => repo.config,
      saveConfig: async (c: { algorithmId: string }) => { repo.config = c; },
      clearConfig: async () => { repo.config = null; },
    },
  }),
}));

import { planning, setPlanning, syncPlanning } from "$lib/stores/planning.store";
import { DEFAULT_PROGRESSION_ALGORITHM_ID } from "@logit/core/progression/localAlgorithmRegistry";

beforeEach(() => {
  localStorage.clear();
  repo.config = null;
});

describe("planning", () => {
  it("an account that had disabled suggestions starts with the switch off", async () => {
    repo.config = null;
    await syncPlanning();
    expect(get(planning)).toBe(false);
  });

  it("an account with an algorithm has it on", async () => {
    repo.config = { algorithmId: "linear-progression" };
    await syncPlanning();
    expect(get(planning)).toBe(true);
  });

  it("the switch and the progression config are one value", async () => {
    await setPlanning(true);
    expect(repo.config).toEqual({ algorithmId: DEFAULT_PROGRESSION_ALGORITHM_ID });
    expect(get(planning)).toBe(true);
    await setPlanning(false);
    expect(repo.config).toBeNull();
    expect(get(planning)).toBe(false);
  });
});
