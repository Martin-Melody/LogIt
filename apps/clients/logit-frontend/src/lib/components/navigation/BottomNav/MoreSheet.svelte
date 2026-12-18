<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { authStore } from "$lib/api/authStore.svelte";
  import { navConfig, NAV_ITEM_DEFS, canCoach, hasCoach } from "$lib/stores/navConfig.store";
  import { barSlots } from "$lib/features/navigation/tabSwipe";
  import { fade } from "svelte/transition";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";

  const { open, onclose }: { open: boolean; onclose: () => void } = $props();

  // Leaves out whatever is standing in on the bar (signed out), so it isn't listed twice.
  const onBar = $derived(
    new Set(
      barSlots($navConfig, NAV_ITEM_DEFS, authStore.ready ? authStore.isAuthenticated : null)
        .map((d) => d?.id),
    ),
  );
  const items = $derived(
    $navConfig.more
      .map((id) => NAV_ITEM_DEFS.find((d) => d.id === id))
      .filter((d): d is NonNullable<typeof d> =>
        !!d && (!d.authRequired || authStore.isAuthenticated) && (!d.coachOnly || canCoach()) && (!d.coachedOnly || hasCoach()) && !onBar.has(d.id)
      )
  );

  function navigate(href: string) {
    onclose();
    void goto(href);
  }

  function isActive(href: string) {
    return page.url.pathname === href || page.url.pathname.startsWith(href + "/");
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-40 bg-black/40"
    role="presentation"
    onclick={onclose}
    transition:fade={{ duration: 150 }}
  ></div>

  <div
    class="fixed inset-x-0 bottom-0 z-50 rounded-t-xl border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    aria-label="More" use:sheetDrag={{ onDismiss: onclose }} use:backDismiss={onclose}
    transition:sheetUp
  >
    <!-- Handle -->
    <div class="flex justify-center pt-2.5 pb-1">
      <div data-sheet-bar class="h-1 w-10 rounded-full bg-muted-foreground/20"></div>
    </div>

    <p class="px-4 pt-1 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      More
    </p>

    <div class="grid grid-cols-3 gap-px px-3 pb-5">
      {#each items as { href, icon: Icon, label }}
        <button
          type="button"
          class="flex flex-col items-center gap-2 rounded-lg px-2 py-4 transition-colors hover:bg-muted/50 {isActive(href) ? 'text-primary' : 'text-foreground'}"
          onclick={() => navigate(href)}
        >
          <Icon size={24} strokeWidth={isActive(href) ? 2.5 : 1.75} />
          <span class="text-xs {isActive(href) ? 'text-primary' : 'text-muted-foreground'}">{label}</span>
        </button>
      {/each}
    </div>
  </div>
{/if}
