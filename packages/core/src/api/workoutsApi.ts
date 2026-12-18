import { apiClient } from "./client";
import { formatWeight, type WeightUnit } from "../domain/units";
import { formatModeLoad, getLoadMode } from "../domain/bodyweight";

// Friends' workouts (round 30, call H): a friend's finished workouts on their profile and in the
// feed, as a summary (what friends see of a workout), with a cheer. Who sees them is the owner's
// "Who sees your workouts" inside their account's privacy (Settings › Privacy).

export interface FriendWorkout {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** The workout's name, or the plan day it came from; null for neither. */
  name: string | null;
  /** When it ended. */
  atMs: number;
  duration: number;
  /** Per lift: working sets, and the heaviest one (kg). A weighted push or carry has `distanceM` instead of reps. */
  exercises: { name: string; sets: number; weight: number | null; reps: number | null; distanceM?: number | null }[];
  cheered: boolean;
  /** Their "Cheers and replies" lets you cheer. */
  canCheer: boolean;
  /** Your own workouts only: how many cheered it. */
  cheers: number | null;
  /** The owner's id for the session; a post that shares it carries the same one. */
  sessionId?: string;
}

export const workoutsApi = {
  list: (username: string, before?: number) =>
    apiClient.fetch<{ workouts: FriendWorkout[]; nextBefore: number | null }>(
      `/users/${encodeURIComponent(username)}/workouts${before ? `?before=${before}` : ""}`,
    ),
  cheer: (id: string) => apiClient.fetch<void>(`/workouts/${id}/cheer`, { method: "POST" }),
};

const metres = (m: number) => (m >= 1000 ? `${Math.round(m / 10) / 100} km` : `${Math.round(m)} m`);

/** "Sled Push 40 kg × 20 m": a weighted push or carry reads as its load and distance. */
const loadOf = (e: FriendWorkout["exercises"][number], unit: WeightUnit) =>
  [e.weight ? formatWeight(e.weight, unit) : "", e.distanceM ? metres(e.distanceM) : ""].filter(Boolean).join(" × ");

/** "Deadlift 2 × 5 · 110 kg, Row, Sled Push 40 kg × 20 m": the first lift's heaviest set, the rest by name, pushes and carries with their load. */
export function workoutLine(w: Pick<FriendWorkout, "exercises">, unit: WeightUnit): string {
  return w.exercises
    .map((e, i) => {
      if (e.distanceM) return `${e.name} ${loadOf(e, unit)}`;
      if (i > 0) return e.name;
      const sets = e.reps ? `${e.sets} × ${e.reps}` : `${e.sets} ${e.sets === 1 ? "set" : "sets"}`;
      return [`${e.name} ${sets}`, e.weight ? formatModeLoad(e.weight, getLoadMode(undefined, [e.weight], e.name), unit) : ""].filter(Boolean).join(" · ");
    })
    .join(", ");
}

/** The workout as a message card (domain/messageCard's WorkoutSession format), for a reply in a chat. */
export const workoutCardJson = (w: FriendWorkout, unit: WeightUnit = "kg"): string =>
  JSON.stringify({
    name: w.name, atMs: w.atMs, duration: w.duration,
    exercises: w.exercises.map((e) => ({ name: e.name, sets: e.sets, ...(e.distanceM ? { top: loadOf(e, unit) } : {}) })),
  });

/** "cheered your Push workout from Thursday"; plain "cheered your workout" when it can't be named any more. */
export function cheeredText(w: { name: string | null; atMs: number } | null | undefined, nowMs: number): string {
  if (!w) return "cheered your workout";
  const d = new Date(w.atMs);
  const when = nowMs - w.atMs < 6 * 86_400_000 ? d.toLocaleDateString("en-GB", { weekday: "long" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `cheered your ${w.name ? `${w.name} ` : ""}workout from ${when}`;
}

/** "Today", "Mon", "12 Dec": when a friend's workout ended, as the board lists them. */
export function whenLabel(atMs: number, nowMs: number): string {
  const d = new Date(atMs);
  if (new Date(nowMs).toDateString() === d.toDateString()) return "Today";
  if (nowMs - atMs < 6 * 86_400_000) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
