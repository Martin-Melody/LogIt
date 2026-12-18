<script lang="ts">
  import { inView } from "$lib/features/coaching/coachingData";
  import { canCoach, coachTrial } from "$lib/workspace";
  import "./layout.css";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { apiClient } from "@logit/core/api/client";
  import { coachApi } from "@logit/core/api/coachApi";
  import { Spinner } from "$lib/components/ui/spinner";
  import { viewingClient } from "$lib/viewingClient.svelte";
  import { ModeWatcher } from "mode-watcher";
  import { Toaster } from "$lib/components/ui/sonner";
  import * as Sidebar from "$lib/components/ui/sidebar";
  import AppSidebar from "$lib/components/app-sidebar.svelte";
  import { isCoachingPath } from "$lib/workspace";
  import { coachBadges } from "$lib/features/coaching/badges.svelte";
  import { socialBadge, dmBadge } from "$lib/features/social/socialData.svelte";
  import GuideLayer from "$lib/features/guide/GuideLayer.svelte";
  import GuidePanel from "$lib/features/guide/GuidePanel.svelte";
  import StudioModeDialog from "$lib/features/guide/StudioModeDialog.svelte";
  import StudioFinishDialog from "$lib/features/guide/StudioFinishDialog.svelte";
  import StudioOnDialog from "$lib/features/guide/StudioOnDialog.svelte";
  import AwayDialog from "$lib/features/coaching/AwayDialog.svelte";
  import SandboxBanner from "$lib/features/guide/SandboxBanner.svelte";
  import StudioNeeded from "$lib/features/onboarding/StudioNeeded.svelte";
  import StudioEnded from "$lib/features/onboarding/StudioEnded.svelte";
  import { guide, walkthroughsFor } from "$lib/features/guide/guide.svelte";
  import { onSampleActivity, sandbox } from "$lib/features/guide/sandbox.svelte";
  import { adminState } from "$lib/features/admin/adminState.svelte";
  import CommandLayer from "$lib/features/commands/CommandLayer.svelte";

  let { children } = $props();

  // The page title in the slim top bar (phones and the collapsed sidebar).
  const PAGE_TITLES: Record<string, string> = {
    "/": "Overview",
    "/sessions": "Sessions",
    "/progress": "Progress",
    "/nutrition": "Nutrition",
    "/plan": "Plan",
    "/library": "Library",
    "/coaching/library": "Exercises",
    "/coaching/nutrition": "Nutrition",
    "/coaching/plugins": "Plugins",
    "/habits": "Habits & goals",
    "/social": "Social",
    "/social/messages": "Messages",
    "/plugins": "Plugins",
    "/coaching": "Today",
    "/coaching/programs": "Programs",
    "/coaching/checkins": "Check-ins",
    "/coaching/links": "Invite links",
    "/clients": "Clients",
    "/messages": "Messages",
    "/my-coach": "My coach",
    "/account": "Account",
    "/exercises": "Exercise",
    "/admin": "Admin",
    "/admin/people": "People",
    "/admin/invites": "Invites",
    "/admin/reports": "Reports",
    "/admin/plugins": "Plugin reviews",
    "/admin/server": "Server",
    "/admin/subscriptions": "Subscriptions",
    "/admin/growth": "Growth",
    "/admin/diagnostics": "Diagnostics",
    "/admin/discover": "Discover tests",
  };
  const pageTitle = $derived.by(() => {
    const p = page.url.pathname;
    const key = Object.keys(PAGE_TITLES)
      .sort((a, b) => b.length - a.length)
      .find((k) => (k === "/" ? p === "/" : p.startsWith(k)));
    return key ? PAGE_TITLES[key] : "LogIt";
  });

  let ready = $state(false);

  const isLogin = $derived(
    page.url.pathname.startsWith("/login") ||
    page.url.pathname.startsWith("/forgot-password") ||
    page.url.pathname.startsWith("/reset-password"),
  );
  const isUpgrade = $derived(page.url.pathname.startsWith("/upgrade"));
  // An invite link from a coach: anyone can open it, signed in or not (it has its own sign-up),
  // and any account can use it (a Free account can be coached). The "update your card" link
  // from a failed-payment email opens signed out too. Both are pages of their own, no sidebar.
  // Invite links and asking from a profile: their own pages, signed in or not.
  const isInviteLink = $derived(page.url.pathname.startsWith("/c/") || page.url.pathname.startsWith("/ask/") || page.url.pathname.startsWith("/take/") || page.url.pathname === "/stop-emails");
  const isPayFix = $derived(page.url.pathname.startsWith("/pay/fix/"));
  // A Free account on the hosted server can still reach these: the "plans are in the app"
  // page, and Account (password, deleting the account, which the store listing promises can
  // be done on the web).
  const isFreeAccount = $derived(page.url.pathname.startsWith("/account"));

  // apiClient holds plain (non-reactive) fields, not Svelte state — so these must be tied to
  // a value Svelte DOES track to get recomputed at all. page.url.pathname changes on every
  // login/logout navigation in this app, so reading it here (even unused) is what forces a
  // fresh read of apiClient's auth state each time it actually changes.
  const isStudio = $derived.by(() => {
    void page.url.pathname;
    return canCoach();
  });
  // Self-hosted deployments don't do billing — every local account gets full access
  // regardless of the `Free` tier the DB defaults to there. `isSelfHosted()` reflects what
  // the connected server itself declared at login, not a client-local guess.
  const isBlockedFreeTier = $derived.by(() => {
    void page.url.pathname;
    return !apiClient.isSelfHosted() && apiClient.getUser()?.tier === "Free";
  });
  // Social (feed, messages, groups and their posts) is open to every account on the web (Martin,
  // 25 Nov: anyone can read, any account can take part); the training dashboard stays Pro.
  // Being coached is free too (Studio is for the coach): My coach holds your requests and their
  // conversations, which the "a coach replied" email opens (canvas R7).
  const isSocialPath = $derived(
    page.url.pathname.startsWith("/social") || page.url.pathname.startsWith("/groups") || page.url.pathname.startsWith("/my-coach"),
  );
  // J15: the page that starts trying coaching is open to every plan.
  const isTryCoaching = $derived(page.url.pathname.startsWith("/try-coaching"));
  // About Studio (mock-up E3): open to every plan, like trying coaching.
  const isStudioPage = $derived(page.url.pathname.startsWith("/studio"));
  // A Free account trying coaching with sample clients gets the Coaching workspace (W3);
  // its own training dashboard still needs Pro, so "Me" lands on /upgrade.
  const isTrialCoaching = $derived.by(() => {
    void page.url.pathname;
    return isBlockedFreeTier && coachTrial() && isCoachingPath(page.url.pathname, page.url.searchParams);
  });
  // Trying coaching below Studio on any plan (Pro too): invite links and payments say Studio.
  const isTrialCoachingAnyTier = $derived.by(() => {
    void page.url.pathname;
    return coachTrial();
  });
  // P9 (coach who stops): below Studio with real clients still attached, the server closes the
  // coaching pages (403). Asked once; the page shows why instead of a raw error.
  let studioEnded = $state(false);
  $effect(() => {
    // Not known to be Studio yet (the user loads after the first render): the server's answer decides. Only
    // once the session is loaded: before it, this went out with no token, a 401 on every reload (21.33).
    if (!ready) return;
    if (apiClient.getUser()?.tier === "Studio" || apiClient.isSelfHosted() || !isCoachingPath(page.url.pathname, page.url.searchParams)) return;
    void coachApi.getRoster().then(() => (studioEnded = false), (e) => (studioEnded = e instanceof Error && /requires a Studio/i.test(e.message)));
  });
  // The admin console: open to any signed-in account whatever its plan; the server decides
  // who is an admin, and the page says "not found" to everyone else.
  const isAdminPath = $derived(page.url.pathname === "/admin" || page.url.pathname.startsWith("/admin/"));
  // "What brings you here?" right after signing up on the web (W2).
  const isWelcome = $derived(page.url.pathname.startsWith("/welcome"));

  async function guardRoute() {
    if (!apiClient.isAuthenticated()) {
      // Taking a spot is your own offer: sign in first, then back to it.
      if ((isInviteLink && !page.url.pathname.startsWith("/take/")) || isPayFix) return;
      // Come back to where you were going after signing in: an invite link, or a docs page's
      // "Show me in the app" (/?guide=<chapter>), or any other page.
      const here = page.url.pathname + page.url.search;
      if (!isLogin) await goto(here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`);
      return;
    }
    if (isBlockedFreeTier) {
      if (!isUpgrade && !isFreeAccount && !isInviteLink && !isPayFix && !isWelcome && !isTrialCoaching && !isAdminPath && !isSocialPath && !isTryCoaching && !isStudioPage) {
        // An admin on a Free account runs the server from here: the console, not the upgrade page (bug hunt 11.1).
        await adminState.refresh();
        await goto(adminState.isAdmin ? "/admin" : "/upgrade");
      }
      return;
    }
    if (isUpgrade) await goto("/");
  }

  onMount(async () => {
    await apiClient.forgetPickedServer();
    await apiClient.init();
    // Opened from the phone, signed in as the phone's account (a paid offer: 21.61).
    await apiClient.handoffFromUrl();
    // Reconcile the cached identity (who you are, tier, onboarding) against the server
    // before the guard below runs. The cache only updates on login, so it's stale right
    // after a Stripe checkout, and can even belong to a different account after a
    // cross-tab login on this origin — reconciling first makes the UI and the token agree.
    await apiClient.reconcileSession();
    // A Free or Pro account may be trying coaching with sample clients: know that before the guard.
    if (apiClient.isAuthenticated() && apiClient.getUser()?.tier !== "Studio" && !apiClient.isSelfHosted()) {
      await sandbox.refresh();
    }
    ready = true;
    await guardRoute();
    if (apiClient.isAuthenticated() && (!isBlockedFreeTier || coachTrial())) {
      try {
        viewingClient.setClients(inView(await coachApi.listClients()));
      } catch {
        // Not fatal — the switcher just won't show. /clients surfaces the real error.
      }
    }
  });
  // Practice view switched: the client picker lists the other set of clients.
  onMount(() => onSampleActivity(() => {
    if (apiClient.isAuthenticated() && canCoach()) {
      coachApi.listClients().then((l) => viewingClient.setClients(inView(l))).catch(() => {});
    }
  }));

  $effect(() => {
    // Re-run on every navigation, not just once at mount — apiClient's auth state isn't
    // tracked by Svelte, so page.url.pathname (which always changes on login/logout in this
    // app) is what actually triggers this guard to re-check after those transitions.
    void page.url.pathname;
    if (ready) void guardRoute();
    if (ready && apiClient.isAuthenticated() && (!isBlockedFreeTier || isTrialCoaching)) {
      void coachBadges.refresh(isStudio);
      // Once per signed-in account (load() ignores repeat calls for the same account).
      if (page.url.searchParams.has("guide")) void guide.startFromLink(page.url);
      else void guide.load();
      if ((isStudio || apiClient.isSelfHosted()) && !sandbox.loaded) void sandbox.refresh();
      void socialBadge.refresh();
      void dmBadge.refresh();
    }
    // Once per signed-in account: is it an admin, or may it claim admin?
    const userId = apiClient.isAuthenticated() ? apiClient.getUser()?.id ?? null : null;
    if (ready && userId !== adminCheckedFor) {
      adminCheckedFor = userId;
      if (userId) void adminState.refresh();
      else adminState.reset();
    }
  });
  let adminCheckedFor: string | null = null;

  const walkthroughs = $derived.by(() => {
    void page.url.pathname;
    return walkthroughsFor(apiClient.getUser()?.tier, apiClient.isSelfHosted());
  });

  function logout() {
    void apiClient.logout().then(() => goto("/login"));
  }
</script>

<ModeWatcher />
<Toaster />

{#if !ready}
  <div class="flex items-center justify-center min-h-screen">
    <Spinner class="size-6 text-muted-foreground" />
  </div>
{:else if isLogin}
  {@render children?.()}
{:else if (isUpgrade || isWelcome) && apiClient.isAuthenticated()}
  {@render children?.()}
{:else if isInviteLink || isPayFix}
  <div class="min-h-svh bg-background">{@render children?.()}</div>
{:else if (isFreeAccount || isStudioPage) && isBlockedFreeTier && apiClient.isAuthenticated()}
  <div class="p-4">
    <div class="mx-auto mb-3 max-w-xl">
      <a href="/upgrade" class="text-sm text-muted-foreground hover:text-foreground">← Back</a>
    </div>
    {@render children?.()}
  </div>
{:else if apiClient.isAuthenticated() && (!isBlockedFreeTier || isTrialCoaching || isAdminPath || isSocialPath)}
  <Sidebar.Provider>
    <AppSidebar
      {isStudio}
      userName={apiClient.getUser()?.displayName ?? apiClient.getUser()?.username ?? "Account"}
      userAvatar={apiClient.getUser()?.avatarUrl ?? null}
      tier={apiClient.getUser()?.tier ?? "Free"}
      onLogout={logout}
    />
    <Sidebar.Inset class="min-h-svh min-w-0">
      <header class="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3 md:hidden">
        <Sidebar.Trigger class="-ml-1" />
        <span class="text-sm font-medium">{pageTitle}</span>
      </header>
      {#if isCoachingPath(page.url.pathname, page.url.searchParams)}<SandboxBanner />{/if}
      {#if viewingClient.current && !isCoachingPath(page.url.pathname, page.url.searchParams)}
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary px-4 py-2 text-sm text-primary-foreground sm:px-8">
          <span>Viewing <strong>{viewingClient.current.client.displayName || viewingClient.current.client.username}</strong>'s training</span>
          <!-- Back to their page on Clients, not your own version of this one (round 30, Pat). -->
          <button type="button" class="font-semibold underline underline-offset-4" onclick={() => { const id = viewingClient.current!.client.id; viewingClient.set(null); void goto(`/clients/${id}?tab=training`); }}>Back to {viewingClient.current.client.displayName?.split(" ")[0] || viewingClient.current.client.username}'s page</button>
        </div>
      {/if}
      <main class="flex-1 px-4 py-6 sm:px-8 sm:py-7">
        <div class="mx-auto w-full {isAdminPath ? 'max-w-[1280px]' : 'max-w-[1120px]'}">
          {#if studioEnded && isCoachingPath(page.url.pathname, page.url.searchParams)}
            <StudioEnded />
          {:else if isTrialCoachingAnyTier && page.url.pathname.startsWith("/coaching/links")}
            <StudioNeeded what="links" />
          {:else if isTrialCoachingAnyTier && page.url.pathname.startsWith("/coaching/payments")}
            <StudioNeeded what="payments" />
          {:else}
            {@render children?.()}
          {/if}
        </div>
      </main>
    </Sidebar.Inset>
  </Sidebar.Provider>
  <CommandLayer coach={isStudio} />
  <GuidePanel {walkthroughs} />
  <GuideLayer />
  <StudioModeDialog />
  <StudioFinishDialog />
  <StudioOnDialog />
  {#if isStudio}<AwayDialog />{/if}
{/if}
