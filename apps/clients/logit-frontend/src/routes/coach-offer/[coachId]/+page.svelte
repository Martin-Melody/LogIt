<!-- From a notification about a coach's offer (21.60): opens your request with that coach, where the offer is.
     Notifications know the coach, not the request; this looks it up and steps aside. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { coachApi } from "@logit/core/api/coachApi";
  import { Spinner } from "$lib/components/ui/spinner/index.js";

  const props = $props<{ params: { coachId: string } }>();

  onMount(async () => {
    const requests = await coachApi.listMyRequests(true).catch(() => []);
    const r = requests.find((x) => x.coach.id === props.params.coachId);
    const name = r ? r.coach.displayName || r.coach.username : "";
    await goto(r ? `/messages/request/${r.relationshipId}?name=${encodeURIComponent(name)}` : "/messages/requests?tab=sent", { replaceState: true });
  });
</script>

<p class="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><Spinner class="size-4" /> Opening the offer…</p>
