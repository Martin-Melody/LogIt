<!-- Home with planning off and no plan ("Just log my workouts", canvas JL2): no plan, nothing suggested. A way to
     start, and the two other ways to put a workout in. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import * as Card from "$lib/components/ui/card";
  import { Button } from "$lib/components/ui/button";
  import { toast } from "$lib/components/ui/sonner/index";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { getWorkoutRepo } from "$lib/data/repoProvider";
  import { startEmptyWorkout } from "$lib/features/session/startWorkout";
  import { logPastWorkout } from "$lib/usecases/logPastWorkout";

  let hasLast = $state(false);
  let busy = $state(false);
  const running = $derived($currentSession !== null);

  onMount(() => {
    void getWorkoutRepo().listRecentSessions({ limit: 1 }).then((s) => (hasLast = s.some((x) => x.endedAtMs))).catch(() => {});
  });

  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't start the workout");
    } finally {
      busy = false;
    }
  }
  const repeat = async () => {
    if (!(await currentSession.repeatLast())) return;
    await goto("/session/current");
  };
</script>

<Card.Root class="w-full">
  <Card.Content class="flex flex-col gap-3 pt-1">
    <div class="flex flex-col gap-1">
      <h2 class="text-xl font-bold tracking-tight">{running ? "Workout in progress" : "Ready when you are"}</h2>
      {#if !running}<p class="text-[13px] leading-snug text-muted-foreground">Add exercises as you go. LogIt keeps what you did.</p>{/if}
    </div>
    <Button class="h-12 w-full text-[15px]" disabled={busy} onclick={() => void run(startEmptyWorkout)}>{running ? "Continue workout" : "Start a workout"}</Button>
    {#if !running}
      <div class="flex flex-wrap gap-2">
        {#if hasLast}
          <Button variant="outline" class="h-auto min-h-11 min-w-[7rem] flex-1 py-2" disabled={busy} onclick={() => void run(repeat)}>Repeat last workout</Button>
        {/if}
        <Button variant="outline" class="h-auto min-h-11 min-w-[7rem] flex-1 py-2" disabled={busy} onclick={() => void run(logPastWorkout)}>Log a past workout</Button>
      </div>
    {/if}
  </Card.Content>
</Card.Root>
