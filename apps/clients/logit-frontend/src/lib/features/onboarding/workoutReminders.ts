// "Remind me on those days" (design canvas O5): a notification on each training day at the
// time the person picked, with that day's workout. Set up after the first workout. Android's
// permission is asked only after the app has said what the reminders are, and a "no" is never
// asked again. Kept per account; switching account reschedules for the one now in use.
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { onActiveOwnerChange } from "$lib/data/activeOwner";
import { isNativePlatform } from "$lib/platform/isNative";
import { log } from "@logit/core/platform/log";
import { addDays } from "@logit/core/domain/dateIso";
import { localDateIso } from "@logit/core/domain/nutrition";
import { homeWeek, reminderDays } from "@logit/core/domain/splitSchedule";
import { get } from "svelte/store";
import { activeSplit } from "$lib/stores/activeSplit.store";
import { recentSessions } from "$lib/stores/recentSessions.store";
import { planStartIso } from "./firstWeek";
import { refreshWeekSessions } from "./weekSessions";

const KEY = "logit:reminders:workout";
const CHANNEL_ID = "workout-reminders";
/** Notification ids 9100–9113: one dated notification per coming training day, replaced on every re-schedule. */
const ID_BASE = 9100;
const MAX_REMINDERS = 14;

export type WorkoutReminders = {
  on: boolean;
  /** 0 = Sunday … 6 = Saturday. */
  weekdays: number[];
  /** "07:00". */
  time: string;
  /** What each weekday's reminder names: the workout planned that day. */
  dayNames?: Record<number, string>;
  /** Android said no: never ask again. */
  permissionDenied?: boolean;
};

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function getWorkoutReminders(): WorkoutReminders | null {
  try {
    const raw = getAccountItem(KEY);
    return raw ? (JSON.parse(raw) as WorkoutReminders) : null;
  } catch {
    return null;
  }
}

/** Weekdays in the order of a week starting on Monday. */
export function mondayFirst(weekdays: number[]): number[] {
  return [...weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
}

/** "I'll train Mon, Tue, Thu and Fri at 7:00.", or without a time (no reminder, so none was picked). */
export function reminderSentence(weekdays: number[], time: string | null): string {
  const days = mondayFirst(weekdays).map((d) => DAY_SHORT[d]!);
  const list = days.length <= 1 ? (days[0] ?? "") : `${days.slice(0, -1).join(", ")} and ${days.at(-1)}`;
  return time ? `I'll train ${list} at ${time.replace(/^0(\d)/, "$1")}.` : `I'll train ${list}.`;
}

export function canRemind(): boolean {
  return isNativePlatform();
}

/**
 * Saves the reminders and schedules them. Returns "denied" when Android says no (or said no
 * before), so the screen can say reminders are off.
 */
export async function setWorkoutReminders(r: WorkoutReminders): Promise<"scheduled" | "off" | "denied"> {
  let saved: WorkoutReminders = { ...r };
  let result: "scheduled" | "off" | "denied" = "off";
  if (r.on && canRemind()) {
    if (r.permissionDenied) {
      result = "denied";
    } else {
      const granted = await askPermission();
      if (!granted) {
        saved = { ...saved, on: false, permissionDenied: true };
        result = "denied";
      } else {
        await reschedule(saved);
        result = "scheduled";
      }
    }
  }
  if (result !== "scheduled") await cancelAll();
  setAccountItem(KEY, JSON.stringify(saved));
  return result;
}

async function askPermission(): Promise<boolean> {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const current = await LocalNotifications.checkPermissions();
    if (current.display === "granted") return true;
    if (current.display === "denied") return false;
    return (await LocalNotifications.requestPermissions()).display === "granted";
  } catch {
    return false;
  }
}

/** Which dates get a reminder, and for which workout: Home's weeks (so moved, skipped, renamed and done days
 * are as Home shows them). A plan that isn't on weekdays has no dates of its own: the picked weekdays. */
async function reminderDates(r: WorkoutReminders): Promise<{ dateIso: string; name: string }[]> {
  const todayIso = localDateIso();
  const split = get(activeSplit);
  if (split?.schedule === "weekdays" && split.days.some((d) => !d.rest && d.weekday != null)) {
    return reminderDays(homeWeek(split, await refreshWeekSessions(), todayIso, planStartIso()), todayIso);
  }
  return Array.from({ length: 14 }, (_, i) => addDays(todayIso, i))
    .filter((iso) => r.weekdays.includes(new Date(`${iso}T12:00`).getDay()))
    .map((dateIso) => ({ dateIso, name: r.dayNames?.[new Date(`${dateIso}T12:00`).getDay()] ?? "" }));
}

async function reschedule(r: WorkoutReminders): Promise<void> {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const dates = await reminderDates(r);
    await cancelAll();
    if (LocalNotifications.createChannel) {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: "Workout reminders",
        description: "On the days you said you'd train",
        importance: 3,
      });
    }
    const now = Date.now();
    const notifications = dates
      .map((d) => ({ name: d.name, at: new Date(`${d.dateIso}T${r.time}`) }))
      .filter((d) => d.at.getTime() > now)
      .slice(0, MAX_REMINDERS)
      .map((d, i) => ({
        id: ID_BASE + i,
        title: d.name ? `${d.name} today` : "Training today",
        body: "Your workout is ready when you are.",
        channelId: CHANNEL_ID,
        smallIcon: "ic_stat_logit",
        schedule: { at: d.at, allowWhileIdle: true },
        // A minute late is fine for "training today". Exact (the plugin's default) opened Android's "Alarms &
        // reminders" page on every schedule: after the first workout and again on sign-up (smoke test, 1.0.5).
        isExactNotification: false,
      }));
    if (notifications.length) await LocalNotifications.schedule({ notifications });
  } catch (e) {
    log.warn("reminders", "Couldn't schedule workout reminders", e);
  }
}

/** Re-plans the coming reminders from the plan as it is now (after a move, skip, edit or finished workout). */
async function rescheduleIfOn(): Promise<void> {
  const r = getWorkoutReminders();
  if (canRemind() && r?.on && !r.permissionDenied) await reschedule(r);
}

/** Keeps the reminders on what Home says: the plan, the workouts done and the setting each re-plan them. */
export function startReminderSync(): void {
  if (!canRemind()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void rescheduleIfOn(), 1000);
  };
  activeSplit.subscribe(later);
  recentSessions.subscribe(later);
}

/** Today's reminder once the workout's started: left in the shade it said "Full Body B today" halfway through
 * Full Body B (agent round 23, A3). Only what's shown goes; the coming days stay scheduled. */
export async function clearShownReminders(): Promise<void> {
  if (!canRemind()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications } = await LocalNotifications.getDeliveredNotifications();
    const ours = notifications.filter((n) => n.id >= ID_BASE && n.id <= ID_BASE + MAX_REMINDERS - 1);
    if (ours.length) await LocalNotifications.removeDeliveredNotifications({ notifications: ours });
  } catch {
    // Nothing shown, or not on a phone.
  }
}

async function cancelAll(): Promise<void> {
  if (!canRemind()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: Array.from({ length: MAX_REMINDERS }, (_, i) => ({ id: ID_BASE + i })) });
  } catch {
    // Nothing scheduled.
  }
}

// Reminders belong to an account: the one now in use gets its own (or none).
onActiveOwnerChange(() => {
  if (!canRemind()) return;
  const r = getWorkoutReminders();
  if (r?.on && !r.permissionDenied) void reschedule(r);
  else void cancelAll();
});
