// Every entry in LogIt's bank is complete before it ships: a how-to card needs all of these.
import { describe, expect, it } from "vitest";
import { CORE_EXERCISES } from "./coreExercises";
import { CORE_MISTAKES } from "./coreMistakes";
import { BUILTIN_CARDIO } from "./cardioActivity";
import { BUILTIN_MOBILITY_DRILLS } from "./mobilityDrill";
import { parseVideoLink } from "./howTo";
import { CORE_VIDEOS } from "./coreVideos";

describe("the exercise bank", () => {
  it("has unique ids and names", () => {
    for (const list of [CORE_EXERCISES, BUILTIN_CARDIO, BUILTIN_MOBILITY_DRILLS]) {
      expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
      expect(new Set(list.map((e) => e.name.toLowerCase())).size).toBe(list.length);
    }
  });

  it("gives every strength exercise muscles, equipment, three cues and a mistake", () => {
    const incomplete = CORE_EXERCISES.filter(
      (e) => !e.primaryMuscles.length || !e.equipment || e.cues?.length !== 3 || !CORE_MISTAKES[e.id],
    );
    expect(incomplete.map((e) => e.name)).toEqual([]);
  });

  it("types every bodyweight exercise, so BW+20 can be logged", () => {
    expect(CORE_EXERCISES.filter((e) => e.equipment === "bodyweight" && !e.exerciseType).map((e) => e.name)).toEqual([]);
  });

  it("only links videos the app can play", () => {
    const links = [
      ...CORE_EXERCISES.flatMap((e) => (e.videoUrl ? [e.videoUrl] : [])),
      ...[...BUILTIN_CARDIO, ...BUILTIN_MOBILITY_DRILLS].flatMap((e) => (e.media ?? []).filter((m) => m.kind === "video").map((m) => m.url)),
    ];
    expect(links.filter((u) => !parseVideoLink(u))).toEqual([]);
  });

  it("has a video for every lift and drill, and none for an id that's gone", () => {
    expect(CORE_EXERCISES.filter((e) => !e.videoUrl).map((e) => e.name)).toEqual([]);
    expect(BUILTIN_MOBILITY_DRILLS.filter((d) => !d.media?.length).map((d) => d.name)).toEqual([]);
    const ids = new Set([...CORE_EXERCISES, ...BUILTIN_CARDIO, ...BUILTIN_MOBILITY_DRILLS].map((e) => e.id));
    expect(Object.keys(CORE_VIDEOS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("names everything in Title Case", () => {
    const small = new Set(["to", "the", "a", "an", "of", "and", "or", "with", "on", "in"]);
    const lower = [...CORE_EXERCISES, ...BUILTIN_CARDIO, ...BUILTIN_MOBILITY_DRILLS].filter((e) =>
      e.name.split(/[\s-]+/).some((w, i) => i > 0 && /^[a-z]/.test(w) && !small.has(w)));
    expect(lower.map((e) => e.name)).toEqual([]);
  });
});
