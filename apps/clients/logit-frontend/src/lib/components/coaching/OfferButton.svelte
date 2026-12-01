<!-- The client's button on a coach's offer (21.61). No payment through LogIt: taken here, in a sheet. Paid:
     taken on the website (store rules: no price or pay button in the app), opened signed in as this account. -->
<script lang="ts">
  import { toast } from "svelte-sonner";
  import { Button } from "$lib/components/ui/button/index.js";
  import TakeSpotSheet from "$lib/components/coaching/TakeSpotSheet.svelte";
  import { apiClient } from "@logit/core/api/client";

  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  const WEB_HOST = new URL(WEB_URL).host;

  let { offerId, pays, label = "Take the spot", size = "default" }: { offerId: string; pays: boolean; label?: string; size?: "default" | "sm" } = $props();

  let taking = $state(false);
  let opening = $state(false);

  async function openOnWeb() {
    if (opening) return;
    opening = true;
    try {
      // Signed in there already: the link carries a one-time hand-off (2 minutes, once).
      window.open(await apiClient.handoffLink(`${WEB_URL}/take/${offerId}`), "_blank", "noopener");
    } catch {
      toast.error("Couldn't open the website. Check your connection.");
    } finally {
      opening = false;
    }
  }
</script>

{#if pays}
  <Button {size} class={size === "default" ? "h-12 text-[15px]" : ""} disabled={opening} onclick={() => void openOnWeb()}>See the offer on {WEB_HOST}</Button>
  {#if size === "default"}<span class="text-xs text-muted-foreground">You're signed in there already. Once it's paid, coaching starts here.</span>{/if}
{:else}
  <Button {size} class={size === "default" ? "h-12 text-[15px]" : ""} onclick={() => (taking = true)}>{label}</Button>
  <TakeSpotSheet open={taking} {offerId} onclose={() => (taking = false)} />
{/if}
