import { apiClient } from "@logit/core/api/client";
import { coachApi } from "@logit/core/api/coachApi";
import { isSwapRule, type SwapRule } from "@logit/core/domain/swaps";
import type { CheckinReviewInfo } from "@logit/core/domain/Checkin";
import type { ClientPayment } from "@logit/core/domain/coachPayments";
import { getActiveOwnerId } from "$lib/data/activeOwner";

// What the phone needs to know about the user's coaches while offline: who they are (to
// message them), and the swap rule each one set for them. Plus the coaches' reviews of
// their check-ins, with any reply. Refreshed on every sync; read from here everywhere else.

export type CachedCoach = { relationshipId: string; coachId: string; name: string; swapRule: SwapRule; pausedUntil?: string | null };

const key = (what: string) => `logit:coaching:${what}:v1:${getActiveOwnerId() ?? "local"}`;

// Bumped on every write, and read by every read: a screen showing a coach's name (worked out in a $derived)
// updates when a sync brings the coaches in after the program, instead of saying "Your coach" until it reloads.
let version = $state(0);

function read<T>(what: string, fallback: T): T {
  void version;
  try {
    const raw = localStorage.getItem(key(what));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(what: string, value: unknown): void {
  try {
    localStorage.setItem(key(what), JSON.stringify(value));
    version++;
  } catch {
    /* storage full or blocked: the next sync tries again */
  }
}

export function cachedCoaches(): CachedCoach[] {
  return read<CachedCoach[]>("coaches", []);
}

/** A workout's coach: by id, or the only coach when the workout doesn't say (programs and
 * workouts from before the app knew which coach a program came from). */
export function coachFor(coachId: string | undefined): CachedCoach | undefined {
  const all = cachedCoaches();
  return (coachId ? all.find((c) => c.coachId === coachId) : undefined) ?? (all.length === 1 ? all[0] : undefined);
}

export async function refreshCoaches(): Promise<boolean> {
  if (!apiClient.isAuthenticated()) return true;
  try {
    const [coaches, reviews] = await Promise.all([coachApi.listCoaches(), coachApi.myCheckinReviews()]);
    // A paused coach (not paid up) can't message or send programs, so the app leaves them out.
    write("coaches", coaches.filter((c) => c.status !== "paused").map((c): CachedCoach => ({
      relationshipId: c.relationshipId,
      coachId: c.coach.id,
      name: c.coach.displayName || c.coach.username,
      swapRule: isSwapRule(c.swapRule) ? c.swapRule : "any",
      pausedUntil: c.pausedUntil ?? null,
    })));
    // Paused coaches too: the end of a paid package says what that means (decision 8).
    write("payments", coaches.map((c) => [c.coach.id, { status: c.status ?? "active", payment: c.payment ?? null, name: c.coach.displayName || c.coach.username }]));
    write("reviews", reviews.map((r) => [r.submissionId, { reviewedAtMs: r.reviewedAtMs, reply: r.reply ?? null, coachId: r.coachId }]));
    return true;
  } catch {
    return false;
  }
}

export type CoachPaymentInfo = { status: "active" | "paused"; payment: ClientPayment | null; name: string };

/** How the client stands with a coach's payments, paused coaches included. */
export function coachPayment(coachId: string | undefined): CoachPaymentInfo | null {
  if (!coachId) return null;
  return new Map(read<[string, CoachPaymentInfo][]>("payments", [])).get(coachId) ?? null;
}

export function cachedReviews(): Map<string, CheckinReviewInfo> {
  return new Map(read<[string, CheckinReviewInfo][]>("reviews", []));
}
