import { getActiveOwnerId, onActiveOwnerChange } from "$lib/data/activeOwner";
import { accountKey } from "$lib/data/accountStorage";
import { localDateIso } from "@logit/core/domain/nutrition";

/**
 * What a screen last showed. Going back to a screen shows this straight away while it's worked
 * out again in the background, instead of blanking to "Loading…" (or a card's numbers flashing)
 * on every visit. Forgotten when the account changes, so the next account never sees the last
 * one's numbers.
 *
 * The small, plain-data ones (Insights answers, Progress, the Today card's weights, Home's
 * widgets…) are also saved on the phone, so the first open after the app was closed shows them
 * too. A new app version starts afresh, in case what a screen keeps has changed shape.
 */
const shown = new Map<string, unknown>();
let loadedFor: string | null | undefined;

const SAVED_KEY = "logit:shown:v1";
const BUILD = typeof __LOGIT_BUILD__ === "string" ? __LOGIT_BUILD__ : "dev";
// Only values that are plain JSON (no dates, functions or maps) and small.
const SAVED = /^logit:shown:(insights:|insight-unit$|progress$|progress-tab$|today-lines:|weekly-sets$|goal-views$|streak$|widget:)/;
// shortcut: a blob over this is just not saved (Progress for a huge history); split it per key if that happens.
const MAX_SAVED_CHARS = 1_000_000;
const TODAY_LINES = "logit:shown:today-lines:";

onActiveOwnerChange(() => {
  shown.clear();
  loadedFor = undefined;
});

function ensureLoaded() {
  const owner = getActiveOwnerId();
  if (loadedFor === owner) return;
  shown.clear();
  loadedFor = owner;
  try {
    const raw = localStorage.getItem(accountKey(SAVED_KEY));
    const saved = raw ? (JSON.parse(raw) as { build: string; values: Record<string, unknown> }) : null;
    if (saved?.build === BUILD) for (const [k, v] of Object.entries(saved.values)) shown.set(k, v);
  } catch {
    // Nothing saved, storage blocked, or unreadable: start empty.
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      // A past day's Today card is never shown again.
      const today = localDateIso();
      const values = Object.fromEntries([...shown].filter(([k]) => SAVED.test(k) && !(k.startsWith(TODAY_LINES) && k.slice(TODAY_LINES.length, TODAY_LINES.length + 10) < today)));
      const raw = JSON.stringify({ build: BUILD, values });
      if (raw.length <= MAX_SAVED_CHARS) localStorage.setItem(accountKey(SAVED_KEY), raw);
    } catch {
      // Full or blocked storage: the copy in memory still works for this run.
    }
  }, 1000);
}

export function lastShown<T>(key: string): T | undefined {
  ensureLoaded();
  return shown.get(key) as T | undefined;
}

export function keepShown<T>(key: string, value: T): T {
  ensureLoaded();
  shown.set(key, value);
  if (SAVED.test(key)) saveSoon();
  return value;
}
