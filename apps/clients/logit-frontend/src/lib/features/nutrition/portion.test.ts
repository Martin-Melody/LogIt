import { describe, expect, it } from "vitest";
import { stepFor, type PortionOption } from "./portion";

// What AmountSheet's − / + do: snap to the step grid, then one step.
const slice = { id: "slice", label: "slice", grams: 40 } as PortionOption;
const tap = (a: number, d: 1 | -1) => {
  const s = stepFor(slice, a, d);
  return Math.max(s, d > 0 ? Math.floor(a / s + 1e-9) * s + s : Math.ceil(a / s - 1e-9) * s - s);
};

describe("serving steps (round 27, J14: + gave 1.5 slices for someone meaning 2)", () => {
  it("whole servings from 1, quarters below it", () => {
    expect([1, 2].map((a) => tap(a, 1))).toEqual([2, 3]);
    expect(tap(1.5, 1)).toBe(2);
    expect(tap(0.5, 1)).toBe(0.75);
    expect(tap(2, -1)).toBe(1);
    expect(tap(1, -1)).toBe(0.75);
  });
  it("grams keep their own steps", () => {
    expect(stepFor({ id: "g", label: "g", grams: null } as PortionOption, 137)).toBe(10);
  });
});
