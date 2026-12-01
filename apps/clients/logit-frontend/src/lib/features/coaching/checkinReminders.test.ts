import { describe, expect, it, vi } from "vitest";
vi.mock("$lib/features/settings/pushSettings.svelte", () => ({ pushSettings: { value: null } }));
import { reminderAt, remindersFor } from "./checkinReminders";
import { createCheckinSchedule, type CheckinRow, type CheckinSchedule } from "@logit/core/domain/Checkin";

const at = (s: string) => new Date(s).getTime();

describe("check-in reminders", () => {
  it("is 9:00 the day before it's due, and nothing once that has gone", () => {
    expect(reminderAt(at("2026-11-30T18:30:00"), at("2026-11-28T12:00:00"))).toBe(at("2026-11-29T09:00:00"));
    expect(reminderAt(at("2026-11-30T18:30:00"), at("2026-11-29T10:00:00"))).toBeNull();
  });

  it("only reminds about open recurring check-ins", () => {
    const weekly = { ...createCheckinSchedule("Weekly check-in"), cadence: "weekly" as const };
    const manual = { ...createCheckinSchedule("Photos"), cadence: "manual" as const };
    const row = (schedule: CheckinSchedule, state: CheckinRow["state"]): CheckinRow =>
      ({ schedule, periodIndex: 0, periodStartMs: 0, dueMs: at("2026-11-30T18:30:00"), state });
    const now = at("2026-11-28T12:00:00");
    expect(remindersFor([row(weekly, "due"), row(weekly, "sent"), row(manual, "due")], now).map((x) => x.title)).toEqual(["Weekly check-in due tomorrow"]);
    expect(remindersFor([row(weekly, "draft")], now)).toHaveLength(1);
  });
});
