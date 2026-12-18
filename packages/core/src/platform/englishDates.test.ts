import { expect, test } from "vitest";
import { useEnglishDates } from "./englishDates";

test("a Polish phone gets English dates, day first", () => {
  const d = new Date(2026, 11, 23, 15, 5);
  useEnglishDates("en-US");
  expect(d.toLocaleDateString("pl-PL", { month: "short" })).not.toBe("Dec");
  useEnglishDates("pl-PL");
  expect(d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })).toBe("Wed 23 Dec");
  expect(new Intl.DateTimeFormat(undefined, { month: "long" }).format(d)).toBe("December");
  expect(d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })).toBe("15:05");
  // An explicit locale is left alone.
  expect(d.toLocaleDateString("pl-PL", { month: "long" })).toBe("grudzień");
});
