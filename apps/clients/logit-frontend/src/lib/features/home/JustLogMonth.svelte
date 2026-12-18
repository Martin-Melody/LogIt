<!-- "This month" on a Home with nothing planned (canvas JL2): how many workouts and exercises, nothing to beat. -->
<script lang="ts">
  import { onMount } from "svelte";
  import * as Card from "$lib/components/ui/card";
  import { getWorkoutRepo } from "$lib/data/repoProvider";
  import { recentSessions } from "$lib/stores/recentSessions.store";
  import { monthCount } from "@logit/core/domain/planning";

  let count = $state({ workouts: 0, exercises: 0 });
  const month = new Date().toLocaleDateString(undefined, { month: "long" });

  async function load() {
    count = monthCount(await getWorkoutRepo().listAllSessions(), new Date());
  }
  onMount(() => void load().catch(() => {}));
  // A workout just saved is in the count.
  $effect(() => {
    void $recentSessions;
    void load().catch(() => {});
  });
</script>

<Card.Root class="w-full">
  <Card.Content class="flex flex-col gap-1 pt-1">
    <div class="flex items-baseline justify-between gap-3">
      <h2 class="text-base font-semibold">This month</h2>
      <span class="text-[13px] text-muted-foreground">{month}</span>
    </div>
    <p class="text-[13px] text-muted-foreground">{count.workouts} workout{count.workouts === 1 ? "" : "s"} · {count.exercises} exercise{count.exercises === 1 ? "" : "s"}</p>
  </Card.Content>
</Card.Root>
