<script lang="ts">
  import { page } from "$app/state";
  import { keyboard } from "$lib/stores/keybaord.store";
  import { overlayOpen } from "$lib/stores/overlay.store";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { authStore } from "$lib/api/authStore.svelte";
  import { Dumbbell, MoreHorizontal } from "lucide-svelte";
  import { navConfig, NAV_ITEM_DEFS } from "$lib/stores/navConfig.store";
  import { barSlots } from "$lib/features/navigation/tabSwipe";
  import { unreadNotifications } from "$lib/stores/notifications.store";
  import MoreSheet from "./MoreSheet.svelte";

  let showMore = $state(false);

  const hasSession = $derived(!!$currentSession);
  // Hidden on the plan screen (a step with its own Start bar) and on the workout screen, whose
  // own bottom bar (Add to workout, music, rest) stands in for it; minimise goes back. Hidden in
  // a chat too, as on Instagram: the message box is the bottom bar there (Start covered it).
  const inChat = $derived(/^\/messages\/(chat|(?!requests$)[^/]+)$/.test(page.url.pathname) || page.url.pathname.startsWith("/social/forum/"));
  const hidden = $derived(
    $keyboard.visible || $overlayOpen || inChat || page.url.pathname.startsWith("/session/plan") || (page.url.pathname.startsWith("/session/current") && hasSession),
  );
  const onWorkout = $derived(page.url.pathname.startsWith("/session/current"));

  // One entry per bar slot (positional, so nothing shifts sideways). Signed out, an item
  // that needs an account is stood in for by one from More; see barSlots.
  const visibleBar = $derived(
    barSlots($navConfig, NAV_ITEM_DEFS, authStore.ready ? authStore.isAuthenticated : null),
  );

  function isActive(href: string) {
    if (href === "/") return page.url.pathname === "/";
    return page.url.pathname === href || page.url.pathname.startsWith(href + "/");
  }
</script>

{#snippet barItem(item: NonNullable<(typeof visibleBar)[number]>)}
  <a
    href={item.href}
    data-guide={item.guideMark}
    aria-current={isActive(item.href) ? "page" : undefined}
    class="relative flex min-w-[52px] flex-col items-center gap-0.5 py-2 text-[11px] transition-colors
      {isActive(item.href) ? 'text-primary' : 'text-muted-foreground'}"
  >
    <item.icon size={22} strokeWidth={isActive(item.href) ? 2.5 : 2} />
    {#if item.id === "social" && $unreadNotifications > 0}
      <span class="absolute top-1 right-2 h-2 w-2 rounded-full bg-destructive border border-background"></span>
    {/if}
    <span>{item.label}</span>
  </a>
{/snippet}

{#if !hidden}
  <!-- Five fixed slots, so Start stays centred even when a slot is empty (an item
       that needs an account while signed out, or a bar customised to fewer items). -->
  <nav class="grid grid-cols-5 items-end justify-items-center border-t border-border px-2 pt-0.5 pb-2" aria-label="Main navigation">

    <!-- Left bar slots (indices 0 and 1) -->
    {#each [0, 1] as i (i)}
      {@const item = visibleBar[i]}
      {#if item}
        {@render barItem(item)}
      {:else}
        <span aria-hidden="true"></span>
      {/if}
    {/each}

    <!-- FAB: Start / Resume session (fixed center) -->
    <a
      href="/session/current"
      aria-label={hasSession ? "Resume session" : "Start session"}
      aria-current={onWorkout ? "page" : undefined}
      class="relative flex -mt-4 flex-col items-center px-1 text-[11px]"
    >
      <div class="relative">
        {#if hasSession}
          <span class="absolute inset-0 rounded-full bg-primary opacity-20 animate-ping"></span>
          <span class="absolute -top-0.5 -right-0.5 z-10 h-3 w-3 rounded-full border-2 border-background bg-success"></span>
        {/if}
        <div class="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
          <Dumbbell size={22} strokeWidth={2} />
        </div>
      </div>
      <span class="mt-1 {onWorkout ? 'text-primary font-medium' : 'text-muted-foreground'}">{hasSession ? (onWorkout ? "Workout" : "Resume") : "Start"}</span>
    </a>

    <!-- Right bar slot (index 2) -->
    {#if visibleBar[2]}
      {@render barItem(visibleBar[2])}
    {:else}
      <span aria-hidden="true"></span>
    {/if}

    <!-- More (fixed rightmost) -->
    <button
      type="button"
      data-guide="nav-more"
      aria-haspopup="dialog"
      aria-expanded={showMore}
      class="flex min-w-[52px] flex-col items-center gap-0.5 py-2 text-[11px] transition-colors
        {showMore ? 'text-primary' : 'text-muted-foreground'}"
      onclick={() => (showMore = true)}
    >
      <MoreHorizontal size={22} strokeWidth={showMore ? 2.5 : 2} />
      <span>More</span>
    </button>

  </nav>

  <MoreSheet open={showMore} onclose={() => (showMore = false)} />
{/if}
