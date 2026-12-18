<!-- "Send in a message" (round 30, board H2): a workout or record card to people you chat with or
     follow, the card a chat's + sends. -->
<script lang="ts">
  import { readCard } from "@logit/core/domain/messageCard";
  import { dmApi } from "@logit/core/api/dmApi";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import MessageCard from "./MessageCard.svelte";
  import PeoplePicker from "./PeoplePicker.svelte";

  const { card, onclose }: { card: { type: string; json: string }; onclose: () => void } = $props();
  const shown = $derived(readCard(card.type, card.json));
  const send = (username: string) => dmApi.send({ username }, crypto.randomUUID(), "", { card }).then(() => {});
</script>

<BottomSheet label="Send in a message" {onclose} tall>
  <div class="flex flex-col gap-3 px-4 pb-3">
    <h2 class="text-[19px] font-semibold">Send in a message</h2>
    {#if shown}<MessageCard card={shown} />{/if}
    <PeoplePicker onsend={send} empty="People you chat with or follow show here." />
  </div>
</BottomSheet>
