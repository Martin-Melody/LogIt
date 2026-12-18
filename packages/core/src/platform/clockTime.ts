/** Clock times follow the phone: 12-hour with AM/PM on US, Canadian, Australian... English phones, 24-hour on UK/Irish ones
 * and on every non-English phone (the app's dates are en-GB there, see englishDates.ts). Stored times stay "HH:MM" 24-hour. */
const phoneTag = (): string => globalThis.navigator?.languages?.[0] ?? globalThis.navigator?.language ?? "en-IE";

export function uses12Hour(tag: string = phoneTag()): boolean {
  if (!/^en\b/i.test(tag)) return false;
  try {
    return new Intl.DateTimeFormat(tag, { hour: "numeric" }).resolvedOptions().hour12 === true;
  } catch {
    return false;
  }
}

/** "17:25" or "5:25 PM" for a moment (ms or Date) or a stored "HH:MM". Invalid input gives "". */
export function formatClock(at: number | Date | string, tag: string = phoneTag()): string {
  let d: Date;
  if (typeof at === "string") {
    const m = /^(\d{1,2}):(\d{2})/.exec(at.trim());
    if (!m) return "";
    d = new Date(2000, 0, 1, Number(m[1]), Number(m[2]));
  } else d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const twelve = uses12Hour(tag);
  return new Intl.DateTimeFormat(twelve ? tag : "en-GB", {
    hour: twelve ? "numeric" : "2-digit",
    minute: "2-digit",
    hourCycle: twelve ? "h12" : "h23",
  }).format(d);
}
