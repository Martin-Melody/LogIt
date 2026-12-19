import { describe, expect, it } from "vitest";
import { pageTitle } from "./pageTitle";

describe("pageTitle", () => {
  it("names the main screens and falls back to the route's last fixed word", () => {
    expect(pageTitle("/")).toBe("Home");
    expect(pageTitle("/sessions/[id]")).toBe("Workout");
    expect(pageTitle("/settings/units")).toBe("Units");
    expect(pageTitle("/settings/places/[id]/machine/[machineId]")).toBe("Machine");
    expect(pageTitle(null)).toBe("LogIt");
  });
});
