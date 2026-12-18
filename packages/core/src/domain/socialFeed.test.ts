import { describe, expect, it } from "vitest";
import { withForumCards } from "./socialFeed";

describe("withForumCards", () => {
  it("slots forum cards in by time and shows each once", () => {
    const posts = [{ id: "p1", createdAt: "2026-11-25T12:00:00Z" }, { id: "p2", createdAt: "2026-11-25T08:00:00Z" }];
    const card = { id: "f1", createdAtMs: Date.parse("2026-11-25T10:00:00Z") };
    expect(withForumCards(posts, [card, card]).map((i) => i.post.id)).toEqual(["p1", "f1", "p2"]);
  });

  it("slots friends' workouts in by when they ended, each once", () => {
    const posts = [{ id: "p1", createdAt: "2026-11-25T12:00:00Z" }];
    const w = { id: "w1", atMs: Date.parse("2026-11-25T13:00:00Z") };
    const items = withForumCards(posts, [], [w, w]);
    expect(items.map((i) => [i.kind, i.post.id])).toEqual([["workout", "w1"], ["post", "p1"]]);
  });

  it("leaves out a workout its owner posted, by session or (older posts) by length, but not someone else's", () => {
    const post = (payload: object, by = "ciara") => ({ id: "p1", createdAt: "2026-11-25T12:00:00Z", authorUsername: by, type: "WorkoutSession", payloadJson: JSON.stringify(payload) });
    const w = { id: "w1", atMs: 1, username: "ciara", sessionId: "s1", duration: 60_000 };
    expect(withForumCards([post({ sessionId: "s1" })], [], [w]).map((i) => i.kind)).toEqual(["post"]);
    expect(withForumCards([post({ duration: 60_000 })], [], [w]).map((i) => i.kind)).toEqual(["post"]);
    expect(withForumCards([post({ sessionId: "other" })], [], [w]).map((i) => i.kind).sort()).toEqual(["post", "workout"]);
    expect(withForumCards([post({ sessionId: "s1" }, "liam")], [], [w]).map((i) => i.kind).sort()).toEqual(["post", "workout"]);
  });
});
