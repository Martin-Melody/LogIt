import { describe, expect, it } from "vitest";
import { detailSay, macroSay } from "./meals";

describe("what a food row says out loud", () => {
  it("spells out the macros", () => {
    expect(macroSay({ proteinG: 13.4, carbsG: 40, fatG: 9.6 })).toBe("protein 13 g, carbs 40 g, fat 10 g");
  });
  it("turns a detail line into a sentence", () => {
    expect(detailSay("Speedway · 1 sandwich · 450 kcal · P 13")).toBe("Speedway, 1 sandwich, 450 kcal, protein 13 g");
  });
});
