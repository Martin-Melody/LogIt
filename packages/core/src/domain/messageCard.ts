// A workout or record shared into a chat (friends overhaul, design canvas M2). The same payload
// formats as a post's WorkoutSession / PersonalRecord attachment, plus the day's name and when,
// so "Lower A · last Tuesday" can be shown. A snapshot: editing the workout later doesn't change it.
import { type CardioBlockData, type StrengthBlockData, type WorkoutSession } from "./workout";
import { formatDuration } from "./time";
import { formatWeight, fromDisplayWeight, type WeightUnit } from "./units";
import { formatModeLoad, getLoadMode } from "./bodyweight";

export type CardType = "WorkoutSession" | "PersonalRecord";
export type WorkoutCard = { name?: string | null; atMs?: number; duration?: number; exercises?: { name: string; sets: number; top?: string }[] };
export type RecordCard = { exerciseName: string; weight?: number; unit?: string; reps?: number; atMs?: number };
export type Card = { type: "WorkoutSession"; data: WorkoutCard } | { type: "PersonalRecord"; data: RecordCard };

export function workoutCard(s: WorkoutSession, unit: WeightUnit = "kg"): string {
  return JSON.stringify({
    name: s.name ?? s.source?.dayName ?? null,
    atMs: s.endedAtMs ?? s.startedAtMs,
    duration: s.endedAtMs ? s.endedAtMs - s.startedAtMs : 0,
    exercises: workoutPostBlocks(s, unit),
  } satisfies WorkoutCard);
}

export function recordCard(r: { exerciseName: string; weight: number; reps: number; atMs: number }): string {
  return JSON.stringify({ exerciseName: r.exerciseName, weight: r.weight, unit: "kg", reps: r.reps, atMs: r.atMs } satisfies RecordCard);
}

/** Null for anything unknown or broken (shown as nothing rather than an error). */
export function readCard(type: string | null | undefined, json: string | null | undefined): Card | null {
  if (!type || !json) return null;
  try {
    const data = JSON.parse(json);
    if (type === "WorkoutSession" && data && typeof data === "object") return { type, data };
    if (type === "PersonalRecord" && typeof data?.exerciseName === "string") return { type, data };
  } catch {
    /* fall through */
  }
  return null;
}

/** "Bench Press (3)", or "Sled Push 40 kg × 20 m" when the card carries what was done. */
export const cardExerciseText = (e: { name: string; sets: number; top?: string }): string => (e.top ? `${e.name} ${e.top}` : `${e.name} (${e.sets})`);

/** "Squat 107.5 kg × 3" / "Push A · 52 min · 5 exercises". */
/** In the reader's unit, rounded: the kg as stored read "Squat 113.39809249993702 kg × 6" to an lb lifter (round 30, Marcus). */
export function cardTitle(card: Card, viewerUnit: WeightUnit = "kg"): string {
  if (card.type === "PersonalRecord") {
    const { exerciseName, weight, unit, reps } = card.data;
    const kg = (unit === "lbs" || unit === "lb") && weight ? fromDisplayWeight(weight, "lbs") : (weight ?? 0);
    return [exerciseName, weight ? `${formatModeLoad(kg, getLoadMode(undefined, [kg], exerciseName), viewerUnit)}${reps ? ` × ${reps}` : ""}` : reps ? `${reps} reps` : ""].filter(Boolean).join(" ");
  }
  const { name, duration, exercises } = card.data;
  const n = exercises?.length ?? 0;
  return [name || "Workout", duration ? `${Math.round(duration / 60_000)} min` : "", n ? `${n} exercise${n === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
}

/** A reply to a story: the quoted story's card, or null once the story has gone (or while the
 * reply is still waiting to send, before the server filled the quote in). */
export function readStoryQuote(json: string | null | undefined): Card | null {
  if (!json) return null;
  try {
    const q = JSON.parse(json);
    return q?.data ? readCard(q.type, JSON.stringify(q.data)) : null;
  } catch {
    return null;
  }
}

/** A group invite in a chat, as the server stored it; null while it's still sending. */
export function readGroupInvite(json: string | null | undefined): { groupId: string; name: string; kind: string; place: string | null; photoUrl: string | null; members: number } | null {
  if (!json) return null;
  try {
    const g = JSON.parse(json);
    return typeof g?.groupId === "string" && typeof g?.name === "string" ? { groupId: g.groupId, name: g.name, kind: g.kind ?? "", place: g.place ?? null, photoUrl: g.photoUrl ?? null, members: g.members ?? 0 } : null;
  } catch {
    return null;
  }
}

/** A coach inviting someone they chat with to coaching (canvas MS5). The server builds it. */
export type CoachInviteCard = {
  coachUsername: string;
  coachName: string;
  headline: string;
  packages: { name: string; amountCents: number; currency: string; interval: string }[];
  /** Set when the coach made an offer: the card opens it. */
  offer: { offerId: string; packageName: string; amountCents: number; currency: string; interval: string; pays: boolean; holdUntilMs: number } | null;
};

export function readCoachInvite(json: string | null | undefined): CoachInviteCard | null {
  if (!json) return null;
  try {
    const c = JSON.parse(json);
    if (typeof c?.coachUsername !== "string") return null;
    return {
      coachUsername: c.coachUsername,
      coachName: c.coachName ?? c.coachUsername,
      headline: c.headline ?? "",
      packages: Array.isArray(c.packages) ? c.packages : [],
      offer: c.offer && typeof c.offer.offerId === "string" ? c.offer : null,
    };
  } catch {
    return null;
  }
}

/** A reply to a photo story: the quoted photo, or null (no photo, or the story has gone). */
export function readStoryPhoto(json: string | null | undefined): { url: string; width: number; height: number } | null {
  if (!json) return null;
  try {
    const q = JSON.parse(json);
    return typeof q?.photoUrl === "string" ? { url: q.photoUrl, width: q.photoWidth ?? 0, height: q.photoHeight ?? 0 } : null;
  } catch {
    return null;
  }
}

/** The lifts and cardio blocks of a workout as a post carries them: name, sets, and the top set
 * ("3 × 5 · 60 kg", "40 kg × 20 m"). Cardio counts too, so a sled push is not dropped. */
export function workoutPostBlocks(s: WorkoutSession, unit: WeightUnit): { name: string; sets: number; top?: string }[] {
  const out: { name: string; sets: number; top?: string }[] = [];
  for (const b of [...s.blocks].sort((x, y) => x.orderIndex - y.orderIndex)) {
    if (b.type === "strength") {
      const d = b.data as StrengthBlockData;
      const done = d.sets.filter((x) => x.completed && x.setType !== "warmup");
      const t = done[0];
      out.push({ name: d.exerciseName, sets: d.sets.length, ...(t ? { top: `${done.length} × ${t.reps}${t.weight > 0 ? ` · ${formatWeight(t.weight, unit)}` : ""}` } : {}) });
    } else if (b.type === "cardio") {
      const d = b.data as CardioBlockData;
      const iv = d.intervals.find((i) => i.distanceM || i.durationMs);
      const dist = (m: number) => (m >= 1000 ? `${Math.round(m / 10) / 100} km` : `${Math.round(m)} m`);
      const top = !iv ? undefined
        : iv.distanceM ? `${iv.weightKg ? `${formatWeight(iv.weightKg, unit)} × ` : ""}${dist(iv.distanceM)}`
        : formatDuration(iv.durationMs!);
      out.push({ name: d.activityName, sets: d.intervals.length, ...(top ? { top } : {}) });
    }
  }
  return out;
}
