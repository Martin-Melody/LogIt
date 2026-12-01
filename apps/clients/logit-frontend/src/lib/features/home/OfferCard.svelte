<!-- A coach's offer waiting for an answer (21.60, canvas OfferHome): first on Home until it's taken, turned
     down or runs out. Look at it opens the conversation with the offer. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { popIn } from "$lib/transitions";
  import { authStore } from "$lib/api/authStore.svelte";
  import { Button } from "$lib/components/ui/button";
  import { coachApi, type MyCoachingRequest } from "@logit/core/api/coachApi";
  import { messagesApi } from "@logit/core/api/messagesApi";
  import { firstName, offerStateNow } from "@logit/core/domain/coachRequest";

  let offer = $state<{ request: MyCoachingRequest; note: string | null } | null>(null);

  onMount(async () => {
    if (!authStore.isAuthenticated) return;
    const requests = await coachApi.listMyRequests().catch(() => []);
    const open = requests.find((r) => r.offer && offerStateNow(r.offer, Date.now()) === "open");
    if (!open) return;
    // The coach's own words sent with the offer, when there were some.
    const thread = await messagesApi.list(open.relationshipId).catch(() => []);
    const at = thread.findLastIndex((m) => m.kind === "offer" || m.kind === "offer-changed");
    const before = at > 0 ? thread[at - 1] : null;
    offer = { request: open, note: before && !before.mine && !before.kind && before.body ? before.body : null };
  });

  const coach = $derived(offer ? offer.request.coach.displayName || offer.request.coach.username : "");
  const held = $derived(offer?.request.offer ? new Date(offer.request.offer.card.holdUntilMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "");
</script>

{#if offer}
  <section in:popIn class="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-card p-4" aria-labelledby="offer-card-title">
    <div class="flex items-center gap-3">
      <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold" aria-hidden="true">{coach.charAt(0).toUpperCase()}</span>
      <span class="flex min-w-0 flex-col">
        <h2 id="offer-card-title" class="text-[17px] font-semibold">{firstName(coach)} offered you a spot</h2>
        <span class="text-[13px] text-muted-foreground">Held for you until {held}</span>
      </span>
    </div>
    {#if offer.note}<p class="line-clamp-3 text-[14px] text-muted-foreground">“{offer.note}”</p>{/if}
    <Button class="h-12 text-[15px]" onclick={() => void goto(`/messages/request/${offer!.request.relationshipId}?name=${encodeURIComponent(coach)}`)}>Look at it</Button>
  </section>
{/if}
