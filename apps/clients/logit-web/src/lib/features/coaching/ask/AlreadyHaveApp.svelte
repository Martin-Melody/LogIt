<!-- "Already have LogIt?" on a coach's link (mock-up C2, approved 2026-12-01). Sam and Tom (agent
     rounds 22 and 24) already had the app with their workouts in it; the page only offered a new
     account. On a computer: a QR the phone's camera opens in LogIt. On an Android phone: a button. -->
<script lang="ts">
  import { onMount } from "svelte";
  import QRCode from "qrcode";

  let { code, first }: { code: string; first: string } = $props();

  // The app opens logit://c/<code> on the coach's code screen, signed in, workouts and plan as they are.
  const appLink = $derived(`logit://c/${encodeURIComponent(code)}`);
  const onAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  let svg = $state<string | null>(null);
  onMount(async () => {
    if (!onAndroid) svg = await QRCode.toString(appLink, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  });
</script>

<div class="flex items-center gap-3.5 rounded-[10px] bg-muted/60 p-3.5">
  {#if !onAndroid}
    <div class="size-[88px] shrink-0 rounded-lg bg-white p-1.5 [&>svg]:size-full" role="img" aria-label="QR code that opens this in the LogIt app">
      {#if svg}{@html svg}{/if}
    </div>
  {/if}
  <div class="flex flex-col gap-1.5">
    <p class="text-sm font-semibold">Already have LogIt on your phone?</p>
    <p class="text-[13px] leading-relaxed text-muted-foreground">
      {onAndroid ? "Open it there to ask" : "Scan this with your phone's camera to ask"} {first} from the app. Your workouts and plan stay as they are.
    </p>
    {#if onAndroid}
      <a href={appLink} class="mt-1 inline-flex h-10 items-center self-start rounded-lg border border-border px-3.5 text-[13px] font-medium no-underline">Open in LogIt</a>
    {/if}
  </div>
</div>
<div class="flex items-center gap-2.5 text-xs text-muted-foreground"><span class="h-px flex-1 bg-border"></span>or ask here<span class="h-px flex-1 bg-border"></span></div>
