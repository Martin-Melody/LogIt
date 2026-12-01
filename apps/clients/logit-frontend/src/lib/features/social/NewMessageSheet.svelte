<!-- New message (mock-up B2, approved 2026-12-01): the pen on Messages, as on Instagram. Liam (agent
     round 24) found no way to start a chat from Messages, and New group only behind an unlabelled icon. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import { ChevronRight, Search, Users } from "lucide-svelte";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";
  import { openOverlay, closeOverlay } from "$lib/stores/overlay.store";
  import { socialApi } from "@logit/core/api/socialApi";
  import { authStore } from "$lib/api/authStore.svelte";

  const { onclose, onnewgroup }: { onclose: () => void; onnewgroup: () => void } = $props();

  type Person = { username: string; displayName: string; avatarUrl: string | null };
  let query = $state("");
  let following = $state<Person[] | null>(null);
  let found = $state<Person[] | null>(null);
  let input = $state<HTMLInputElement | null>(null);

  onMount(() => {
    openOverlay();
    const me = authStore.user?.username;
    if (me) void socialApi.getFollowing(me).then((p) => (following = p), () => (following = []));
    else following = [];
    return () => closeOverlay();
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const q = query.trim();
    clearTimeout(timer);
    if (q.length < 2) { found = null; return; }
    timer = setTimeout(() => void socialApi.searchUsers(q).then((r) => (found = r), () => (found = [])), 250);
  });

  const shown = $derived(found ?? following ?? []);
  const first = (n: string) => (n.trim()[0] ?? "?").toUpperCase();
  function open(p: Person) {
    onclose();
    void goto(`/messages/chat?u=${encodeURIComponent(p.username)}`);
  }
</script>

<button type="button" class="fixed inset-0 z-40 bg-black/40" onclick={onclose} aria-label="Close" transition:fade={{ duration: 150 }}></button>
<div
  class="fixed bottom-0 left-0 right-0 z-50 mx-auto flex h-[80dvh] max-w-[500px] flex-col gap-3 rounded-t-2xl border-t border-border bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2.5"
  role="dialog"
  aria-modal="true"
  aria-label="New message"
  use:sheetDrag={{ onDismiss: onclose }}
  use:backDismiss={onclose}
  transition:sheetUp
>
  <div class="mx-auto h-1 w-9 shrink-0 rounded-full bg-muted-foreground/30"></div>
  <h2 class="text-[17px] font-semibold">New message</h2>
  <label class="flex h-11 shrink-0 items-center gap-2 rounded-[10px] border border-input bg-background px-3">
    <Search class="size-4 text-muted-foreground" aria-hidden="true" />
    <input bind:this={input} bind:value={query} type="text" inputmode="search" placeholder="Search people" aria-label="Search people"
      class="flex-1 bg-transparent text-[15px] outline-none" autocomplete="off" />
  </label>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
    {#if !found}
      <button type="button" class="flex min-h-[54px] items-center gap-3 border-b border-border text-left text-[15px] font-medium" onclick={() => { onclose(); onnewgroup(); }}>
        <span class="flex size-9 items-center justify-center rounded-full bg-muted"><Users class="size-[18px]" aria-hidden="true" /></span>
        <span class="flex-1">New group</span>
        <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
      </button>
      <p class="pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">People you follow</p>
    {/if}
    {#each shown as p (p.username)}
      <button type="button" class="flex min-h-[54px] items-center gap-3 border-b border-border text-left" onclick={() => open(p)}>
        {#if p.avatarUrl}<img src={p.avatarUrl} alt="" class="size-9 rounded-full object-cover" />{:else}<span class="flex size-9 items-center justify-center rounded-full bg-muted text-sm font-semibold">{first(p.displayName || p.username)}</span>{/if}
        <span class="flex min-w-0 flex-col"><span class="truncate text-[15px] font-medium">{p.displayName || p.username}</span><span class="truncate text-xs text-muted-foreground">@{p.username}</span></span>
      </button>
    {:else}
      <p class="py-3 text-sm text-muted-foreground">
        {#if found}No one called "{query.trim()}".{:else if following}You don't follow anyone yet. Search for someone above.{:else}Loading…{/if}
      </p>
    {/each}
  </div>
</div>
