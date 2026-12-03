import { describe, expect, it } from "vitest";
import { asksEffort, parseAskEffort } from "./effortQuestion";

describe("asksEffort", () => {
  const mid = { firstTime: false, lastSet: false };
  it("last set only by default, every set the first time on a lift", () => {
    expect(asksEffort({ setting: "last", ...mid })).toBe(false);
    expect(asksEffort({ setting: "last", ...mid, lastSet: true })).toBe(true);
    expect(asksEffort({ setting: "last", ...mid, firstTime: true })).toBe(true);
  });
  it("every set, or never", () => {
    expect(asksEffort({ setting: "every", ...mid })).toBe(true);
    expect(asksEffort({ setting: "off", ...mid, lastSet: true, firstTime: true })).toBe(false);
  });
  it("an exercise's own answer wins", () => {
    expect(asksEffort({ setting: "off", exercise: "every", ...mid })).toBe(true);
    expect(asksEffort({ setting: "every", exercise: "never", ...mid, lastSet: true })).toBe(false);
  });
  it("reads the old switch", () => {
    expect(parseAskEffort(null)).toBe("last");
    expect(parseAskEffort("true")).toBe("last");
    expect(parseAskEffort("false")).toBe("off");
    expect(parseAskEffort("every")).toBe("every");
  });
});
