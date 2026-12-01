<!-- W5 · Where a Free account on getlogit.app lands on the web (replaces "The dashboard comes
     with Pro and Studio"). The phone is the main path; Pro is shown with sample data, not just
     described; coaches can try the coaching space with sample clients. Plans are sold in the
     Android app (Google Play); web checkout only shows when the server turns it on. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { apiClient, ApiError } from "@logit/core/api/client";
  import { sandbox } from "$lib/features/guide/sandbox.svelte";
  import { Button } from "$lib/components/ui/button";
  import * as Alert from "$lib/components/ui/alert";
  import GetTheApp from "$lib/features/onboarding/GetTheApp.svelte";
  import UsersIcon from "@lucide/svelte/icons/users";
  import { adminState } from "$lib/features/admin/adminState.svelte";

  const user = $derived(apiClient.getUser());
  const MARKETING_URL: string = import.meta.env.VITE_MARKETING_URL || "https://getlogit.app";
  const PRICING_URL = `${MARKETING_URL}/pricing`;

  let webCheckout = $state(false);
  let checkoutLoading = $state<"pro" | "studio" | null>(null);
  let checkoutError = $state<string | null>(null);
  let coachBusy = $state(false);

  onMount(async () => {
    try {
      webCheckout = (await apiClient.getBillingStatus()).webCheckout === true;
    } catch {
      // Stay on the app-only wording.
    }
  });

  async function upgrade(plan: "pro" | "studio") {
    checkoutLoading = plan;
    checkoutError = null;
    try {
      const url = await apiClient.createCheckoutSession(`${location.origin}/`, `${location.origin}/upgrade`, plan);
      location.href = url;
    } catch (e) {
      checkoutError = e instanceof ApiError ? e.message : "Couldn't start checkout.";
      checkoutLoading = null;
    }
  }

  async function tryCoaching() {
    coachBusy = true;
    await sandbox.refresh();
    if (!sandbox.on) await sandbox.add();
    if (sandbox.on) await goto("/coaching");
    else {
      checkoutError = sandbox.error ?? "Couldn't add the sample clients. Try again.";
      coachBusy = false;
    }
  }

  function logout() {
    void apiClient.logout().then(() => goto("/login"));
  }

</script>


<div class="flex min-h-screen flex-col items-center gap-7 bg-background px-6 pb-10 pt-14">
  <div class="flex w-full max-w-[1040px] flex-col gap-2">
    <p class="text-sm text-muted-foreground">Account ready · @{user?.username} · Free</p>
    <h1 class="text-[32px] font-bold leading-tight tracking-tight">LogIt logs on your phone</h1>
    <p class="max-w-[70ch] text-[15px] text-muted-foreground">You log sets in the gym, so the app is where training happens. On a computer you plan and look back, with Pro.</p>
    {#if adminState.isAdmin}
      <Button href="/admin" variant="outline" class="mt-2 w-fit">Open the admin console</Button>
    {/if}
  </div>

  <div class="flex w-full max-w-[1040px] flex-wrap items-stretch gap-5">
    <div class="flex min-w-0 flex-[1_1_380px]">
      <GetTheApp title="Get LogIt on your Android phone">
        <!-- Said plainly (mock-up E3): Gráinne and iPhone users had nowhere to go (agent round 24). -->
        <span class="border-t border-white/10 pt-3 text-[13px] text-slate-300"><b class="font-semibold text-slate-50">On an iPhone?</b> There's no iPhone app yet. Your account is kept for when there is.</span>
        <span class="text-[13px] text-slate-400">Free includes Social, getting coached, and backup of one phone.</span>
      </GetTheApp>
    </div>

    <section class="flex min-w-0 flex-[1.3_1_420px] flex-col gap-3.5 rounded-2xl border border-border bg-card p-6">
      <h2 class="text-lg font-bold">On a computer, with Pro</h2>
      <!-- A plain list: the sample cards looked clickable and weren't (agent round 24, Gráinne). -->
      <ul class="flex flex-col text-sm">
        <li class="border-t border-border py-2.5">Every lift's trend, from your logged sets</li>
        <li class="border-t border-border py-2.5">Plan your week: move days, swap exercises</li>
        <li class="border-t border-border py-2.5">Phone, tablet and computer in sync</li>
      </ul>

      {#if webCheckout}
        <div class="flex flex-wrap gap-2">
          <Button disabled={checkoutLoading !== null} onclick={() => void upgrade("pro")}>
            {checkoutLoading === "pro" ? "Starting…" : "Upgrade to Pro"}
          </Button>
          <Button variant="outline" disabled={checkoutLoading !== null} onclick={() => void upgrade("studio")}>
            {checkoutLoading === "studio" ? "Starting…" : "Upgrade to Studio"}
          </Button>
        </div>
      {:else}
        <p class="text-sm leading-relaxed text-muted-foreground">
          To get Pro, open LogIt on your Android phone, signed in as <span class="font-medium text-foreground">@{user?.username}</span>, and go to
          Settings › Account › See plans. Google Play takes the payment, and this dashboard opens straight after.
        </p>
      {/if}
      <Button href={PRICING_URL} variant="outline" size="sm" class="w-fit">Compare plans</Button>
    </section>
  </div>

  <section class="flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border p-5">
    <div class="flex min-w-0 items-center gap-3.5">
      <UsersIcon class="size-6 shrink-0" aria-hidden="true" />
      <div class="flex min-w-0 flex-col gap-0.5">
        <span class="text-[15px] font-semibold">Coach people?</span>
        <span class="text-[13px] text-muted-foreground">Practise on sample clients for free. Real clients need Studio: €14.99 a month after 14 days free.</span>
      </div>
    </div>
    <span class="flex flex-wrap gap-2">
      <Button variant="outline" href="/studio">About Studio</Button>
      <Button disabled={coachBusy} onclick={() => void tryCoaching()}>{coachBusy ? "Setting up…" : "Try sample clients"}</Button>
    </span>
  </section>

  {#if checkoutError}
    <Alert.Root variant="destructive" class="w-full max-w-[1040px]"><Alert.Description>{checkoutError}</Alert.Description></Alert.Root>
  {/if}

  <p class="text-xs text-muted-foreground">
    Signed in as <span class="font-medium text-foreground">@{user?.username}</span> ·
    <a href="/account" class="underline hover:text-foreground">Account</a> ·
    <button type="button" class="underline hover:text-foreground" onclick={logout}>Log out</button>
  </p>
</div>
