<!-- "Get LogIt on your phone": a QR to the Play Store listing, for a computer screen (W5, W6).
     It only opens the listing; it never signs the phone in (decided 2026-11-18: a QR that signs
     in could be photographed by anyone near the screen). The person signs in on the phone. -->
<script lang="ts">
  import { onMount } from "svelte";
  import QRCode from "qrcode";
  import { apiClient } from "@logit/core/api/client";

  // `openHref`: a logit:// link that opens the app for someone who already has it (a coach's link).
  let { title = "Get LogIt on your phone", openHref, children }: { title?: string; openHref?: string; children?: import("svelte").Snippet } = $props();

  const PLAY_URL = "https://play.google.com/store/apps/details?id=ie.logit.app";
  const username = apiClient.getUser()?.username;
  let svg = $state<string | null>(null);

  onMount(async () => {
    svg = await QRCode.toString(PLAY_URL, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  });
</script>

<section class="flex w-full min-w-0 flex-col gap-4 rounded-2xl bg-[#0f172a] p-6 text-slate-50">
  <h2 class="text-lg font-bold">{title}</h2>
  <div class="flex flex-wrap items-center gap-[18px]">
    <!-- Not on a phone: you can't scan your own screen (round 30, Sam). -->
    <div class="size-[132px] shrink-0 rounded-[10px] bg-white p-2 pointer-coarse:hidden">
      {#if svg}
        <div class="size-full [&>svg]:size-full" role="img" aria-label="QR code that opens LogIt on Google Play">{@html svg}</div>
      {/if}
    </div>
    <div class="flex min-w-0 flex-[1_1_180px] flex-col gap-2">
      {#if openHref}
        <span class="text-sm leading-relaxed text-slate-300">Already have LogIt? Open it and sign in as <strong class="text-slate-50">@{username}</strong>.</span>
        <a href={openHref} class="inline-flex h-11 w-fit items-center rounded-lg bg-white px-4 text-sm font-semibold text-slate-900 no-underline hover:bg-slate-200">Open the app</a>
      {/if}
      <span class="text-sm leading-relaxed text-slate-300">
        <span class="pointer-coarse:hidden">Scan with your phone's camera to install LogIt</span><span class="hidden pointer-coarse:inline">Install LogIt from Google Play</span>, then sign in as <strong class="text-slate-50">@{username}</strong>.
      </span>
      <!-- A real button, not a text link (mock-up E3; PRODUCT.md principle 5). -->
      <a href={PLAY_URL} target="_blank" rel="noopener" class="inline-flex h-9 w-fit items-center rounded-lg border border-white/25 px-3.5 text-sm font-semibold text-slate-50 no-underline hover:bg-white/10">Open Google Play</a>
    </div>
  </div>
  {@render children?.()}
</section>
