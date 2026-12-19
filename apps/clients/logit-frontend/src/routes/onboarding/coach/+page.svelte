<script lang="ts">
  import { Separator } from "$lib/components/ui/separator/index.js";
  import { Spinner } from "$lib/components/ui/spinner/index.js";
  // "I have a coach" from the goal screen (design canvas C3). Coaching needs an account (a
  // free one is enough), so without one this asks for that first and comes back. Then the
  // coach's code (or their QR), their card as soon as it's recognised, what they may see,
  // and connect. No goal or plan questions: the coach's program covers them.
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { ArrowLeft, ScanLine } from "lucide-svelte";
  import { ApiError } from "@logit/core/api/client";
  import { coachApi, SHARE_ALL, type InviteLinkInfo, type MyCoachingRequest, type ReceivedInvite, type Sharing } from "@logit/core/api/coachApi";
  import { authStore } from "$lib/api/authStore.svelte";
  import { onboarding } from "$lib/stores/onboarding.store";
  import { get } from "svelte/store";
  import { back } from "$lib/navigation";
  import { resetTours } from "$lib/tour/index";
  import { isNativePlatform } from "$lib/platform/isNative";
  import SharingList from "$lib/components/coaching/SharingList.svelte";
  import { codeFromInvite } from "$lib/features/onboarding/coachCode";
  import AskSheet from "$lib/components/coaching/AskSheet.svelte";
  import { linkProgramStartMs } from "@logit/core/domain/coachRequest";
  import { pullAfterJoin } from "$lib/sync/syncService";

  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  const HERE = "/onboarding/coach";

  let code = $state("");
  let info = $state<InviteLinkInfo | null>(null);
  let looking = $state(false);
  let lookupError = $state<string | null>(null);
  let sharing = $state<Sharing>({ ...SHARE_ALL });
  let sending = $state(false);
  let error = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const coachName = $derived(info ? info.coach.displayName || info.coach.username : "");
  const paid = $derived(!!info?.package);
  // Round 30, B2: a link that makes them a client at once (no questions, spot or waiting list).
  const joins = $derived(!!info?.joinStraightAway && info.state === "active" && (info.relationship === "none" || info.relationship === "requested" || info.relationship === "invited"));
  const programLine = $derived.by(() => {
    const p = info?.program;
    if (!p) return "";
    const at = linkProgramStartMs(p.start, p.startsOn, Date.now());
    return ` ${p.name}${p.weeks ? ` · ${p.weeks} ${p.weeks === 1 ? "week" : "weeks"}` : ""}, week 1 ${at <= Date.now() ? "starts the day you join" : `starts ${new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`}.`;
  });

  // Already asked a coach (on the website, from their link): show that, not a code to find (round 30, Sam).
  let pending = $state<MyCoachingRequest | null>(null);
  // A coach invited this account by username: there is no code to type (round 32, Orla).
  let invited = $state<ReceivedInvite | null>(null);
  onMount(() => {
    const params = new URLSearchParams(location.search);
    const fromLink = params.get("code");
    if (!fromLink && authStore.isAuthenticated) void coachApi.listMyRequests().then((r) => (pending = r[0] ?? null)).catch(() => {});
    if (!fromLink && authStore.isAuthenticated) void coachApi.listReceivedInvites().then((r) => (invited = r[0] ?? null)).catch(() => {});
    if (fromLink) {
      code = fromLink.toUpperCase();
      void lookup();
    } else if (params.get("scan") === "1" && isNativePlatform()) {
      // My coach › Scan QR (canvas A3) goes straight to the camera.
      void scan();
    }
  });

  function typed() {
    // A pasted link works too: getlogit.app/c/9ZQ6-QPAY or getlogit.app/@name?l=9ZQ6QPAY. The coach's screens only
    // ever say "link" (round 27, J9).
    const fromUrl = code.match(/\/c\/([A-Za-z0-9-]{4,})|[?&]l=([A-Za-z0-9-]{4,})/);
    if (fromUrl) code = (fromUrl[1] ?? fromUrl[2]!).toUpperCase();
    info = null;
    lookupError = null;
    if (timer) clearTimeout(timer);
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 4) return;
    timer = setTimeout(() => void lookup(), 500);
  }

  async function lookup() {
    const c = code.trim();
    if (!c) return;
    looking = true;
    try {
      const found = await coachApi.openLink(c);
      if (c === code.trim()) info = found;
    } catch (e) {
      lookupError = e instanceof ApiError && e.status === 404 ? "No coach with that code. Check it on their invite." : "Couldn't check the code. Try again.";
    } finally {
      looking = false;
    }
  }

  async function scan() {
    try {
      const { scanQrNative } = await import("$lib/features/nutrition/barcodeScan");
      const raw = await scanQrNative();
      const c = raw ? codeFromInvite(raw) : null;
      if (c) {
        code = c;
        await lookup();
      }
    } catch (e) {
      lookupError = e instanceof Error && e.message === "scanner-preparing" ? "The scanner is getting ready. Try again in a moment." : "Couldn't scan. Type the code instead.";
    }
  }

  // A free code asks the coach's questions first (canvas P2); the coach answers in a conversation.
  let asking = $state(false);

  async function connect() {
    if (!info || sending) return;
    if (info.relationship === "none" && !joins) {
      asking = true;
      return;
    }
    sending = true;
    error = null;
    try {
      if (joins) await coachApi.requestCoaching(code.trim(), sharing);
      else if (info.relationship === "invited" && info.relationshipId) await coachApi.acceptInvite(info.relationshipId, sharing);
      else if (info.relationship === "paused") await coachApi.requestCoaching(code.trim(), sharing);
      resetTours();
      onboarding.complete();
      await pullAfterJoin();
      // Canvas C2: say where everything from the coach lives.
      await goto("/my-coach?joined=1");
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't connect. Try again.";
      sending = false;
    }
  }
