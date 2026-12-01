<!-- About Studio (mock-ups E1/E3, approved 2026-12-01): price, trial, where each part works, and where it's
     bought. Kev's "Get Studio" landed on the Pro dashboard with no price (agent round 24), and Orla paid
     before finding out building programs is on a computer. Studio is bought in the Android app. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { apiClient } from "@logit/core/api/client";

  const hasStudio = apiClient.getUser()?.tier === "Studio" || apiClient.isSelfHosted();

  // The same prices as the website (website/src/lib/site.ts) and the Play Console; the app shows Play's own.
  const PRICE = { monthly: "€14.99", yearly: "€149", trialDays: 14 };
  const WHERE = [
    { title: "On your phone", items: ["Who needs you today", "Messages and check-ins", "A client's week, records and program", "Swapping a lift in their program"] },
    { title: "On a computer, here", items: ["Building programs and check-in forms", "Meal plans and targets", "Payments through Stripe, your month in numbers", "Sample clients to practise on, free"] },
  ];
</script>

<svelte:head><title>Studio · LogIt</title></svelte:head>

<div class="flex max-w-[760px] flex-col gap-6 px-6 py-8 sm:px-10">
  <div class="flex flex-col gap-2">
    <h1 class="text-[28px] font-bold tracking-tight">Coach people on LogIt</h1>
    <p class="text-[15px] leading-relaxed text-muted-foreground">
      <b class="font-semibold text-foreground tabular-nums">{PRICE.monthly} a month</b> or {PRICE.yearly} a year, after {PRICE.trialDays} days free.
      Everything in Pro, no client limit, and LogIt takes no cut of what clients pay you.
    </p>
  </div>
  <div class="grid gap-5 sm:grid-cols-2">
    {#each WHERE as group (group.title)}
      <section class="flex flex-col" aria-label={group.title}>
        <span class="pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</span>
        {#each group.items as item (item)}<span class="border-t border-border py-2 text-sm">{item}</span>{/each}
      </section>
    {/each}
  </div>
  {#if hasStudio}
    <div class="flex flex-wrap items-center gap-3 rounded-[12px] border border-border bg-card p-4">
      <p class="flex-1 text-sm">You have Studio. Change or cancel it in the app, under Settings › Account.</p>
      <Button onclick={() => void goto("/coaching")}>Open coaching</Button>
    </div>
  {:else}
  <div class="flex flex-col gap-3 rounded-[12px] border border-border bg-card p-4">
    <p class="text-sm leading-relaxed">
      Studio is bought in the LogIt Android app: Settings › Account › See plans, then Studio. Google Play takes the
      payment, and the coaching space here opens straight after.
    </p>
    <div class="flex flex-wrap gap-2">
      <Button href="https://play.google.com/store/apps/details?id=ie.logit.app" target="_blank" rel="noopener" variant="outline">Get the Android app</Button>
      <Button onclick={() => void goto("/try-coaching")}>Try sample clients first</Button>
    </div>
  </div>
  {/if}
</div>
