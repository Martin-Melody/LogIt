import { writable } from "svelte/store";
import type { WorkoutRepo } from "@logit/core/data/workoutRepo";
import type { WorkoutSession } from "@logit/core/domain/workout";
import { onActiveOwnerChange } from "$lib/data/activeOwner";

/**
 * Bumped whenever the saved workouts change (a save, a delete, an account switch). Pre-generated
 * pages listen to it. A workout in progress saves on every set, so this moves during a workout too.
 */
export const workoutsVersion = writable(0);

/**
 * The workout repo with the full history read once per change instead of once per caller.
 * Progress, Insights and the Today card each worked a lift out by reading every workout again
 * (51 full reads for 25 lifts); now they share one read until something is saved or deleted.
 * Every write to the sessions table goes through this repo, so dropping the copy on a write keeps
 * it right. Callers get their own array; the sessions in it are shared, and nothing in the app
 * changes a session in place (updates make new objects).
 */
export function withSessionCache(repo: WorkoutRepo): WorkoutRepo {
  let all: Promise<WorkoutSession[]> | null = null;
  const recent = new Map<number, Promise<WorkoutSession[]>>();

  function changed() {
    all = null;
    recent.clear();
    workoutsVersion.update((n) => n + 1);
  }
  onActiveOwnerChange(changed);

  async function write<T>(run: () => Promise<T>): Promise<T> {
    changed();
    try {
      return await run();
    } finally {
      // A read that started while this was writing may have missed it.
      changed();
    }
  }

  function readAll(): Promise<WorkoutSession[]> {
    if (!all) {
      const p = repo.listAllSessions();
      all = p;
      p.catch(() => {
        if (all === p) all = null;
      });
    }
    return all;
  }

  return {
    async listAllSessions() {
      return (await readAll()).slice();
    },
    async listRecentSessions(options) {
      let p = recent.get(options.limit);
      if (!p) {
        p = repo.listRecentSessions(options);
        recent.set(options.limit, p);
        const mine = p;
        p.catch(() => {
          if (recent.get(options.limit) === mine) recent.delete(options.limit);
        });
      }
      return (await p).slice();
    },
    saveSession: (session) => write(() => repo.saveSession(session)),
    deleteSession: (id) => write(() => repo.deleteSession(id)),
    clearAllSessions: () => write(() => repo.clearAllSessions()),
    saveDraftSession: (session) => write(() => repo.saveDraftSession(session)),
    // Bound: the repos call their own methods through `this`.
    getSession: (id) => repo.getSession(id),
    loadDraftSession: () => repo.loadDraftSession(),
    clearDraftSession: () => repo.clearDraftSession(),
  };
}
