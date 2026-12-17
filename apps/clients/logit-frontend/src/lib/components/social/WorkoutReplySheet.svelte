<!-- Comment on a friend's workout (round 30, call H): like a reply to an Instagram story, it goes
     to their messages with the workout above it, so only they see it. -->
<script lang="ts">
  import { toast } from "svelte-sonner";
  import { readCard } from "@logit/core/domain/messageCard";
  import { workoutCardJson, type FriendWorkout } from "@logit/core/api/workoutsApi";
  import { Textarea } from "$lib/components/ui/textarea/index.js";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import { queueDm } from "$lib/features/friends/dmOutbox.svelte";
  import MessageCard from "./MessageCard.svelte";
  import { profile } from "$lib/stores/profile.store";

  const { workout, onclose }: { workout: FriendWorkout; onclose: () => void } = $props();

  let body = $state("");
  const json = $derived(workoutCardJson(workout, $profile.weightUnit ?? "kg"));
  const card = $derived(readCard("WorkoutSession", json));
  const first = $derived((workout.displayName || workout.username).split(" ")[0]);

  function send() {
    const text = body.trim();
    if (!text) return;
    // The outbox keeps it through a lost connection and sends it when it can.
    void queueDm({ username: workout.username }, text, { card: { type: "WorkoutSession", json } });
    toast(`Sent to ${first}`);
    onclose();
  }
</script>

<BottomSheet label="Comment on {first}'s workout" {onclose}>
  <div class="flex flex-col gap-3 px-4 pb-3">
    <div class="flex flex-col gap-1">
      <h2 class="text-[19px] font-semibold">Comment on {first}'s workout</h2>
      <p class="text-sm text-muted-foreground">It goes to {first}'s messages, with the workout above it.</p>
    </div>
    {#if card}<MessageCard {card} />{/if}
    <Textarea bind:value={body} rows={3} maxlength={2000} placeholder="Nice one" aria-label="Your comment" class="text-[15px]" />
    <button type="button" disabled={!body.trim()} onclick={send}
      class="h-12 rounded-lg bg-primary text-[15px] font-semibold text-primary-foreground transition-opacity disabled:opacity-50">Send</button>
  </div>
</BottomSheet>
