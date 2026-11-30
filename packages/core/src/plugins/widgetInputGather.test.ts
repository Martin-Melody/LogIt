import { describe, expect, it } from "vitest";

describe("formatTarget", () => {
  it("shows the next target in the lifter's unit, rounded like every other weight", async () => {
    const { formatTarget } = await import("./widgetInputGather");
    const out = { sets: [{ reps: 4, weight: 79.37866474995592 }, { reps: 4, weight: 79.37866474995592 }, { reps: 4, weight: 77.1 }], nextState: null };
    expect(formatTarget(out, "lbs")).toBe("175 lb × 4 / 4 · 170 lb × 4");
    expect(formatTarget(out, "kg")).toBe("79.5 kg × 4 / 4 · 77 kg × 4");
  });
});
