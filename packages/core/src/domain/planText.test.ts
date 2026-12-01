import { describe, expect, it } from "vitest";
import { planText } from "./planText";
import { fromDisplayWeight } from "./units";

describe("a planned exercise in words (concept audit #5)", () => {
  it("one weight: the weight once, then each set's reps", () => {
    expect(planText([{ weight: 20, reps: 10 }, { weight: 20, reps: 9 }, { weight: 20, reps: 8 }], "kg")).toBe("20 kg × 10 / 9 / 8");
    expect(planText([{ weight: 20, reps: [8, 12] }, { weight: 20, reps: [8, 12] }], "kg")).toBe("20 kg × 8–12 / 8–12");
  });
  it("weights that change are runs, in the lifter's unit", () => {
    expect(planText([{ weight: fromDisplayWeight(135, "lbs"), reps: 5 }, { weight: fromDisplayWeight(145, "lbs"), reps: 5 }], "lbs")).toBe("135 lb × 5 · 145 lb × 5");
  });
  it("no weight yet: sets and reps; bodyweight: BW", () => {
    expect(planText([{ weight: 0, reps: [8, 12] }, { weight: 0, reps: [8, 12] }, { weight: 0, reps: [8, 12] }], "kg")).toBe("3 sets × 8–12 reps");
    expect(planText([{ weight: 0, reps: 8 }, { weight: 0, reps: 7 }], "kg", true)).toBe("BW × 8 / 7");
  });
});
