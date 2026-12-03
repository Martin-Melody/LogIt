// "This workout" changes made in the next-workout preview, per split day (core dayChanges). Kept on this
// phone only, until the day next starts. shortcut: not synced, so a change made on the phone doesn't show
// on the web app; sync it if people plan on one device and train on another.
import { writable, get } from "svelte/store";
import type { DayChange } from "@logit/core/domain/dayChanges";
import { getAccountItem, setAccountItem, removeAccountItem } from "$lib/data/accountStorage";

const key = (dayId: string) => `logit:day-changes:${dayId}`;

function read(dayId: string): DayChange[] {
  try {
    const v = JSON.parse(getAccountItem(key(dayId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Every day's changes read so far, so screens showing a day update when it changes. */
export const dayChanges = writable<Record<string, DayChange[]>>({});

export function changesFor(dayId: string): DayChange[] {
  const known = get(dayChanges)[dayId];
  if (known) return known;
  const loaded = read(dayId);
  dayChanges.update((m) => ({ ...m, [dayId]: loaded }));
  return loaded;
}

export function setDayChanges(dayId: string, changes: DayChange[]) {
  if (changes.length) setAccountItem(key(dayId), JSON.stringify(changes));
  else removeAccountItem(key(dayId));
  dayChanges.update((m) => ({ ...m, [dayId]: changes }));
}

/** The day started: its changes were used. */
export function clearDayChanges(dayId: string) {
  if (read(dayId).length || get(dayChanges)[dayId]?.length) setDayChanges(dayId, []);
}
