import { describe, expect, it } from "vitest";
import { amountOnSwitch, portionLabel, portionOptions, rowPortion, servingText, stepFor, type PortionOption } from "./portion";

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

describe("round 30 food logging", () => {
  const unit = (id: string) => ({ id, label: id, grams: null }) as PortionOption;

  it("switching to ml or g keeps the amount picked so far (milk: 1 × 100 ml serving → 100 ml, not 1 ml)", () => {
    expect(amountOnSwitch(unit("ml"), 100)).toBe(100);
    expect(amountOnSwitch(unit("g"), 236.6)).toBe(237);
    expect(amountOnSwitch(unit("g"), 0)).toBe(100);
    expect(amountOnSwitch(slice, 100)).toBe(1);
    expect(amountOnSwitch(unit("oz"), 100)).toBe(1);
  });

  it("rounds float noise in serving labels from the food database", () => {
    expect(servingText("236.58799999999997g")).toBe("236.6 g");
    expect(servingText("100.0g")).toBe("100 g");
    expect(servingText("8 ONZ (227 g)")).toBe("8 oz (227 g)");
    expect(servingText("1 cup (240 ml)")).toBe("1 cup (240 ml)");
    const servings = [{ id: "s1", label: "236.58799999999997g", grams: 237 }];
    expect(rowPortion({ servings }).label).toBe("236.6 g");
    expect(portionOptions(servings)[0].label).toBe("236.6 g");
  });

  it("a recipe that was never weighed logs as servings, without a notional (100 g)", () => {
    const serving = { id: "serving", label: "1 serving", grams: 100 } as PortionOption;
    expect(portionLabel(1, serving, null)).toBe("1 serving");
    expect(portionLabel(2, serving, null)).toBe("2 × 1 serving");
    expect(portionLabel(1, serving, 100)).toBe("1 serving (100 g)");
  });
});
