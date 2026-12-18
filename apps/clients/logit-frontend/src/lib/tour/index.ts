// The phone's short tours. Their steps live in @logit/core/guide/walkthroughs (the phone
// chapters), next to the web walkthroughs, and consistency.test.ts checks every step's
// data-guide mark exists here. A screen calls autoTour("app.home") when it opens: the tour
// runs the first time only, or when Settings › Walkthroughs asked to replay it.
import { browser } from "$app/environment";
import { getAccountItem, setAccountItem, removeAccountItem } from "$lib/data/accountStorage";
import { writable, get } from "svelte/store";
import { driver as createDriver, type DriveStep } from "driver.js";
import { CHAPTERS } from "@logit/core/guide/walkthroughs";
import type { Chapter } from "@logit/core/guide/types";
import { guideApi } from "@logit/core/api/guideApi";
import { markDone } from "@logit/core/guide/progress";
import { onActiveOwnerChange } from "$lib/data/activeOwner";
import { currentSession } from "$lib/stores/currentSession.store";
import { apiClient } from "@logit/core/api/client";
import { overlayOpen } from "$lib/stores/overlay.store";
import { inertAround } from "$lib/components/sheet/sheet";

type DriverInstance = ReturnType<typeof createDriver>;
let currentDriver: DriverInstance | null = null;

export function destroyActiveTour() {
  if (currentDriver?.isActive()) currentDriver.destroy();
  currentDriver = null;
}

// A tour never sits over something the lifter opened: a sheet or dialog, or another screen, ends it
// (the bubble swallowed the first tap on Add exercise, round 30, Ciara).
// The account journeys run as the phone app without a DOM observer, so it's checked for.
if (browser && typeof MutationObserver !== "undefined") {
  overlayOpen.subscribe((open) => open && destroyActiveTour());
  // A screen change or a dialog appearing changes the DOM, so one observer covers both.
  new MutationObserver(() => {
    if (!currentDriver?.isActive()) return;
    if (location.pathname !== tourPath || document.querySelector('[role="dialog"]:not(.driver-popover), [role="alertdialog"], [role="menu"]')) destroyActiveTour();
  }).observe(document.documentElement, { childList: true, subtree: true });
}
let tourPath = "";

const STORAGE_KEY = "logit:tours:v2";
const LEGACY_KEY = "logit:tours:v1";
const REPLAY_KEY = "logit:tours:replay";
/** The v1 tours, by their old names. */
const LEGACY: Record<string, string> = {
  home: "app.home", session: "app.session", splits: "app.splits", splitDetail: "app.split-detail",
  splitDay: "app.split-day", exercises: "app.exercises", profile: "app.profile",
};

/** Chapter ids this phone has shown (so they don't start by themselves again) or finished. */
type TourState = { seen: Record<string, true>; done: Record<string, number> };

function load(): TourState {
  const state: TourState = { seen: {}, done: {} };
  if (!browser) return state;
  try {
    const raw = getAccountItem(STORAGE_KEY);
    if (raw) return { ...state, ...(JSON.parse(raw) as Partial<TourState>) };
    const legacy = JSON.parse(getAccountItem(LEGACY_KEY) ?? "{}") as Record<string, boolean>;
    for (const [k, v] of Object.entries(legacy)) if (v && LEGACY[k]) state.seen[LEGACY[k]] = true;
  } catch {
    // Unreadable: start fresh.
  }
  return state;
}

const _store = writable<TourState>(load());
export const tourState = { subscribe: _store.subscribe };
// Read again once the active account is known (and when it changes): read at import, before it was,
// the phone found nothing seen and Home's tour came back on every start (round 30, Jess).
if (browser) onActiveOwnerChange(() => _store.set(load()));

function save(next: TourState) {
  _store.set(next);
  if (browser) {
    try {
      setAccountItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the tour may show again, nothing worse.
    }
  }
}

/** Someone who finished setting up on another phone: no first-time tours here (agent round 24, Tom on a new phone). */
export function markAllToursSeen() {
  const state = get(_store);
  save({ ...state, seen: Object.fromEntries(CHAPTERS.map((c) => [c.id, true as const])) });
}

export function resetTours() {
  save({ seen: {}, done: {} });
  if (browser) removeAccountItem(LEGACY_KEY);
}

