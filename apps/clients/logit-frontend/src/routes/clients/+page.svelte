<!-- Coaching (overhaul canvas Hb4rzcNx34mo6QmE5WHNTu, row A): two tabs. Clients is the people you coach (what
     needs you, requests, clients, Invite a client); My coach is your own coach, the same view as More › My coach.
     Someone with a coach (or an invite or a request out) and no Studio gets My coach alone, without tabs. -->
<script lang="ts">
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  import { replayTour } from "$lib/tour/index";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { UserPlus } from "lucide-svelte";

  import { apiClient } from "@logit/core/api/client";
  import { coachApi, isRealClient, type ClientRelationship, type CoachingRequest } from "@logit/core/api/coachApi";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import LockCard from "$lib/components/billing/LockCard.svelte";
  import { authStore } from "$lib/api/authStore.svelte";
  import { clientLine, loadCoachToday, type CoachToday, type CheckinRow } from "$lib/features/coaching/coachToday";
  import CheckinQuickSheet from "$lib/features/coaching/CheckinQuickSheet.svelte";
  import InviteSheet from "$lib/features/coaching/InviteSheet.svelte";
  import MyCoachView from "$lib/features/coaching/MyCoachView.svelte";
  import { Check } from "lucide-svelte";
  import { toast } from "$lib/components/ui/sonner/index";
  import { requestLine } from "@logit/core/domain/coachRequest";

  // Self-hosted servers include everything, so Studio features are always open there.
  const isStudio = $derived(authStore.user?.tier === "Studio" || apiClient.isSelfHosted());

  // null until My coach has loaded: whether there's a coach, an invite or a request.
  let hasCoaching = $state<boolean | null>(null);
  // Had a coach on this visit: stopping brings the tabs back, but on My coach, where they just were (J16).
  let hadCoaching = $state(false);
  const tabs = $derived(isStudio || hasCoaching !== true);
  // Opens on Clients (Studio's clients, or the Studio offer); ?tab=coach opens My coach.
  const asked = $derived(page.url.searchParams.get("tab"));
  const tab = $derived<"clients" | "coach">(!tabs || asked === "coach" || (asked !== "clients" && hadCoaching && !isStudio) ? "coach" : "clients");
  const pick = (t: "clients" | "coach") => void goto(`/clients?tab=${t}`, { replaceState: true, noScroll: true, keepFocus: true });

  const ui = $state({ loading: true, error: null as string | null });
  let clients = $state<ClientRelationship[]>([]);
  // People who used the coach's link or code and wait for an answer.
  let clientRequests = $state<CoachingRequest[]>([]);
  let inviting = $state(false);

  // J15: the Try coaching page on the web, signed in as this account (the offers hand-off).
  const WEB_HOST = new URL(WEB_URL).host;
  let tryingCoaching = $state(false);
  async function tryCoaching() {
    tryingCoaching = true;
    try {
      window.open(await apiClient.handoffLink(`${WEB_URL}/try-coaching`), "_blank", "noopener");
    } catch {
      toast.error("Couldn't open the website. Check your connection.");
    } finally {
      tryingCoaching = false;
    }
  }

  async function load() {
    if (!isStudio) {
      ui.loading = false;
      return;
    }
    ui.loading = true;
    ui.error = null;
    try {
      const [c, asks] = await Promise.all([
        coachApi.listClients().then((xs) => xs.filter(isRealClient)),
        coachApi.listRequests().then((xs) => xs.filter(isRealClient)).catch(() => []),
      ]);
      clients = c;
      clientRequests = asks;
      void loadCoachToday(WEB_URL).then((x) => (today = x)).catch(() => {});
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to load";
    } finally {
      ui.loading = false;
    }
  }

  onMount(() => void load());

  // Canvas W6: what needs you, on the phone. Replying and a quick check-in here; the rest on the web.
  let today = $state<CoachToday | null>(null);
  let looking = $state<CheckinRow | null>(null);
  onMount(() => setTimeout(() => replayTour("phone.clients"), 600));

  const label = "px-3 pt-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground";
</script>

