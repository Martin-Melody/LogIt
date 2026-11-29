import { describe, expect, it } from "vitest";

describe("formatTarget", () => {
  it("shows the next target in the lifter's unit, rounded like every other weight", async () => {
    const { formatTarget } = await import("./widgetInputGather");
    const out = { sets: [{ reps: 4, weight: 79.37866474995592 }, { reps: 4, weight: 79.37866474995592 }, { reps: 4, weight: 77.1 }], nextState: null };
    expect(formatTarget(out, "lbs")).toBe("3×4 @ 175lbs");
    expect(formatTarget(out, "kg")).toBe("3×4 @ 79.5kg");
  });
});
