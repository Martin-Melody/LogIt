<!-- A friend's finished workout with Cheer and Comment (round 30, call H), the phone's card: on a
     profile's Workouts tab and, with a line saying whose it is, in the Following feed. Comment
     goes to their messages with the workout above it, like a reply to a story. -->
<script lang="ts">
  import FriendWorkout from "@logit/ui/FriendWorkout.svelte";
  import DumbbellIcon from "@lucide/svelte/icons/dumbbell";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Textarea } from "$lib/components/ui/textarea";
  import { toast } from "$lib/components/ui/sonner";
  import { ApiError } from "@logit/core/api/client";
  import { dmApi } from "@logit/core/api/dmApi";
  import { workoutCardJson, workoutsApi, type FriendWorkout as Workout } from "@logit/core/api/workoutsApi";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import ProfileHoverCard from "./ProfileHoverCard.svelte";

  let { workout, feed = false }: { workout: Workout; feed?: boolean } = $props();

  // svelte-ignore state_referenced_locally
  let cheered = $state(workout.cheered);
  let replying = $state(false);
  let body = $state("");
  let sending = $state(false);
  // Only your own workouts carry a cheer count.
  const mine = $derived(workout.cheers !== null);
  const first = $derived((workout.displayName || workout.username).split(" ")[0]);

  async function cheer() {
    cheered = true;
    try {
      await workoutsApi.cheer(workout.id);
    } catch (e) {
      cheered = false;
      toast.error(e instanceof ApiError && e.status === 403 && e.message ? e.message : "Couldn't cheer. Try again.");
    }
  }

  async function send() {
    if (!body.trim() || sending) return;
    sending = true;
    try {
      await dmApi.send({ username: workout.username }, crypto.randomUUID(), body.trim(), { card: { type: "WorkoutSession", json: workoutCardJson(workout, weightUnit()) } });
      toast.success(`Sent to ${first}`);
      replying = false;
      body = "";
    } catch (e) {
      toast.error(e instanceof ApiError && e.status < 500 && e.message ? e.message : "Couldn't send it. Try again.");
    } finally {
      sending = false;
    }
  }
</script>

{#snippet card()}
  <FriendWorkout workout={{ ...workout, cheered }} unit={weightUnit()}
    oncheer={!mine && workout.canCheer ? cheer : undefined}
    oncomment={mine ? undefined : () => (replying = true)} />
{/snippet}

{#if feed}
  <div class="flex flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-3.5">
    <p class="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground"><DumbbellIcon class="mt-[3px] size-3.5 shrink-0" /><span class="min-w-0">Workout · <ProfileHoverCard username={workout.username} class="font-medium text-foreground hover:underline">{workout.displayName || workout.username}</ProfileHoverCard> finished a workout</span></p>
    {@render card()}
  </div>
{:else}
  {@render card()}
{/if}

<Dialog.Root bind:open={replying}>
  <Dialog.Content class="sm:max-w-[420px]">
    <Dialog.Header>
      <Dialog.Title>Comment on {first}'s workout</Dialog.Title>
      <Dialog.Description>It goes to {first}'s messages, with the workout above it.</Dialog.Description>
    </Dialog.Header>
    <Textarea bind:value={body} rows={3} maxlength={2000} placeholder="Nice one" aria-label="Your comment" />
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (replying = false)}>Cancel</Button>
      <Button disabled={!body.trim() || sending} onclick={send}>{sending ? "Sending…" : "Send"}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
