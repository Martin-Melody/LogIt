import { get } from "svelte/store";
import { Capacitor } from "@capacitor/core";
import { toast } from "$lib/components/ui/sonner/index";
import { goto } from "$app/navigation";
import { currentSession } from "$lib/stores/currentSession.store";
import { profile } from "$lib/stores/profile.store";
import { clearRest, getRunningRests, nextSetAfter, type RunningRest, type StrengthBlockData, type WorkoutSession } from "@logit/core/domain/workout";
import { formatLoad } from "@logit/core/domain/units";
import { playSound } from "$lib/features/sound/sounds";

// ── The rest timer ────────────────────────────────────────────────────────────
// A set's `restStartedAtMs` is the only record of a running rest. The session blocks set it
// when a set is ticked and clear it on dismiss or untick; everything else follows from it:
//
// - This service watches the in-progress session. For each running rest it keeps one in-app
//   timeout for the moment the rest ends, and cancels it when the rest goes away. When a rest
//   ends in the app it chimes and shows the toast (once) and clears the rest.
// - The phone notification is only booked while the app is in the background, and taken back
//   when it returns. Booked all along, it fired alongside the in-app chime: cancelling it at
//   the end of the rest lost the race to Android (Martin, 2026-11-19).
// - The progress bars only display.
//
// It used to be tracked in four places (the set, a map of timers here with a "fired" flag,
// each progress bar's own "done" flag, and the notification), kept in step by hand: a rest
// that ended before a reload toasted again after it, and a rest that ended while the app was
// in the background could alert twice.

/** A timeout that fires this much after the rest's end ran while the app was in the
 * background (timers pause there), so the phone notification has already alerted. */
const LATE_MS = 2_000;

type Scheduled = { endsAtMs: number; timeoutId: ReturnType<typeof setTimeout>; cueIds: ReturnType<typeof setTimeout>[] };
/** "10 seconds left": one soft Iron tick, then 3, 2, 1 like the circuit countdown. Each only when the rest
 * is over twice as long (no 10-second tick on a 15-second rest). */
const CUES: [msLeft: number, sound: "warn" | "count"][] = [[10_000, "warn"], [3_000, "count"], [2_000, "count"], [1_000, "count"]];
const scheduled = new Map<string, Scheduled>();
let started = false;

const inBackground = () => typeof document !== "undefined" && document.visibilityState === "hidden";

/** Start following the in-progress session's rests. Safe to call more than once. */
export function startRestTimers(): void {
  if (started) return;
  started = true;
  currentSession.subscribe((session) => reconcile(session));
  // A rest's length can follow the profile's defaults.
  profile.subscribe(() => reconcile(get(currentSession)));
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
}

/** Leaving the app books a phone notification for each running rest; coming back takes them
 * back, so in the app it's only the chime and the toast. */
function onVisibility(): void {
  const now = Date.now();
  for (const [setId, entry] of scheduled) {
    if (inBackground()) {
      if (entry.endsAtMs > now) void scheduleOsNotification(setId, entry.endsAtMs);
    } else {
      void cancelOsNotification(setId);
    }
  }
}

function reconcile(session: WorkoutSession | null): void {
  const now = Date.now();
  const running = session ? getRunningRests(session, get(profile).restDefaults) : [];
  const live = new Set(running.map((r) => r.setId));

  // Rests that were dismissed, unticked, deleted or finished with the workout.
  for (const [setId, entry] of scheduled) {
    if (live.has(setId)) continue;
    clearTimeout(entry.timeoutId);
    entry.cueIds.forEach(clearTimeout);
    scheduled.delete(setId);
    void cancelOsNotification(setId);
  }

  for (const rest of running) {
    const existing = scheduled.get(rest.setId);
    if (existing?.endsAtMs === rest.endsAtMs) continue;
    if (existing) {
      clearTimeout(existing.timeoutId);
      existing.cueIds.forEach(clearTimeout);
    }

    if (rest.endsAtMs <= now) {
      // Already over: it ended before a reload, or while the app was closed. The phone
      // notification (if any) has done its job; just tidy up, no toast.
      scheduled.delete(rest.setId);
      void finish(rest, { alert: false });
      continue;
    }

    const timeoutId = setTimeout(() => {
      const late = Date.now() - rest.endsAtMs > LATE_MS;
      void finish(rest, { alert: !late && !inBackground() });
    }, rest.endsAtMs - now);
    const cueIds = CUES.filter(([left]) => rest.endsAtMs - rest.startedAtMs > 2 * left && rest.endsAtMs - left > now)
      .map(([left, sound]) => setTimeout(() => !inBackground() && playSound(sound), rest.endsAtMs - left - now));
    if (!existing) void askForRestAlertsOnce();
    scheduled.set(rest.setId, { endsAtMs: rest.endsAtMs, timeoutId, cueIds });
    // A rest started or moved while the app is in the background (e.g. from a widget).
    if (inBackground()) void scheduleOsNotification(rest.setId, rest.endsAtMs);
    else void cancelOsNotification(rest.setId);
  }
}

const EXACT_ALARMS_ASKED_KEY = "logit:exact-alarms-asked";
const NOTIFICATIONS_ASKED_KEY = "logit:rest-notifications-asked";

/** Android, at the first rest: if LogIt may not post notifications, offer it once; otherwise, if
 * it may not set exact alarms, offer that once (the same as Settings › Workout › Rest alerts on
 * time). Asked here because the alert is booked as the app goes to the background, where Android
 * can't show the question. Web and iOS don't have the exact-alarm check, so they stop at it. */
