<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import GoalEditor from "$lib/features/goals/GoalEditor.svelte";
  import { goalsStore } from "$lib/features/goals/goalsStore";
  import type { GoalTarget } from "@logit/core/domain/goals";
  import { ChevronRight } from "lucide-svelte";
  import MeetSheet from "$lib/features/blocks/MeetSheet.svelte";

  let meet = $state(false);

  function save(target: GoalTarget, deadlineIso: string | null) {
    const goal = goalsStore.add(target, deadlineIso);
    void goto(`/progress/goals/${goal.id}`, { replaceState: true });
  }
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/progress")} />
    <h1 class="page-title">New goal</h1>
  </PageHeader>

  <!-- F2: a meet is a season to its date with a total, not a lift goal (round 30, Ciara). -->
  <button type="button" class="mx-3 mt-3 flex min-h-14 items-center gap-3 rounded-xl border border-border px-3.5 py-2.5 text-left" onclick={() => (meet = true)} data-testid="goal-meet">
    <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">Training for a meet</b><span class="text-[13px] text-muted-foreground">The meet day and your total: a season to the date</span></span>
    <ChevronRight class="size-4 text-muted-foreground" />
  </button>
  <GoalEditor onsave={save} />
</div>

{#if meet}<MeetSheet bind:open={meet} />{/if}
