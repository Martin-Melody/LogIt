import { describe, expect, it } from "vitest";
import { setsUnder, worksBestAround } from "./blockCompare";
import { templateWeeks } from "./mesocycle";

describe("every block compared (B51)", () => {
  it("says where a muscle works best, once there are three blocks", () => {
    expect(worksBestAround([{ sets: 10, changeKg: 2.5 }, { sets: 14, changeKg: 5 }])).toBe("Needs 3+ blocks");
    expect(worksBestAround([{ sets: 10, changeKg: 2.5 }, { sets: 14, changeKg: 5 }, { sets: 12, changeKg: 5 }, { sets: 16, changeKg: 2.5 }])).toBe("12–14 sets");
    expect(worksBestAround([{ sets: 6, changeKg: 0 }, { sets: 8, changeKg: 5 }, { sets: 9, changeKg: 5 }])).toBe("8+ sets");
    expect(worksBestAround([{ sets: 6, changeKg: 5 }, { sets: 8, changeKg: 5 }, { sets: 9, changeKg: 5 }])).toBe("No clear pattern");
  });
  it("plans sets a week under another planner's weeks (B53)", () => {
    expect(setsUnder(templateWeeks("build-deload", 5), new Map([["chest", 13]])).get("chest")).toEqual([13, 13, 13, 13, 7]);
  });
});
