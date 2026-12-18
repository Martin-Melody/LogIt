<!-- Once, after the tenth logged workout with planning off: "Want LogIt to suggest your weights?". Not now is
     remembered with the account and never asked again. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { get } from "svelte/store";
  import { popIn } from "$lib/transitions";
  import { Button } from "$lib/components/ui/button";
  import { toast } from "$lib/components/ui/sonner/index";
  import { getWorkoutRepo } from "$lib/data/repoProvider";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import { planning, setPlanning } from "$lib/stores/planning.store";
  import { recentSessions } from "$lib/stores/recentSessions.store";
  import { shouldOfferPlanning } from "@logit/core/domain/planning";

  const DISMISSED_KEY = "logit:plan-offer-dismissed:v1";
  let logged = $state(0);
  let dismissed = $state(getAccountItem(DISMISSED_KEY) === "1");
  const show = $derived(shouldOfferPlanning({ planning: $planning, loggedWorkouts: logged, dismissed }));

  async function count() {
    // Only counted when it could be offered: planning users never read every session for this.
    if (get(planning) || dismissed) return;
    logged = (await getWorkoutRepo().listAllSessions()).filter((s) => s.endedAtMs).length;
  }
  onMount(() => void count().catch(() => {}));
  $effect(() => {
    void $recentSessions;
    void $planning;
    void count().catch(() => {});
  });

  function notNow() {
    setAccountItem(DISMISSED_KEY, "1");
    dismissed = true;
  }
  async function yes() {
    try {
      await setPlanning(true);
      toast("Plan my weights is on. LogIt plans from the workouts you've logged.");
    } catch {
      toast.error("Couldn't turn it on. Try again.");
    }
  }
</script>

{#if show}
  <section in:popIn class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4" aria-labelledby="plan-offer-title">
    <h2 id="plan-offer-title" class="text-[17px] font-semibold">Want LogIt to suggest your weights?</h2>
    <div class="flex gap-2">
      <Button class="h-11 flex-1" onclick={() => void yes()}>Yes</Button>
      <Button variant="outline" class="h-11 flex-1" onclick={notNow}>Not now</Button>
    </div>
  </section>
{/if}
