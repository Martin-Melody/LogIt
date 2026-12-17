import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ follow: vi.fn(), unfollow: vi.fn() }));
vi.mock("@logit/core/api/socialApi", () => ({ socialApi: api }));

import { followChanges, followStatus, setFollowing } from "./followStatus.svelte";

describe("setFollowing", () => {
  beforeEach(() => vi.clearAllMocks());

  it("updates the shared state and tells the screens, whoever followed", async () => {
    api.follow.mockResolvedValue("following");
    const before = followChanges.n;
    expect(await setFollowing("ciara", true, "search")).toBe("following");
    expect(followStatus.ciara).toBe("following");
    expect(followChanges).toEqual({ n: before + 1, by: "search" });

    await setFollowing("ciara", false);
    expect(followStatus.ciara).toBe("none");
    expect(followChanges.n).toBe(before + 2);
  });

  it("changes nothing when the server says no", async () => {
    api.follow.mockRejectedValue(new Error("409"));
    const before = followChanges.n;
    await expect(setFollowing("liam", true)).rejects.toThrow();
    expect(followStatus.liam).toBeUndefined();
    expect(followChanges.n).toBe(before);
  });
});