/** The chapters that have phone steps, for Settings › Walkthroughs. */
export const phoneChapters = (): Chapter[] => CHAPTERS.filter((c) => c.steps.some((s) => s.on === "phone"));

/** Settings › Walkthroughs: replay `id` when its screen next opens. */
export function requestReplay(id: string) {
  if (browser) sessionStorage.setItem(REPLAY_KEY, id);
}

// A tour that starts by itself waits its turn: not once the lifter has started using the screen
// (it opened over the effort question and pointed at rows that had moved), and not over a sheet,
// menu or dialog. It isn't marked seen, so it shows the next time the screen opens.
let lastTapAt = -Infinity;
if (browser) document.addEventListener("pointerdown", () => (lastTapAt = performance.now()), true);

const SELF_STARTING = new Set(["app.home"]);

/** Called by a screen when it opens. `openedAt` (performance.now() when the screen opened): skip if
 * the lifter has tapped since. */
export function autoTour(id: string, openedAt?: number) {
  if (!browser) return;
  const replay = sessionStorage.getItem(REPLAY_KEY) === id;
  // Only Home's tour starts by itself; the rest wait in Settings › Walkthroughs. Testers closed them
  // unread in nearly every visit, over what they came to do (agent rounds 22–26; Martin 2026-12-01).
  if (!replay && !SELF_STARTING.has(id)) return;
  if (!replay) {
    if (openedAt !== undefined && lastTapAt > openedAt) return;
    // Not over a workout that's running: Home's tour opened mid-workout after Back (round 30, Kev).
    if (get(currentSession)) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
  }
  if (replay) sessionStorage.removeItem(REPLAY_KEY);
  startChapter(id, replay);
}

/** For tours that never start by themselves (the Pro and Studio ones): only when asked from Settings. */
export function replayTour(id: string) {
  if (!browser || sessionStorage.getItem(REPLAY_KEY) !== id) return;
  sessionStorage.removeItem(REPLAY_KEY);
  startChapter(id, true);
}

export function startChapter(id: string, force = false) {
  if (!browser) return;
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (!chapter) return;
  const state = get(_store);
  if (state.seen[id] && !force) return;

  // Only the steps whose part of the screen is showing (e.g. no exercise card in an empty workout).
  const steps: DriveStep[] = chapter.steps
    .filter((s) => s.on === "phone" && s.target && document.querySelector(`[data-guide='${s.target}']`))
    .map((s) => ({
      element: `[data-guide='${s.target}']`,
      popover: { title: s.title, description: s.body, side: "bottom", align: "center" },
    }));
  // Nothing of it on screen (e.g. a Pro tour on a Free account): try again another time.
  if (steps.length === 0) return;
  save({ ...state, seen: { ...state.seen, [id]: true } });

  destroyActiveTour();
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let release = () => {};
  currentDriver = createDriver({
    showProgress: true,
    progressText: "{{current}} / {{total}}",
    nextBtnText: "Next →",
    prevBtnText: "← Back",
    doneBtnText: "Got it ✓",
    overlayOpacity: 0.6,
    steps,
    // A real dialog for a screen reader: driver.js names it by its title; it also takes focus, shuts the page
    // behind it, and gives focus back to what had it (Escape and Close are driver.js's own).
    onPopoverRender: (popover) => {
      popover.wrapper.setAttribute("aria-modal", "true");
      popover.wrapper.tabIndex = -1;
      release();
      release = inertAround(popover.wrapper);
      popover.wrapper.focus({ preventScroll: true });
    },
    onDestroyed: () => {
      release();
      opener?.focus({ preventScroll: true });
    },
    onDestroyStarted: (_el, _step, opts) => {
      // Finished when closed on the last step; closing early only counts as seen.
      if (opts.driver.isLastStep()) void recordDone(id);
      opts.driver.destroy();
    },
  });
  tourPath = location.pathname;
  currentDriver.drive();
}

/** A finished chapter is ticked here and, when signed in, on the account (the web shows it too). */
async function recordDone(id: string) {
  const state = get(_store);
  save({ ...state, done: { ...state.done, [id]: Date.now() } });
  if (!apiClient.isAuthenticated()) return;
  try {
    await guideApi.save(markDone(await guideApi.get(), id, Date.now()));
  } catch {
    // Offline: the local tick stays; the account catches up next time a chapter finishes.
  }
}
