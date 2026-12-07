// A coach's group run on a clock (round 2, canvas row TF; docs/plan-editor.md decision 9): the words the plan table
// and the workout use, and where the clock is now. The phone's group card keeps when it started; the rest is worked
// out from the time.

import type { GroupClock } from "./CoachProgram";
import type { GroupScore } from "./workout";

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.floor(sec % 60))).padStart(2, "0")}`;

/** "Every minute for 10 minutes", "As many rounds as possible in 12 minutes", "For time, 3 rounds, cap 12:00",
 * "Intervals: 0:20 on, 0:10 off, 8 rounds". */
export function clockWords(c: GroupClock, rounds: number): string {
  switch (c.kind) {
    case "emom": return c.every && c.every > 1 ? `Every ${c.every} minutes for ${c.minutes} minutes` : `Every minute for ${c.minutes} minutes`;
    case "amrap": return `As many rounds as possible in ${c.minutes} minutes`;
    case "fortime": return `For time, ${rounds} ${rounds === 1 ? "round" : "rounds"}${c.capMin ? `, cap ${c.capMin}:00` : ""}`;
    case "intervals": return `Intervals: ${clock(c.workSec)} on, ${clock(c.restSec)} off, ${rounds} ${rounds === 1 ? "round" : "rounds"}`;
  }
}

/** What it's scored by, for the header: "rounds + reps", "time", or null. */
export function scoreKind(c: GroupClock): string | null {
  return c.kind === "amrap" ? "rounds + reps" : c.kind === "fortime" ? "time" : null;
}

export function scoreWords(s: GroupScore | undefined): string | null {
  if (!s) return null;
  if (s.timeSec != null) return clock(s.timeSec);
  if (s.rounds != null) return `${s.rounds} ${s.rounds === 1 ? "round" : "rounds"}${s.reps ? ` + ${s.reps} reps` : ""}`;
  return null;
}

export type ClockNow =
  | { kind: "ready" }
  | { kind: "emom"; minute: number; of: number; leftSec: number; done: boolean }
  | { kind: "amrap"; leftSec: number; done: boolean }
  | { kind: "fortime"; elapsedSec: number; capLeftSec: number | null; done: boolean }
  | { kind: "intervals"; round: number; of: number; work: boolean; leftSec: number; done: boolean };

/** Where the clock is `nowMs`, started at `startedAtMs` (undefined: not started yet). */
export function clockNow(c: GroupClock, rounds: number, startedAtMs: number | undefined, nowMs: number): ClockNow {
  if (startedAtMs == null) return { kind: "ready" };
  const t = Math.max(0, (nowMs - startedAtMs) / 1000);
  switch (c.kind) {
    case "emom": {
      const every = (c.every ?? 1) * 60;
      const of = Math.max(1, Math.floor((c.minutes * 60) / every));
      const i = Math.floor(t / every);
      return i >= of ? { kind: "emom", minute: of, of, leftSec: 0, done: true } : { kind: "emom", minute: i + 1, of, leftSec: Math.ceil(every - (t - i * every)), done: false };
    }
    case "amrap": {
      const left = c.minutes * 60 - t;
      return { kind: "amrap", leftSec: Math.max(0, Math.ceil(left)), done: left <= 0 };
    }
    case "fortime": {
      const cap = c.capMin ? c.capMin * 60 : null;
      return { kind: "fortime", elapsedSec: Math.floor(cap != null ? Math.min(t, cap) : t), capLeftSec: cap != null ? Math.max(0, Math.ceil(cap - t)) : null, done: cap != null && t >= cap };
    }
    case "intervals": {
      const per = c.workSec + c.restSec;
      const i = Math.floor(t / per);
      if (i >= rounds) return { kind: "intervals", round: rounds, of: rounds, work: false, leftSec: 0, done: true };
      const into = t - i * per;
      const work = into < c.workSec;
      return { kind: "intervals", round: i + 1, of: rounds, work, leftSec: Math.ceil(work ? c.workSec - into : per - into), done: false };
    }
  }
}