async function askForRestAlertsOnce(): Promise<void> {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === "granted";
    const { display } = await LocalNotifications.checkPermissions();
    if (display === "prompt" || display === "prompt-with-rationale") {
      if (localStorage.getItem(NOTIFICATIONS_ASKED_KEY)) return;
      localStorage.setItem(NOTIFICATIONS_ASKED_KEY, "1");
      // Stays until answered: at 12 seconds it had gone before a slow reader got to Allow (round 30, Jess).
      toast("Get a notification when your rest ends, even with LogIt in the background?", {
        duration: Number.POSITIVE_INFINITY,
        position: "bottom-center", // the top is the workout title and Finish
        action: { label: "Allow", onClick: () => void LocalNotifications.requestPermissions().catch(() => {}) },
        cancel: { label: "Not now", onClick: () => {} },
      });
      return;
    }
    if (display !== "granted" || exact || localStorage.getItem(EXACT_ALARMS_ASKED_KEY)) return;
    localStorage.setItem(EXACT_ALARMS_ASKED_KEY, "1");
    toast("With LogIt in the background, rest alerts can come late. Allow alarms so they're on time?", {
      duration: Number.POSITIVE_INFINITY,
      position: "bottom-center",
      cancel: { label: "Not now", onClick: () => {} },
      action: { label: "Allow", onClick: () => void LocalNotifications.changeExactNotificationSetting().catch(() => {}) },
    });
  } catch {}
}

async function finish(rest: RunningRest, { alert }: { alert: boolean }): Promise<void> {
  scheduled.delete(rest.setId);
  if (alert) {
    playSound("rest");
    const onSessionPage = typeof location !== "undefined" && location.pathname.startsWith("/session/current");
    toast("Rest complete — time for your next set!", onSessionPage
      ? undefined
      : { action: { label: "Go to session", onClick: () => void goto("/session/current") } });
  }
  // Only this rest: if the set was re-ticked meanwhile, its new rest keeps running.
  await currentSession.mutate((s) => clearRest(s, rest.setId, rest.startedAtMs), { auto: true }).catch(() => {});
}


// ── Phone notification ────────────────────────────────────────────────────────

function notifId(setId: string): number {
  let h = 5381;
  for (let i = 0; i < setId.length; i++) {
    h = ((h << 5) + h + setId.charCodeAt(i)) & 0x7fffffff;
  }
  return h || 1;
}

const REST_CHANNEL_ID = "rest-timer";
const REST_ALERTS_OFF_KEY = "logit:rest-alerts-off";

/** Settings › Notifications › Rest alerts: the phone notification when a rest ends in the background. */
export const restAlertsOn = () => typeof localStorage === "undefined" || localStorage.getItem(REST_ALERTS_OFF_KEY) !== "1";
export function setRestAlerts(on: boolean): void {
  if (on) localStorage.removeItem(REST_ALERTS_OFF_KEY);
  else localStorage.setItem(REST_ALERTS_OFF_KEY, "1");
}
let channelReady: Promise<void> | null = null;

/**
 * A MAX-importance channel so the "rest done" alert pops as a heads-up with
 * sound + vibration even when the app is backgrounded — a normal-importance
 * notification is easy to miss mid-set.
 */
async function ensureRestChannel(): Promise<void> {
  channelReady ??= (async () => {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      if (!LocalNotifications.createChannel) return; // iOS / web
      await LocalNotifications.createChannel({
        id: REST_CHANNEL_ID,
        name: "Rest timer",
        description: "Alerts when a rest period finishes",
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: undefined, // default alarm/notification sound
      });
    } catch {}
  })();
  return channelReady;
}

/** "Next: Bench Press · 60 kg × 8", so the phone in a pocket says what's next (round 30, Orla; call L). */
function nextSetText(setId: string): string | null {
  const session = get(currentSession);
  const next = session ? nextSetAfter(session, setId) : null;
  if (!next) return null;
  const d = next.block.data as StrengthBlockData;
  const kg = next.set.weight || next.set.target?.weight || 0;
  const reps = next.set.reps || next.set.target?.reps || 0;
  const what = kg > 0 ? `${formatLoad(kg, get(profile).weightUnit, false)} × ${reps}` : reps > 0 ? `${reps} reps` : "";
  return `Next: ${d.exerciseName}${what ? ` · ${what}` : ""}`;
}

/** Schedule (or move) the set's notification. The same id replaces any pending one, so
 * scheduling again after a reload doesn't stack a second alert. */
async function scheduleOsNotification(setId: string, atMs: number) {
  if (!restAlertsOn()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    // Only a check: this runs as the app goes to the background, where Android blocks the question (and
    // showed it later, over whatever was open). The first rest asks in the foreground (askForRestAlertsOnce).
    const perm = Capacitor.getPlatform() === "android" ? await LocalNotifications.checkPermissions() : await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return;
    await ensureRestChannel();
    // Without the exact-alarm permission the plugin opens "Alarms & reminders" settings on every
    // schedule (blocked in the background, then pops over the app). Ask for exact only when granted.
    const exact = await LocalNotifications.checkExactNotificationSetting().then((r) => r.exact_alarm === "granted", () => true);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId(setId),
          title: "Rest complete",
          body: nextSetText(setId) ?? "Time to start your next set!",
          channelId: REST_CHANNEL_ID,
          smallIcon: "ic_stat_logit",
          schedule: { at: new Date(atMs), allowWhileIdle: true },
          isExactNotification: exact,
        },
      ],
    });
  } catch {}
}

async function cancelOsNotification(setId: string) {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: [{ id: notifId(setId) }] });
  } catch {}
}
