import type { MuscleGroup } from "../../domain/exercise";
import type { WidgetInput, WidgetPlugin, WidgetView } from "../widgetView.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * "Muscle focus" — sets logged per muscle group over the last 7 days, as a body
 * map. The reference implementation of a built-in widget on the WidgetView
 * model: a pure function, same contract a community widget uses.
 */
export const muscleFocusWidget: WidgetPlugin = {
  id: "muscle-map",
  name: "Muscle focus",
  description: "Body map showing which muscles you've trained this week.",
  needs: ["workouts", "exercises"],

  compute(input: WidgetInput): WidgetView {
    const exercisesByName = new Map(
      (input.exercises ?? []).map((e) => [e.name.toLowerCase(), e]),
    );
    const exercisesById = new Map((input.exercises ?? []).map((e) => [e.id, e]));

    // The last 7 days, and said so: as "this week" it lit up on a Monday before any workout (agent round 23).
    const since = input.now - WEEK_MS;
    const counts: Partial<Record<MuscleGroup, number>> = {};
    const add = (m: MuscleGroup, n: number) => {
      counts[m] = (counts[m] ?? 0) + n;
    };

    let anySets = false;
    for (const workout of input.workouts ?? []) {
      if (!workout.endedAtMs || workout.endedAtMs < since) continue;
      for (const ex of workout.exercises) {
        // Fall back to a name match whenever the id doesn't resolve — don't just accept
        // "not found" when an id was present. Core (bundled) exercises used to get a fresh
        // random id every time the local exercise table was seeded from empty (a new
        // install, a new device), so a session logged on one install and synced to another
        // routinely carries an exerciseId the *current* install never generated. The name is
        // the only thing actually stable across that.
        const def = (ex.exerciseId && exercisesById.get(ex.exerciseId))
          ?? exercisesByName.get(ex.name.toLowerCase());
        if (!def) continue;
        const n = ex.sets.length;
        if (n === 0) continue;
        anySets = true;
        for (const m of def.primaryMuscles) add(m, n);
        for (const m of def.secondaryMuscles) add(m, n * 0.5);
      }
    }

    if (!anySets) {
      return {
        title: "Muscle focus",
        subtitle: "Sets in the last 7 days",
        body: [],
        empty: { text: "No sets in the last 7 days.", action: { startEmptyWorkout: true } },
      };
    }

    return {
      title: "Muscle focus",
      subtitle: "Sets in the last 7 days",
      body: [
        {
          kind: "muscle-map",
          values: counts,
          scale: [1, 5, 12],
        },
      ],
      action: { navigate: "/progress" },
    };
  },
};
