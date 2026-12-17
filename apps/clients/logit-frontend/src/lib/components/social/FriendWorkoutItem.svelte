<!-- A friend's finished workout with working Cheer and Comment (round 30, call H): on their
     profile (board H1) and, with a line saying whose it is, in the feed. -->
<script lang="ts">
  import FriendWorkout from "@logit/ui/FriendWorkout.svelte";
  import { Dumbbell } from "lucide-svelte";
  import { toast } from "svelte-sonner";
  import { ApiError } from "@logit/core/api/client";
  import { workoutsApi, type FriendWorkout as Workout } from "@logit/core/api/workoutsApi";
  import { authStore } from "$lib/api/authStore.svelte";
  import { profile } from "$lib/stores/profile.store";
  import { shortAgo } from "$lib/features/friends/dmTime";
  import WorkoutReplySheet from "./WorkoutReplySheet.svelte";

  let { workout, feed = false }: { workout: Workout; feed?: boolean } = $props();

  // svelte-ignore state_referenced_locally
  let cheered = $state(workout.cheered);
  let replying = $state(false);
  const mine = $derived(workout.username === authStore.user?.username);

  async function cheer() {
    cheered = true;
    try {
      await workoutsApi.cheer(workout.id);
    } catch (e) {
      cheered = false;
      toast.error(e instanceof ApiError && e.status === 403 && e.message ? e.message : "Couldn't cheer. Try again.");
    }
  }
</script>

{#snippet card()}
  <FriendWorkout workout={{ ...workout, cheered }} unit={$profile.weightUnit ?? "kg"}
    oncheer={!mine && workout.canCheer ? cheer : undefined}
    oncomment={mine ? undefined : () => (replying = true)} />
{/snippet}

{#if feed}
  <div class="flex flex-col gap-2 px-4 py-3">
    <p class="flex items-start gap-1.5 text-[12px] leading-5 text-muted-foreground">
      <Dumbbell class="mt-[3px] size-3.5 shrink-0" />
      <span class="min-w-0">Workout · <a href="/social/{workout.username}" class="-my-2 inline-block py-2 font-medium text-foreground no-underline">{workout.displayName || workout.username}</a>
      finished a workout · {shortAgo(workout.atMs, Date.now())}</span>
    </p>
    {@render card()}
  </div>
{:else}
  {@render card()}
{/if}

{#if replying}<WorkoutReplySheet {workout} onclose={() => (replying = false)} />{/if}
