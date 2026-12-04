// The block's own reminders (B27): "Deload week starts Monday" on the Sunday before, and "Block done" when its
// last week ends, as an inbox entry and a phone notification at 18:00. Never asks for permission; Settings ›
// Notifications › Your block turns the phone ones off. Rescheduled whenever Home works the block out.
import type { BlockToday } from "@logit/core/domain/mesocycle";
import { weekTypeLabel, weekTypeText } from "@logit/core/domain/weekTypes";
import { isNativePlatform } from "$lib/platform/isNative";
import { localInbox } from "$lib/features/inbox/localInbox";
import { log } from "@logit/core/platform/log";

const CHANNEL_ID = "block-reminders";
/** Notification ids 9240–9241. */
const ID_BASE = 9240;
const DAY = 86_400_000;
const OFF_KEY = "logit:blocks:remindersOff";

export function blockRemindersOn(): boolean {
  return typeof localStorage === "undefined" || localStorage.getItem(OFF_KEY) !== "1";
}
export function setBlockReminders(on: boolean): void {
  if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, "1");
}

type Reminder = { key: string; at: number; title: string; body: string };

/** What the block calls for from `nowMs`: the next easier week's eve, and the block's end. */
export function blockReminders(t: BlockToday, title: string, nowMs: number): Reminder[] {
  if (t.status !== "running" || !t.block.startedAtMs) return [];
  const out: Reminder[] = [];
  const start = t.block.startedAtMs;
  const n = t.block.weeks.findIndex((w, i) => i >= t.number && w && w.progression === "pauses");
  if (n >= 0) {
    const w = t.block.weeks[n]!;
    out.push({ key: `${t.block.id}:week${n + 1}`, at: start + n * 7 * DAY - 6 * 3_600_000, title: `${weekTypeLabel(w)} week starts Monday`,
      body: `${title}, week ${n + 1} of ${t.of}: ${weekTypeText(w).replace(/^./, (c) => c.toLowerCase())}.` });
  }
  out.push({ key: `${t.block.id}:done`, at: start + t.of * 7 * DAY - 6 * 3_600_000, title: `${title} is done`, body: "See how it went, and what's next." });
  return out.filter((r) => r.at > nowMs - DAY);
}

/** Inbox entries for reminders whose time has come (once each), and phone notifications for the rest. */
export async function remindBlock(t: BlockToday | null, title: string): Promise<void> {
  const now = Date.now();
  const all = t ? blockReminders(t, title, now) : [];
  for (const r of all.filter((x) => x.at <= now)) {
    localInbox.addOnce({ id: `block:${r.key}`, kind: "block", blockId: t!.block.id, exerciseName: r.title, text: r.body, createdAtMs: r.at, read: false });
  }
  if (!isNativePlatform()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: [{ id: ID_BASE }, { id: ID_BASE + 1 }] });
    if (!blockRemindersOn()) return;
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    const due = all.filter((r) => r.at > now).slice(0, 2);
    if (!due.length) return;
    if (LocalNotifications.createChannel) {
      await LocalNotifications.createChannel({ id: CHANNEL_ID, name: "Your block", description: "A deload week coming up, and a block done", importance: 3 });
    }
    await LocalNotifications.schedule({
      notifications: due.map((r, i) => ({
        id: ID_BASE + i, title: r.title, body: r.body, channelId: CHANNEL_ID, smallIcon: "ic_stat_logit",
        extra: { href: `/blocks/${t!.block.id}` }, schedule: { at: new Date(r.at), allowWhileIdle: true },
      })),
    });
  } catch (e) {
    log.warn("reminders", "Couldn't schedule block reminders", e);
  }
}
