import { describe, expect, it } from "vitest";
import { needsYouDetail, needsYouTitle, type ClientSummary, type NeedsYou } from "./coachOverview";

const DAY = 86_400_000;
const now = new Date(2026, 10, 30, 12).getTime();
const ben = { name: "Ben Client", sessions7d: 1, unread: 2 } as ClientSummary;

describe("Needs you wording (web Today and the coach's phone)", () => {
  it("says how late a check-in is", () => {
    const late: NeedsYou = { kind: "missed", at: now - 3 * DAY, client: ben, dueMs: now - 3 * DAY };
    expect(needsYouTitle(late, now)).toBe("Ben Client's check-in is 3 days late");
    expect(needsYouDetail(late, now)).toBe("1 session in the last 7 days");
    expect(needsYouTitle({ ...late, dueMs: now }, now)).toBe("Ben Client's check-in is due");
  });
  it("names a message by the client", () => {
    expect(needsYouTitle({ kind: "message", at: now, client: ben }, now)).toBe("Ben Client messaged you");
    expect(needsYouDetail({ kind: "message", at: now, client: ben }, now)).toBe("2 unread");
  });
});
