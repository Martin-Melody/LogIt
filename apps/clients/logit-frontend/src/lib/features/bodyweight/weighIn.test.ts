import { describe, expect, it } from "vitest";
import { parseWeighIn } from "./weighIn";

describe("parseWeighIn", () => {
  it("takes up to two decimals, with a point or a comma", () => {
    expect(parseWeighIn("82.35")).toBe(82.35);
    expect(parseWeighIn("82,35")).toBe(82.35);
    expect(parseWeighIn(" 82.4 ")).toBe(82.4);
    expect(parseWeighIn("82.356")).toBe(82.36);
  });

  it("refuses what isn't a weight", () => {
    for (const bad of ["", "  ", "abc", "0", "-80", "1000", "82..3"]) expect(parseWeighIn(bad)).toBeNull();
  });
});
