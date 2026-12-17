import { apiClient } from "./client";
import { formatWeight, type WeightUnit } from "../domain/units";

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
  /** Per lift: working sets, and the heaviest one (kg). */
  exercises: { name: string; sets: number; weight: number | null; reps: number | null }[];
  cheered: boolean;
  /** Their "Cheers and replies" lets you cheer. */
  canCheer: boolean;
  /** Your own workouts only: how many cheered it. */
  cheers: number | null;
}

export const workoutsApi = {
  list: (username: string, before?: number) =>
    apiClient.fetch<{ workouts: FriendWorkout[]; nextBefore: number | null }>(
      `/users/${encodeURIComponent(username)}/workouts${before ? `?before=${before}` : ""}`,
    ),
  cheer: (id: string) => apiClient.fetch<void>(`/workouts/${id}/cheer`, { method: "POST" }),
};

/** "Deadlift 2 × 5 · 110 kg, Row, Pull-up": the first lift's heaviest set, then the rest by name. */
export function workoutLine(w: Pick<FriendWorkout, "exercises">, unit: WeightUnit): string {
  return w.exercises
    .map((e, i) => {
      if (i > 0) return e.name;
      const sets = e.reps ? `${e.sets} × ${e.reps}` : `${e.sets} ${e.sets === 1 ? "set" : "sets"}`;
      return [`${e.name} ${sets}`, e.weight ? formatWeight(e.weight, unit) : ""].filter(Boolean).join(" · ");
    })
    .join(", ");
}

/** The workout as a message card (domain/messageCard's WorkoutSession format), for a reply in a chat. */
export const workoutCardJson = (w: FriendWorkout): string =>
  JSON.stringify({ name: w.name, atMs: w.atMs, duration: w.duration, exercises: w.exercises.map((e) => ({ name: e.name, sets: e.sets })) });

/** "Today", "Mon", "12 Dec": when a friend's workout ended, as the board lists them. */
export function whenLabel(atMs: number, nowMs: number): string {
  const d = new Date(atMs);
  if (new Date(nowMs).toDateString() === d.toDateString()) return "Today";
  if (nowMs - atMs < 6 * 86_400_000) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
