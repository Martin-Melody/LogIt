// A coach's check-in due tomorrow (docs/user-flows.md N10): one notification at 9:00 the day
// before each open check-in closes, scheduled on the phone like workout reminders. Never asks
// for permission (coached clients grant it for pushes); the Coaching push switch turns it off.
// Rescheduled whenever Home or Check-ins work the rows out, so a sent one drops off.
import type { CheckinRow } from "@logit/core/domain/Checkin";
import { cadenceMs } from "@logit/core/domain/Checkin";
import { isNativePlatform } from "$lib/platform/isNative";
import { pushSettings } from "$lib/features/settings/pushSettings.svelte";
import { log } from "@logit/core/platform/log";

const CHANNEL_ID = "checkin-reminders";
/** Notification ids 9200–9219. */
const ID_BASE = 9200;
const MAX = 20;

/** 9:00 local on the day before `dueMs`, or null when that's already gone. */
export function reminderAt(dueMs: number, nowMs: number): number | null {
  const d = new Date(dueMs);
  d.setDate(d.getDate() - 1);
  d.setHours(9, 0, 0, 0);
  const at = d.getTime();
  return at > nowMs ? at : null;
}

/** The reminders the rows call for: open recurring check-ins whose reminder time is still ahead. */
export function remindersFor(rows: CheckinRow[], nowMs: number): { at: number; title: string; key: string }[] {
  return rows
    .filter((r) => (r.state === "due" || r.state === "draft") && !r.schedule.archived && cadenceMs(r.schedule.cadence) > 0)
    .map((r) => ({ at: reminderAt(r.dueMs, nowMs), title: `${r.schedule.name} due tomorrow`, key: `${r.schedule.id}#${r.periodIndex}` }))
    .filter((x): x is { at: number; title: string; key: string } => x.at !== null)
    .slice(0, MAX);
}

export async function remindCheckins(rows: CheckinRow[]): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: Array.from({ length: MAX }, (_, i) => ({ id: ID_BASE + i })) });
    if (pushSettings.value?.coaching === false) return;
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    const due = remindersFor(rows, Date.now());
    if (due.length === 0) return;
    if (LocalNotifications.createChannel) {
      await LocalNotifications.createChannel({ id: CHANNEL_ID, name: "Check-in reminders", description: "The day before your coach's check-in is due", importance: 3 });
    }
    await LocalNotifications.schedule({
      notifications: due.map((x, i) => ({
        id: ID_BASE + i,
        title: x.title,
        body: "Fill it in for your coach.",
        channelId: CHANNEL_ID,
        smallIcon: "ic_stat_logit",
        extra: { href: "/checkins" },
        schedule: { at: new Date(x.at), allowWhileIdle: true },
      })),
    });
  } catch (e) {
    log.warn("reminders", "Couldn't schedule check-in reminders", e);
  }
}
