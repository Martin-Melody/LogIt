import { describe, expect, it, vi } from "vitest";
import { setActiveOwnerId } from "./activeOwner";

describe("lastShown", () => {
  it("keeps a screen's last value until the account changes", async () => {
    const { keepShown, lastShown } = await import("./lastShown");
    setActiveOwnerId("a");
    expect(keepShown("logit:shown:x", [1])).toEqual([1]);
    expect(lastShown("logit:shown:x")).toEqual([1]);
    setActiveOwnerId("b");
    expect(lastShown("logit:shown:x")).toBeUndefined();
  });

  it("saves the plain ones on the phone, per account, for the next run", async () => {
    vi.useFakeTimers();
    setActiveOwnerId("c");
    let m = await import("./lastShown");
    m.keepShown("logit:shown:insights:4w", [{ id: "lifts" }]);
    m.keepShown("logit:shown:sessions-300", [{ id: "big" }]); // memory only
    vi.advanceTimersByTime(1500);
    // The next run of the app: fresh modules, same phone storage.
    vi.resetModules();
    const owner = await import("./activeOwner");
    owner.setActiveOwnerId("c");
    m = await import("./lastShown");
    expect(m.lastShown("logit:shown:insights:4w")).toEqual([{ id: "lifts" }]);
    expect(m.lastShown("logit:shown:sessions-300")).toBeUndefined();
    owner.setActiveOwnerId("d");
    expect(m.lastShown("logit:shown:insights:4w")).toBeUndefined();
    vi.useRealTimers();
  });
});
