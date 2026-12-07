import { describe, expect, it } from "vitest";
import { clockNow, clockWords, scoreWords } from "./groupClock";

describe("timed groups (canvas row TF)", () => {
  it("says how it runs", () => {
    expect(clockWords({ kind: "emom", minutes: 10 }, 10)).toBe("Every minute for 10 minutes");
    expect(clockWords({ kind: "amrap", minutes: 12 }, 1)).toBe("As many rounds as possible in 12 minutes");
    expect(clockWords({ kind: "fortime", capMin: 12 }, 3)).toBe("For time, 3 rounds, cap 12:00");
    expect(clockWords({ kind: "intervals", workSec: 20, restSec: 10 }, 8)).toBe("Intervals: 0:20 on, 0:10 off, 8 rounds");
    expect(scoreWords({ rounds: 5, reps: 7 })).toBe("5 rounds + 7 reps");
    expect(scoreWords({ timeSec: 503 })).toBe("8:23");
  });
  it("knows where the clock is", () => {
    const t0 = 1_000_000;
    expect(clockNow({ kind: "emom", minutes: 10 }, 10, t0, t0 + 3 * 60_000 + 22_000)).toEqual({ kind: "emom", minute: 4, of: 10, leftSec: 38, done: false });
    expect(clockNow({ kind: "emom", minutes: 10 }, 10, t0, t0 + 11 * 60_000).done).toBe(true);
    expect(clockNow({ kind: "amrap", minutes: 12 }, 1, t0, t0 + 60_000)).toEqual({ kind: "amrap", leftSec: 660, done: false });
    expect(clockNow({ kind: "intervals", workSec: 20, restSec: 10 }, 8, t0, t0 + 35_000)).toEqual({ kind: "intervals", round: 2, of: 8, work: true, leftSec: 15, done: false });
    expect(clockNow({ kind: "fortime", capMin: 12 }, 3, t0, t0 + 13 * 60_000)).toMatchObject({ done: true, elapsedSec: 720 });
    expect(clockNow({ kind: "amrap", minutes: 12 }, 1, undefined, t0)).toEqual({ kind: "ready" });
  });
});
