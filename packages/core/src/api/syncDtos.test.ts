import { describe, expect, it } from "vitest";
import { sessionDto } from "./syncDtos";

describe("sessionDto", () => {
  it("carries the title the Sessions pages show, so friends' cards use the same name", () => {
    const s = { id: "s", name: null, startedAtMs: 1, endedAtMs: 2, blocks: [] } as never;
    expect(JSON.parse(sessionDto(s).dataJson!).autoTitle).toBeTruthy();
    expect(JSON.parse(sessionDto({ ...(s as object), name: "Legs" } as never).dataJson!).autoTitle).toBe("Legs");
  });
});
