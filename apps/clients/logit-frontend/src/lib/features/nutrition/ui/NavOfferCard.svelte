<!-- Nutrition on the bar (canvas X4, round 30, Aoife): after food logged several days running, asked once
     whether to put Nutrition on the bottom bar and which tab it takes the place of. Start and More stay put;
     the tab it replaces moves to More, and Settings › Appearance › Bottom bar changes it later. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { toast } from "$lib/components/ui/sonner";
  import { reveal } from "$lib/transitions";
  import { authStore } from "$lib/api/authStore.svelte";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { navConfig, NAV_ITEM_DEFS } from "$lib/stores/navConfig.store";
  import { barSlots } from "$lib/features/navigation/tabSwipe";
  import { daysRunning, OFFER_AFTER_DAYS } from "../navOffer";

  const ASKED = "logit:nav-nutrition-offer:v1";
  let running = $state(0);
  let asked = $state(true);

  // Every tab on the bar but Home can make room; an empty slot needs no choice.
  const slots = $derived(barSlots($navConfig, NAV_ITEM_DEFS, authStore.ready ? authStore.isAuthenticated : null));
  const choices = $derived(slots.flatMap((d, i) => (d && d.id !== "home" ? [{ slot: i, label: d.label }] : [])));
  const freeSlot = $derived(slots.findIndex((d) => !d));
  let picked = $state<number | null>(null);
  const slot = $derived(freeSlot >= 0 ? freeSlot : (picked ?? choices[0]?.slot ?? null));
  const show = $derived(!asked && running >= OFFER_AFTER_DAYS && !$navConfig.bar.includes("nutrition") && slot !== null);

  onMount(async () => {
    asked = !!getAccountItem(ASKED);
    if (asked) return;
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - 13);
    const days = await getNutritionRepo().listDaysInRange(localDateIso(from), localDateIso(today)).catch(() => []);
    running = daysRunning(new Set(days.filter((d) => !d.deletedAtMs && d.items.length > 0).map((d) => d.dateIso)), localDateIso(today));
  });

  function done() {
    setAccountItem(ASKED, "1");
    asked = true;
  }

  function add() {
    if (slot === null) return;
    navConfig.placeInBar("nutrition", slot);
    done();
    toast("Nutrition is on the bar.");
  }
</script>

{#if show}
  <section class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 dark:border-transparent" transition:reveal aria-labelledby="nav-offer-title">
    <div class="flex flex-col gap-1">
      <h2 id="nav-offer-title" class="text-[15px] font-semibold">You've logged food {running} days running</h2>
      <p class="text-[13px] leading-normal text-muted-foreground">
        {freeSlot >= 0 ? "Put Nutrition on the bar so it's one tap away?" : "Put Nutrition on the bar so it's one tap away? Pick the tab it replaces; that one moves to More."}
      </p>
    </div>
    {#if freeSlot < 0 && choices.length > 1}
      <div class={segmentTrack} role="radiogroup" aria-label="Tab it replaces">
        {#each choices as c (c.slot)}
          <button type="button" role="radio" aria-checked={slot === c.slot} class={segment(slot === c.slot)} onclick={() => (picked = c.slot)}>{c.label}</button>
        {/each}
      </div>
    {/if}
    <div class="flex gap-2">
      <Button class="flex-1" onclick={add}>Add to the bar</Button>
      <Button variant="outline" class="flex-1" onclick={done}>Not now</Button>
    </div>
    <p class="text-xs text-muted-foreground">Asked once. Change it later in Settings › Appearance › Bottom bar.</p>
  </section>
{/if}
