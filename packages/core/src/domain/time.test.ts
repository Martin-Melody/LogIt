import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addWeeks, weekBucket, weekIndex } from "./time";

describe("weekBucket", () => {
  it("groups timestamps within the same Mon–Sun week into the same bucket", () => {
    const monday = Date.UTC(2026, 8, 7); // 2026-09-07 is a Monday
    const wednesday = monday + 2 * 86_400_000;
    const sunday = monday + 6 * 86_400_000 + 23 * 3_600_000;
    expect(weekBucket(monday)).toBe(weekBucket(wednesday));
    expect(weekBucket(monday)).toBe(weekBucket(sunday));
  });

  it("puts the following Monday in the next bucket", () => {
    const monday = Date.UTC(2026, 8, 7);
    const nextMonday = monday + 7 * 86_400_000;
    expect(weekBucket(nextMonday)).toBe(weekBucket(monday) + 1);
  });
});

describe("week arithmetic across clock changes (Europe/Dublin)", () => {
  const prev = process.env.TZ;
  beforeAll(() => { process.env.TZ = "Europe/Dublin"; });
  afterAll(() => { process.env.TZ = prev; });

  it("a week is a calendar week over the last Sunday of March and October", () => {
    const spring = new Date(2027, 2, 22).getTime(); // Mon, clocks go forward Sun 28 Mar
    expect(weekIndex(spring, new Date(2027, 3, 5).getTime())).toBe(2);
    expect(weekIndex(spring, new Date(2027, 3, 4, 23, 30).getTime())).toBe(1);
    expect(new Date(addWeeks(spring, 2)).getHours()).toBe(0);
    expect(addWeeks(spring, 2)).toBe(new Date(2027, 3, 5).getTime());
    const autumn = new Date(2026, 9, 19).getTime(); // Mon, clocks go back Sun 25 Oct
    expect(weekIndex(autumn, new Date(2026, 10, 2).getTime())).toBe(2);
    expect(weekIndex(autumn, new Date(2026, 10, 1, 23, 30).getTime())).toBe(1);
    expect(addWeeks(autumn, 2)).toBe(new Date(2026, 10, 2).getTime());
  });
});
