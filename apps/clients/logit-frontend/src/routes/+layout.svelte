<script lang="ts">
  import { afterNavigate as afterNav } from "$app/navigation";
  import { noteHistoryIndex } from "$lib/navigation";
  // The app scrolls inside <main>, which SvelteKit doesn't reset: a page opened forward started where the last
  // one was scrolled to (bug hunt 21.42). Back keeps its place; a #link scrolls to its target.
  let mainEl = $state<HTMLElement | null>(null);
  afterNav(({ type, to }) => {
    noteHistoryIndex();
    if (type !== "popstate" && !to?.url.hash && mainEl) mainEl.scrollTop = 0;
    // Back pressed while the page cross-fade was starting: SvelteKit 2 still draws the page being left,
    // under the address Back went to (21.89). Draw the page the address says.
    if (to && location.pathname + location.search !== to.url.pathname + to.url.search)
      void goto(location.href, { replaceState: true });
  });
  import { sendBoardWeekOnce } from "$lib/features/groups/boardSync";
  import CheerPill from "$lib/components/social/CheerPill.svelte";
  import InviteFriendSheet from "$lib/components/social/InviteFriendSheet.svelte";
  import { holdInvite, inviteSheet, takeHeldInvite } from "$lib/features/friends/invite.svelte";
  import StoryViewer from "$lib/components/social/StoryViewer.svelte";
  import AddStorySheet from "$lib/components/social/AddStorySheet.svelte";
  import ShareCardSheet from "$lib/components/social/ShareCardSheet.svelte";
  import { stories } from "$lib/features/friends/stories.svelte";
  import "./layout.css";
  import favicon from "$lib/assets/favicon.png";
  import BottomNav from "$lib/components/navigation/BottomNav/BottomNav.svelte";
  import WorkoutPill from "$lib/features/session/ui/WorkoutPill.svelte";
  import AppHeader from "$lib/components/navigation/AppHeader/AppHeader.svelte";
  import { Spinner } from "$lib/components/ui/spinner/index.js";
  import { Toaster } from "$lib/components/ui/sonner/index";
  import PhotoChooserHost from "$lib/features/photos/PhotoChooserHost.svelte";
  import { onMount } from "svelte";
  import { showQueuedToast } from "$lib/platform/toastNext";
  import { page } from "$app/state";
  import { appInit } from "$lib/platform/appInit";
  import { appReady, appInitError, needsAccountAuth } from "$lib/stores/appReady.store";
  import { onboarding } from "$lib/stores/onboarding.store";
  import { goto, onNavigate } from "$app/navigation";
  import { ModeWatcher } from "mode-watcher";
  import { bottomNavHeight } from "$lib/stores/bottomNav.store";
  import { navConfig, NAV_ITEM_DEFS } from "$lib/stores/navConfig.store";
  import { authStore } from "$lib/api/authStore.svelte";
  import { overlayOpen } from "$lib/stores/overlay.store";
  import { tabHrefs, neighbourTab, tabDirection, tabSwipe } from "$lib/features/navigation/tabSwipe";
  import { launchRedirect, isAccountScreen } from "$lib/platform/launchRedirect";
  import { announcements } from "$lib/platform/announce.svelte";
  import { pageTitle } from "$lib/platform/pageTitle";

  let { children } = $props();

  let footerHeight = $state(0);
  $effect(() => bottomNavHeight.set(footerHeight));

  // Bottom-nav pages in bar order (Start in the middle), for swiping and slide direction.
  const tabs = $derived(tabHrefs($navConfig, NAV_ITEM_DEFS, authStore.ready ? authStore.isAuthenticated : null));
  const swipeOn = $derived($navConfig.swipe !== false);

  const swipeParams = $derived({
    target: (step: 1 | -1) =>
      swipeOn && !$overlayOpen ? neighbourTab(tabs, page.url.pathname, step) : null,
    onSwipe: (href: string) => void goto(href),
  });

  const isOnboarding = $derived(isAccountScreen(page.url.pathname));

  $effect(() => {
    const to = launchRedirect({
      ready: $appReady,
      onboardingCompleted: $onboarding.completed,
      needsAccountAuth: $needsAccountAuth,
      path: page.url.pathname,
    });
    // A friend's invite opened before there's an account: keep it for after onboarding.
    const invite = page.url.pathname === "/social/invite" ? page.url.searchParams.get("c") : null;
    if (to && invite) holdInvite(invite);
    if (to) void goto(to);
    else if ($appReady && $onboarding.completed && authStore.isAuthenticated && !isOnboarding) {
      sendBoardWeekOnce();
      const held = takeHeldInvite();
      if (held && page.url.pathname !== "/social/invite") void goto(held);
    }
  });

  // A Studio coach gets Coaching on the bar, once (canvas row 1).
  $effect(() => {
    if (authStore.user?.tier === "Studio") navConfig.promoteCoaching();
  });

  onMount(async () => {
    // The drag-and-drop library's (empty) live region for reordering: name it so it isn't a mystery "alert".
    const nameDnd = () => document.getElementById("dnd-action-aria-alert")?.setAttribute("aria-label", "Reordering");
    const dndSeen = new MutationObserver(() => document.getElementById("dnd-action-aria-alert") && (nameDnd(), dndSeen.disconnect()));
    nameDnd();
    dndSeen.observe(document.body, { childList: true });
    void appInit();
    showQueuedToast();

    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      // Rest alerts and workout reminders open the workout; others say where (a check-in reminder: Check-ins).
      await LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
        const href = a.notification.extra?.href;
        void goto(typeof href === "string" && href.startsWith("/") ? href : "/session/current");
      });
    } catch {
      // Not available on web
    }
  });

  onNavigate((navigation) => {
    if (!document.startViewTransition) return;
    // Not under the splash (app.html): the first redirect runs while Android's splash still covers the
    // page, so the browser snapshots a blank page and shows that over everything, splash included.
    if (document.getElementById("splash")) return;
    // Same page, only the query changed (Feed's Following/Discover/Forum): no cross-fade,
    // or the whole screen, header and avatars included, flickers on every tab tap.
    if (navigation.from && navigation.to && navigation.from.url.pathname === navigation.to.url.pathname) return;

    // Between two bar pages the page slides the way the bar goes; anything else cross-fades.
    const dir =
      navigation.from && navigation.to
        ? tabDirection(tabs, navigation.from.url.pathname, navigation.to.url.pathname)
        : null;
    if (dir) document.documentElement.dataset.navDir = dir;
    else delete document.documentElement.dataset.navDir;

    // The page is its own transition layer only while it animates (layout.css): named all the
    // time, it trapped every sheet and dialog opened from a page under the bottom bar.
    document.documentElement.dataset.pageTransition = "";
    return new Promise<void>((resolve) => {
      const t = document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
      // The browser gives up on a slow page change ("timeout in DOM update"): no animation, nothing broke.
      // Its promises reject then; unheld, that was reported as a crash (J9, a busy machine).
      t.ready.catch(() => {});
      t.updateCallbackDone.catch(() => {});
      void t.finished.catch(() => {}).finally(() => delete document.documentElement.dataset.pageTransition);
    });
  });
