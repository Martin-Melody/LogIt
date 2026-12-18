export function nowMs(): number {
  return Date.now();
}

export function durationMs(startAtMs: number, endedAt: number): number {
  return Math.max(0, endedAt - startAtMs);
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
// 1970-01-05T00:00:00Z was a Monday — anchoring here aligns buckets to Mon–Sun
// calendar weeks (in UTC; good enough for relative week-over-week grouping,
// not meant for display of "which week" to a user in their own timezone).
const MONDAY_EPOCH_ANCHOR_MS = 4 * MS_PER_DAY;

/** A stable, Monday-aligned week bucket index for grouping timestamps by calendar week. */
export function weekBucket(ms: number): number {
  return Math.floor((ms - MONDAY_EPOCH_ANCHOR_MS) / MS_PER_WEEK);
}

/** Inverse of weekBucket — the UTC timestamp of that bucket's Monday. For display
 * (e.g. labeling a weekly chart), not for re-deriving which week a timestamp fell in. */
export function weekBucketStartMs(bucket: number): number {
  return bucket * MS_PER_WEEK + MONDAY_EPOCH_ANCHOR_MS;
}

/** `ms` plus `n` calendar weeks, same local time of day (a clock change doesn't move it an hour). */
export function addWeeks(ms: number, n: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + 7 * n);
  return d.getTime();
}

/** Whole calendar weeks from `startMs` to `atMs` (0 = the first week; negative before the start). */
export function weekIndex(startMs: number, atMs: number): number {
  const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  return Math.floor(Math.round((midnight(atMs) - midnight(startMs)) / MS_PER_DAY) / 7);
}
