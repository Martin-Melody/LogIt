import { describe, expect, it } from "vitest";
import { nameMatches } from "./exercise";

describe("nameMatches", () => {
  it("finds every word in any order", () => {
    expect(nameMatches("Machine Chest Press", "chest press machine")).toBe(true);
    expect(nameMatches("Machine Chest Press", "chest  fly")).toBe(false);
    expect(nameMatches("Leg Press", "leg press")).toBe(true);
  });
});