</script>

<div class="flex flex-col min-h-screen bg-background text-foreground px-6 pt-10 pb-7">
  <div class="flex items-center min-h-11">
    <button type="button" class="flex items-center gap-1 min-h-11 text-sm text-muted-foreground" onclick={() => { if (get(onboarding).completed) { back("/my-coach"); return; } onboarding.setStep(1); void goto("/onboarding"); }}>
      <ArrowLeft class="h-4 w-4" /> Back
    </button>
  </div>
  <h1 class="mt-4 mb-1.5 text-[26px] font-bold leading-tight">Connect with your coach</h1>
  <p class="mb-6 text-[15px] text-muted-foreground">Their program, check-ins and messages come straight to you.</p>

  {#if !authStore.isAuthenticated}
    <p class="mb-4 text-sm text-muted-foreground">Coaching works on a free account. Make one first, then enter your coach's code.</p>
    <div class="flex flex-col gap-2.5">
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold" onclick={() => goto(`/auth?mode=register&redirect=${encodeURIComponent(HERE)}`)}>
        Create a free account
      </button>
      <button type="button" class="h-12 rounded-[10px] border border-border text-[15px] font-medium" onclick={() => goto(`/auth?mode=login&redirect=${encodeURIComponent(HERE)}`)}>
        I have an account
      </button>
    </div>
  {:else if invited && !code}
    {@const name = invited.coach.displayName || invited.coach.username}
    <div class="flex flex-col gap-2 rounded-xl bg-muted p-3.5">
      <span class="text-[15px] font-semibold">{name} wants to coach you</span>
      <span class="text-[13px] text-muted-foreground">@{invited.coach.username} sent you an invite. You don't need a code.</span>
    </div>
    <div class="flex-1 min-h-6"></div>
    <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold"
      onclick={() => { resetTours(); onboarding.complete(); void goto("/my-coach"); }}>See the invite</button>
    <button type="button" class="mt-2 h-12 rounded-[10px] border border-border text-[15px] font-medium" onclick={() => (invited = null)}>A different coach</button>
  {:else if pending && !code}
    {@const name = pending.coach.displayName || pending.coach.username}
    <div class="flex flex-col gap-2 rounded-xl bg-muted p-3.5">
      <span class="flex items-center gap-2.5">
        <span class="flex h-9 w-9 items-center justify-center rounded-full bg-muted-foreground/15 font-bold">{name.slice(0, 1).toUpperCase()}</span>
        <span class="flex flex-col"><span class="text-[15px] font-semibold">{name}</span><span class="text-[13px] text-muted-foreground">@{pending.coach.username}</span></span>
      </span>
      <span class="text-[13px] text-muted-foreground">You've asked {name} to coach you. Their reply, and then their program, come here.</span>
    </div>
    <div class="flex-1 min-h-6"></div>
    <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold"
      onclick={() => { resetTours(); onboarding.complete(); void goto(`/messages/request/${pending!.relationshipId}?name=${encodeURIComponent(name)}`); }}>Open the conversation</button>
    <button type="button" class="mt-2 h-12 rounded-[10px] border border-border text-[15px] font-medium" onclick={() => (pending = null)}>A different coach</button>
  {:else}
    <div class="flex flex-col gap-1.5">
      <label for="coach-code" class="text-sm font-medium">Coach's code</label>
      <input id="coach-code" type="text" autocapitalize="characters" autocomplete="off" bind:value={code} oninput={typed}
        class="h-[52px] rounded-[10px] border-2 border-primary bg-background px-3.5 text-lg font-semibold tracking-widest focus:outline-none" />
      <span class="text-[13px] text-muted-foreground">The letters and numbers at the end of your coach's link, or paste the whole link.</span>
    </div>

    {#if isNativePlatform()}
      <div class="my-4 flex items-center gap-2.5 text-[13px] text-muted-foreground"><Separator class="flex-1" />or<Separator class="flex-1" /></div>
      <button type="button" class="flex h-12 items-center justify-center gap-2.5 rounded-[10px] border border-border text-[15px] font-semibold" onclick={() => void scan()}>
        <ScanLine class="h-[18px] w-[18px]" /> Scan your coach's QR code
      </button>
    {/if}

    {#if looking}
      <p class="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Spinner class="h-4 w-4" /> Checking…</p>
    {:else if lookupError}
      <p class="mt-5 text-sm text-destructive">{lookupError}</p>
    {:else if info}
      <div class="mt-5 flex flex-col gap-2 rounded-xl bg-muted p-3.5">
        <span class="flex items-center gap-2.5">
          <span class="flex h-9 w-9 items-center justify-center rounded-full bg-muted-foreground/15 font-bold">{coachName.slice(0, 1).toUpperCase()}</span>
          <span class="flex flex-col"><span class="text-[15px] font-semibold">{coachName}</span><span class="text-[13px] text-muted-foreground">@{info.coach.username}</span></span>
        </span>
        {#if info.isSelf}
          <span class="text-[13px] text-muted-foreground">That's your own code.</span>
        {:else if info.relationship === "active"}
          <span class="text-[13px] text-muted-foreground">{coachName} is already your coach.</span>
        {:else if joins}
          <span class="text-[13px] text-muted-foreground">You're {coachName}'s client as soon as you join: no questions, no waiting.{programLine}</span>
        {:else if info.relationship === "requested"}
          <span class="text-[13px] text-muted-foreground">Your request is with {coachName}.</span>
        {:else if paid}
          <span class="text-[13px] text-muted-foreground">{coachName}'s coaching is paid. Payment happens on the web, then everything comes to this app.</span>
        {:else if info.state !== "active" && info.relationship !== "invited"}
          <span class="text-[13px] text-muted-foreground">This code isn't taking new clients. Ask {coachName} for a new one.</span>
        {:else if info.relationship === "none"}
          <span class="text-[13px] text-muted-foreground">{coachName} has a few questions first. Nothing is shared until you take a spot.</span>
        {:else}
          <span class="text-[13px] text-muted-foreground">{coachName} will see what you switch on below. Change it any time in My coach.</span>
        {/if}
        {#if info.otherCoach && info.relationship !== "active"}<span class="text-xs text-muted-foreground">{joins ? `Joining ends coaching with ${info.otherCoach}.` : `You're coached by ${info.otherCoach}`}</span>{/if}
      </div>
      {#if !info.isSelf && !paid && (joins || ((info.relationship === "invited" || info.relationship === "paused") && (info.state === "active" || info.relationship === "invited")))}
        <p class="mt-4 mb-1 text-[13px] font-semibold">What {coachName} can see</p>
        <SharingList {sharing} disabled={sending} onchange={(s) => (sharing = s)} />
      {/if}
    {/if}

    <div class="flex-1 min-h-6"></div>
    {#if error}<p class="mb-2 text-sm text-destructive" role="alert">{error}</p>{/if}
    {#if info && paid && !info.isSelf && info.relationship !== "active"}
      <a href="{WEB_URL}/c/{encodeURIComponent(code.trim())}" target="_blank" rel="noopener"
        class="flex h-[52px] items-center justify-center rounded-[10px] bg-primary text-base font-semibold text-primary-foreground">Pay on the web</a>
    {:else if info && info.relationship === "requested" && info.relationshipId && !joins}
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold"
        onclick={() => { resetTours(); onboarding.complete(); void goto(`/messages/request/${info!.relationshipId}?name=${encodeURIComponent(coachName)}`); }}>Open the conversation</button>
    {:else if info && info.relationship === "active"}
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold"
        onclick={() => { resetTours(); onboarding.complete(); void goto("/my-coach"); }}>Open My coach</button>
    {:else}
      <button type="button" class="h-[52px] rounded-[10px] bg-primary text-primary-foreground text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
        disabled={!info || info.isSelf || sending || (info.state !== "active" && info.relationship !== "invited")} onclick={() => void connect()}>
        {#if sending}<Spinner class="h-4 w-4" />{/if}
        {info && !info.isSelf ? (joins ? `Join ${coachName}` : info.relationship === "invited" ? `Accept ${coachName} as my coach` : info.relationship === "none" ? `Ask ${coachName} to coach you` : `Connect with ${coachName}`) : "Connect"}
      </button>
    {/if}
    {#if info}
      <AskSheet open={asking} username={info.coach.username} code={code.trim()} onclose={() => (asking = false)}
        onsent={() => { resetTours(); onboarding.complete(); }} />
    {/if}
  {/if}
</div>
