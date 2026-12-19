import { describe, expect, it } from "vitest";
import { listNumbers, nextSetsText, setDoneText } from "./setAnnouncements";

describe("set announcements", () => {
  it("says the set, its load and the rest", () => {
    expect(setDoneText("Set 1", "40 kg", 3, 90_000)).toBe("Set 1 done, 40 kg × 3. Rest 1:30.");
    expect(setDoneText("Set 3", "40 kg", 3, null)).toBe("Set 3 done, 40 kg × 3.");
  });
  it("groups sets that moved to the same weight", () => {
    expect(nextSetsText([{ n: 2, load: "45 kg" }, { n: 3, load: "45 kg" }])).toBe("Sets 2 and 3 now 45 kg");
    expect(nextSetsText([{ n: 2, load: "45 kg" }])).toBe("Set 2 now 45 kg");
    expect(nextSetsText([{ n: 2, load: "45 kg" }, { n: 3, load: "50 kg" }])).toBe("Set 2 now 45 kg, Set 3 now 50 kg");
    expect(listNumbers([2, 3, 4])).toBe("2, 3 and 4");
  });
});
