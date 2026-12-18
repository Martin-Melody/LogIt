<!-- Taking a coach's offer in the app (21.61, canvas TakeSpot): what the coach sees, the coach's agreement
     when they wrote one, and Take the spot. Only offers with no payment through LogIt: a paid one is taken
     on the website (store rules), opened signed in (OfferButton). -->
<script lang="ts">
  import { fade } from "svelte/transition";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { X } from "lucide-svelte";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";
  import { openOverlay, closeOverlay } from "$lib/stores/overlay.store";
  import { Spinner } from "$lib/components/ui/spinner/index.js";
  import { Button } from "$lib/components/ui/button/index.js";
  import { Checkbox } from "$lib/components/ui/checkbox/index.js";
  import SharingList from "$lib/components/coaching/SharingList.svelte";
  import RichText from "@logit/ui/RichText.svelte";
  import { coachApi, type Sharing, type TakeInfo } from "@logit/core/api/coachApi";
  import { firstName } from "@logit/core/domain/coachRequest";
  import { apiClient } from "@logit/core/api/client";
  import { pullAfterJoin } from "$lib/sync/syncService";

  let { open, offerId, onclose }: { open: boolean; offerId: string; onclose: () => void } = $props();

  let info = $state<TakeInfo | null>(null);
  let sharing = $state<Sharing | null>(null);
  let agreed = $state(false);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let opening = $state(false);
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  async function seeDetails() {
    if (opening) return;
    opening = true;
    try {
      window.open(await apiClient.handoffLink(`${WEB_URL}/take/${offerId}`), "_blank", "noopener");
    } catch {
      error = "Couldn't open the website. Check your connection.";
    } finally {
      opening = false;
    }
  }

  $effect(() => {
    if (!open) return;
    openOverlay();
    error = null;
    void coachApi.takeInfo(offerId).then(
      (i) => { info = i; sharing ??= i.sharing; },
      () => (error = "This offer isn't open any more. Go back and open the conversation again."),
    );
    return () => closeOverlay();
  });

  const coach = $derived(info ? info.coach.displayName || info.coach.username : "");
  const c = $derived(firstName(coach));
  const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const starts = $derived(info?.offer.startsOnMs && info.offer.startsOnMs > Date.now() ? `starts ${day(info.offer.startsOnMs)}` : "starts today");

  async function take() {
    if (!info || !sharing || busy) return;
    if (info.agreement && !agreed) {
      error = `Tick that you agree to ${c}'s agreement first.`;
      return;
    }
    busy = true;
    error = null;
    try {
      await coachApi.takeOffer(offerId, sharing, agreed);
      // Home names the coach from this list: "Pat is putting your program together".
      await pullAfterJoin();
      onclose();
      toast.success(`You're coached by ${c} now.`);
      await goto("/my-coach?joined=1");
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't take the spot. Try again.";
    } finally {
      busy = false;
    }
  }
</script>

{#if open}
  <button type="button" class="fixed inset-0 z-40 bg-black/40" aria-label="Close" onclick={onclose} transition:fade={{ duration: 150 }}></button>
  <div class="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-xl border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    use:sheetDrag={{ onDismiss: onclose }} use:backDismiss={onclose} transition:sheetUp role="dialog" aria-modal="true" aria-labelledby="take-title">
    <div class="flex shrink-0 items-center justify-between border-b border-border px-4 pt-3 pb-2">
      <p id="take-title" class="text-[15px] font-semibold">{info ? `Take ${c}'s spot` : "Take the spot"}</p>
      <button type="button" class="flex size-11 items-center justify-center text-muted-foreground" onclick={onclose} aria-label="Close"><X class="size-5" /></button>
    </div>
    <div class="flex flex-col gap-5 overflow-y-auto px-4 py-4">
      {#if !info && !error}
        <p class="flex items-center gap-2 text-sm text-muted-foreground"><Spinner class="size-4" /> Loading the offer…</p>
      {:else if info && sharing}
        <p class="break-words text-[14px] text-muted-foreground">{info.offer.packageName} · {info.offer.billing === "free" ? "Free" : info.offer.billing === "direct" ? "Arranged with " + c : "No payment through LogIt"} · {starts}</p>
        {#if info.offer.billing === "direct"}
          <!-- Google Play payments policy: no price, period or how-to-pay text in the app; the website has them. -->
          <p class="text-[14px]">You arrange payment with {c} directly. LogIt doesn't take payment.</p>
          <Button variant="outline" class="h-11" disabled={opening} onclick={() => void seeDetails()}>See the details</Button>
        {/if}
        {#if info.otherCoach}
          <p class="rounded-lg bg-muted px-3 py-2.5 text-[14px]">This ends coaching with {info.otherCoach.name}{info.otherCoach.paidUntil ? ` after ${new Date(info.otherCoach.paidUntil).toLocaleDateString(undefined, { day: "numeric", month: "short" })}, as you paid for` : ""}.</p>
        {/if}
        <section class="flex flex-col gap-1.5" aria-labelledby="take-share">
          <span id="take-share" class="text-[13px] font-semibold text-muted-foreground">What {c} sees</span>
          <div class="rounded-xl border border-border"><SharingList {sharing} onchange={(next) => (sharing = next)} /></div>
          <span class="text-xs text-muted-foreground">Change it any time in My coach.</span>
        </section>
        {#if info.agreement}
          <section class="flex flex-col gap-2.5 rounded-xl border border-border p-3.5" aria-labelledby="take-agree">
            <span id="take-agree" class="text-[13px] font-semibold text-muted-foreground">{c}'s coaching agreement</span>
            <div class="text-[14px] leading-relaxed"><RichText text={info.agreement.text} /></div>
            <label class="flex min-h-11 items-center gap-3 text-[15px]"><Checkbox bind:checked={agreed} />I agree to {c}'s agreement</label>
          </section>
        {/if}
      {/if}
      {#if error}<p class="text-sm text-destructive" role="alert">{error}</p>{/if}
      {#if info}
        <Button class="h-12 text-[15px]" disabled={busy || (!!info.agreement && !agreed)} onclick={() => void take()}>{busy ? "Taking it…" : "Take the spot"}</Button>
      {/if}
    </div>
  </div>
{/if}
