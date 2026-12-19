import { expect, test } from "vitest";
import { formatClock, uses12Hour } from "./clockTime";

test("12-hour only on English phones whose region uses it", () => {
  expect(["en-US", "en-CA", "en-AU"].map((t) => uses12Hour(t))).toEqual([true, true, true]);
  expect(["en-GB", "en-IE", "pl-PL", "de-DE", "fr-FR"].map((t) => uses12Hour(t))).toEqual([false, false, false, false, false]);
});

test("one formatter for moments and stored HH:MM", () => {
  const d = new Date(2026, 11, 23, 5, 25);
  expect(formatClock(d, "en-US")).toMatch(/^5:25\s?AM$/i);
  expect(formatClock("17:05", "en-US")).toMatch(/^5:05\s?PM$/i);
  expect(formatClock("00:30", "en-US")).toMatch(/^12:30\s?AM$/i);
  expect(formatClock(d, "en-GB")).toBe("05:25");
  expect(formatClock("17:05", "pl-PL")).toBe("17:05");
  expect(formatClock(d.getTime(), "en-IE")).toBe("05:25");
  expect(formatClock("nope")).toBe("");
});
