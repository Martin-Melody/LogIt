import { describe, expect, it } from "vitest";
import {
  toDisplayWeight,
  fromDisplayWeight,
  roundDisplayWeight,
  formatWeight,
  trimWeight,
  formatEstimate,
  formatWeightChange,
  formatRate,
  formatBodyweight,
  weightUnitLabel,
} from "./units";

describe("weight units", () => {
  it("kg is identity", () => {
    expect(toDisplayWeight(100, "kg")).toBe(100);
    expect(fromDisplayWeight(100, "kg")).toBe(100);
  });

  it("converts kg <-> lbs", () => {
    expect(toDisplayWeight(100, "lbs")).toBeCloseTo(220.462, 2);
    expect(fromDisplayWeight(225, "lbs")).toBeCloseTo(102.058, 2);
  });

  it("round-trips a pound value within input granularity", () => {
    const kg = fromDisplayWeight(185, "lbs");
    expect(roundDisplayWeight(toDisplayWeight(kg, "lbs"), "lbs")).toBe(185);
  });

  it("rounds display to 0.5 lb / 0.25 kg", () => {
    expect(roundDisplayWeight(185.3, "lbs")).toBe(185.5);
    expect(roundDisplayWeight(100.1, "kg")).toBe(100);
    expect(roundDisplayWeight(100.2, "kg")).toBe(100.25);
  });

  it("trims trailing zeros", () => {
    expect(trimWeight(100)).toBe("100");
    expect(trimWeight(102.5)).toBe("102.5");
    expect(trimWeight(102.0)).toBe("102");
  });

  it("formats with and without unit", () => {
    expect(formatWeight(102.5, "kg")).toBe("102.5 kg");
    expect(formatWeight(102.5, "kg", { withUnit: false })).toBe("102.5");
    expect(formatWeight(100, "lbs")).toBe("220.5 lb");
  });
});

describe("one way to show a weight (concept audit #1, decisions 5 and 6)", () => {
  it("says lb, never lbs", () => {
    expect(formatWeight(fromDisplayWeight(135, "lbs"), "lbs")).toBe("135 lb");
    expect(weightUnitLabel("lbs")).toBe("lb");
  });
  it("estimates go to the plate step and say about", () => {
    expect(formatEstimate(34.75, "kg")).toBe("about 35 kg");
    expect(formatEstimate(84.6, "kg", { about: false })).toBe("85 kg");
    expect(formatEstimate(fromDisplayWeight(238.7, "lbs"), "lbs")).toBe("about 240 lb");
  });
  it("changes are signed, rates and body weight read like a scale", () => {
    expect(formatWeightChange(2.5, "kg")).toBe("+2.5 kg");
    expect(formatWeightChange(-2.27, "lbs")).toBe("−5 lb");
    expect(formatWeightChange(0, "kg")).toBe("±0 kg");
    expect(formatRate(-0.26, "kg", { signed: true })).toBe("−0.25 kg");
    expect(formatBodyweight(72.43, "kg")).toBe("72.4 kg");
  });
});