<div class="flex min-h-full flex-col pb-4">
  <PageHeader>
    <BackButton onclick={() => back("/settings")} />
    <h1 class="page-title">{tabs ? "Coaching" : "My coach"}</h1>
  </PageHeader>

  {#if tabs}
    <div role="tablist" aria-label="Coaching" class="{segmentTrack} mx-3 mb-1 mt-1">
      <button type="button" role="tab" id="tab-clients" aria-selected={tab === "clients"} aria-controls="panel-clients" class={segment(tab === "clients")} onclick={() => pick("clients")}>Clients</button>
      <button type="button" role="tab" id="tab-coach" aria-selected={tab === "coach"} aria-controls="panel-coach" class={segment(tab === "coach")} onclick={() => pick("coach")}>My coach</button>
    </div>
  {/if}

  <!-- Both stay mounted so switching tabs doesn't reload them; My coach also tells the page whether to show tabs. -->
  <div role={tabs ? "tabpanel" : undefined} id="panel-coach" aria-labelledby={tabs ? "tab-coach" : undefined} class="flex flex-col pb-24" hidden={tab !== "coach"}>
    <MyCoachView onhas={(has) => { hasCoaching = has; if (has) hadCoaching = true; }} />
  </div>

  <div role="tabpanel" id="panel-clients" aria-labelledby="tab-clients" class="flex flex-1 flex-col" hidden={tab !== "clients"}>
    {#if ui.error}
      <p class="px-3 py-2 text-sm text-destructive">{ui.error}</p>
    {/if}

    {#if !isStudio}
      <div class="px-3 pt-3 pb-24">
        <LockCard
          plan="Studio"
          title="Coach your own clients"
          text="With Studio you can invite clients, see their training, nutrition and habits once they accept, and give them programs, calorie and protein targets and check-ins."
        />
        <!-- J15: try it first, with sample clients, on the web (programs and forms are built on a big screen). -->
        <Button class="mt-3 h-12 w-full text-[15px]" disabled={tryingCoaching} onclick={() => void tryCoaching()}>Try it with sample clients</Button>
        <p class="mt-1.5 text-xs text-muted-foreground">Opens {WEB_HOST}, already signed in: coaching is tried on a big screen, where programs and forms are built.</p>
      </div>
    {:else if ui.loading}
      <p class="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
    {:else}
      {#if today && (today.reply.length || today.checkins.length || today.decide.length || today.known.length)}
        <section class="border-b border-border pb-2" aria-label="Needs you" data-guide="phone-needs-you">
          <p class="px-3 pt-3 text-[13px] text-muted-foreground">Needs you · {new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</p>
          {#if today.reply.length}
            <p class={label}>Reply</p>
            <ul class="divide-y divide-border">
              {#each today.reply as x (x.key)}
                <li>
                  {#if x.button}
                    <!-- Mock-up F13 (round 27): the row opens the client, the button is the quick action; "Nudged" once sent. -->
                    <div class="flex min-h-14 items-center gap-3 px-3 py-2.5">
                      <a href={x.clientHref ?? x.href} class="min-w-0 flex-1 text-inherit no-underline"><span class="block text-[15px] font-medium">{x.title}</span><span class="block text-[13px] text-muted-foreground">{x.nudgedAtMs ? `Nudged ${new Date(x.nudgedAtMs).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : x.detail}</span></a>
                      {#if x.nudgedAtMs}<span class="flex h-9 items-center gap-1.5 px-2 text-[13px] text-muted-foreground"><Check class="size-3.5" aria-hidden="true" />Nudged</span>
                      {:else}<Button size="sm" variant="outline" class="h-9" href={x.href}>{x.button}</Button>{/if}
                    </div>
                  {:else}
                    <a href={x.href} class="flex min-h-14 items-center gap-3 px-3 py-2.5 text-inherit no-underline active:bg-muted/40">
                      <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">{x.title}</span><span class="block truncate text-[13px] text-muted-foreground">{x.detail}</span></span>
                      <span class="text-muted-foreground">›</span>
                    </a>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
          {#if today.checkins.length}
            <p class={label}>Check-ins · {today.checkins.length}</p>
            <ul class="divide-y divide-border">
              {#each today.checkins as x (x.item.clientUserId + x.item.id)}
                <li class="flex min-h-14 items-center gap-3 px-3 py-2.5">
                  <a href="/clients/{x.item.clientUserId}" class="min-w-0 flex-1 text-inherit no-underline"><span class="block text-[15px] font-medium">{x.name}</span><span class="block text-[13px] text-muted-foreground">{x.line}</span></a>
                  <Button size="sm" variant="outline" class="h-9" onclick={() => (looking = x)}>Look</Button>
                </li>
              {/each}
            </ul>
          {/if}
          {#each [{ label: "Decide", list: "decide" as const }, { label: "Good to know", list: "known" as const }] as g (g.list)}
            {#if today[g.list].length}
              <p class={label}>{g.label}</p>
              <ul class="divide-y divide-border">
                {#each today[g.list] as x (x.key)}
                  <li class="flex min-h-14 items-center gap-3 px-3 py-2.5">
                    <span class="min-w-0 flex-1"><span class="block text-[15px]">{x.title}</span><span class="block truncate text-[13px] text-muted-foreground">{x.detail}</span></span>
                    {#if x.onTap}<Button size="sm" class="h-9" onclick={() => { const tap = x.onTap!; today = today ? { ...today, [g.list]: today[g.list].filter((d) => d.key !== x.key) } : today; void tap(); }}>{x.button}</Button>
                    {:else if x.web}<Button size="sm" variant="outline" class="h-9" href={x.href} target="_blank" rel="noopener">{x.button}</Button>
                    {:else}<Button size="sm" class="h-9" href={x.href}>{x.button}</Button>{/if}
                  </li>
                {/each}
              </ul>
            {/if}
          {/each}
        </section>
      {/if}

      {#if clientRequests.length > 0}
        <p class={label}>Requests · {clientRequests.length}</p>
        <ul class="divide-y divide-border border-b border-border">
          {#each clientRequests as q (q.relationshipId)}
            {@const who = q.client.displayName || q.client.username}
            <!-- Z8: a request opens as a conversation with their answers and Offer / Waiting list / Not a fit. -->
            <li>
              <a href="/messages/request/{q.relationshipId}?name={encodeURIComponent(who)}" class="flex min-h-14 items-center justify-between gap-2 px-3 py-2.5 text-sm text-inherit no-underline hover:bg-muted/40">
                <span class="min-w-0"><span class="font-medium">{who}</span><span class="block text-xs text-muted-foreground">{q.stage === "waiting" ? "On your waiting list" : `Asked you to coach them · ${requestLine(q.stage ?? "asked", q.offer ?? null, Date.now())}`}{q.linkName ? ` · ${q.linkName}` : ""}</span></span>
                <span class="text-muted-foreground">›</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}

      {#if clients.length === 0 && clientRequests.length === 0}
        <!-- A coach's first day (design canvas C2): invite the first client. -->
        <div class="mx-3 mt-3 flex flex-col gap-2.5 rounded-[14px] bg-primary p-4 text-primary-foreground">
          <span class="text-base font-bold">Invite your first client</span>
          <span class="text-sm opacity-80">Share your link or show your QR code. They choose what you can see, and you accept them here.</span>
          <button type="button" class="h-11 rounded-lg bg-primary-foreground text-sm font-semibold text-primary" onclick={() => (inviting = true)}>Invite a client</button>
        </div>
      {:else if clients.length}
        <p class={label}>Clients · {clients.length}</p>
        <ul class="divide-y divide-border" data-guide="phone-clients-list">
          {#each clients as c (c.relationshipId)}
            {@const r = today?.roster.find((x) => x.relationshipId === c.relationshipId)}
            {@const line = r ? clientLine(r, today?.programs.find((p) => p.clientId === c.client.id)?.program ?? null) : ""}
            <li class="flex items-center">
              <button type="button" class="flex-1 min-w-0 px-3 py-3 text-left hover:bg-muted/40"
                onclick={() => void goto(`/clients/${c.client.id}`)}>
                <span class="text-sm font-medium">{c.client.displayName || c.client.username}</span>
                <p class="text-xs text-muted-foreground mt-0.5 truncate">{line || `@${c.client.username}`}</p>
              </button>
              <span class="text-muted-foreground text-sm pr-3">›</span>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="flex flex-col gap-2 px-3 pt-4 pb-24">
        <p class="text-[13px] text-muted-foreground">Programs, meal plans, forms and payments are on the web.</p>
        <Button variant="outline" class="h-11" href={WEB_URL} target="_blank" rel="noopener">Sign in on a computer</Button>
      </div>

      {#if clients.length || clientRequests.length}
        <div class="sticky bottom-0 mt-auto border-t border-border bg-background px-3 pb-3 pt-2.5">
          <Button class="h-12 w-full text-[15px]" onclick={() => (inviting = true)}><UserPlus class="size-[18px]" aria-hidden="true" />Invite a client</Button>
        </div>
      {/if}
    {/if}
  </div>
</div>

{#if inviting}<InviteSheet onclose={() => (inviting = false)} />{/if}
<CheckinQuickSheet row={looking} webUrl={WEB_URL} onclose={() => (looking = null)} ondone={() => { looking = null; void loadCoachToday(WEB_URL).then((x) => (today = x)); }} />
