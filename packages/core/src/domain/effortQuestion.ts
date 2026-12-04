/** When the "how many more could you have done?" question follows a ticked set (Settings › Workout,
 * mock-up "How hard was that?", 3 Dec). An exercise can have its own answer ("every" or "never"). */
export type AskEffort = "every" | "last" | "off";
export type ExerciseAskEffort = "every" | "never";

export function asksEffort(o: {
  setting: AskEffort;
  exercise?: ExerciseAskEffort;
  /** The first time on a lift every answer moves the next set (decision 2). */
  firstTime: boolean;
  lastSet: boolean;
}): boolean {
  if (o.exercise === "never") return false;
  if (o.exercise === "every") return true;
  if (o.setting === "off") return false;
  return o.setting === "every" || o.firstTime || o.lastSet;
}

/** The stored value, including the on/off switch it replaced ("true"/"false"). */
export function parseAskEffort(v: string | null | undefined): AskEffort {
  if (v === "every" || v === "last" || v === "off") return v;
  return v === "false" ? "off" : "last";
}