</script>

<svelte:head>
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1, viewport-fit=cover"
  />
  <link rel="icon" href={favicon} />
  <title>{pageTitle(page.route.id)}</title>
</svelte:head>

<!-- What a screen reader can't see happen (announce() in platform/announce.svelte.ts). -->
<div class="sr-only" aria-live="polite" aria-relevant="additions" aria-atomic="false">
  {#each announcements.lines as line (line.id)}<p>{line.text}</p>{/each}
</div>

{#if $appInitError}
  <div class="flex h-screen w-screen flex-col items-center justify-center gap-4 px-6 text-center">
    <p class="text-sm font-semibold text-destructive">Failed to start</p>
    <p class="text-xs text-muted-foreground max-w-xs">{$appInitError}</p>
    <p class="text-xs text-muted-foreground">Try closing and reopening the app. If this keeps happening, reinstall it.</p>
  </div>
{:else if $appReady}
  {#if isOnboarding}
    {@render children()}
  {:else}
    <div class="flex h-screen flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground">
      <AppHeader />

      <main
        bind:this={mainEl}
        class="flex-1 overflow-y-auto overscroll-contain"
        use:tabSwipe={swipeParams}
      >
        {@render children()}
      </main>

      <footer
        class="relative z-30 bg-background pb-[env(safe-area-inset-bottom)]"
        bind:offsetHeight={footerHeight}
      >
        <WorkoutPill />
        <BottomNav />
      </footer>
    </div>
  {/if}
{:else}
  <div class="flex h-screen w-screen items-center justify-center">
    <Spinner />
  </div>
{/if}

<Toaster position="top-center" richColors mobileOffset={{ bottom: "calc(112px + env(safe-area-inset-bottom))" }} />
<PhotoChooserHost />
<CheerPill />
{#if inviteSheet.open}<InviteFriendSheet onclose={() => (inviteSheet.open = false)} />{/if}
{#if stories.watching !== null}<StoryViewer training={stories.training} onclose={() => (stories.watching = null)} />{/if}
{#if stories.picking}
  <ShareCardSheet title="Add to your story" onclose={() => (stories.picking = false)}
    onpick={(card) => { stories.picking = false; stories.adding = { cards: [{ label: "", ...card }], fromWorkout: false }; }}
    onphoto={(photo) => { stories.picking = false; stories.adding = { cards: [], fromWorkout: false, photo }; }} />
{/if}
{#if stories.adding}<AddStorySheet cards={stories.adding.cards} fromWorkout={stories.adding.fromWorkout} photo={stories.adding.photo} onclose={() => (stories.adding = null)} />{/if}
<ModeWatcher defaultMode="system" modeStorageKey="logit:mode" />
