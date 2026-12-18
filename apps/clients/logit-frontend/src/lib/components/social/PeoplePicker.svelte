<!-- Send something to people you chat with or follow (design canvas G15): recent chats first, then
     the rest of the people you follow, each with a Send button that turns into Sent. A search box
     once the list is long. Used by group invites and by sharing a workout in a message. -->
<script lang="ts">
  import { Skeleton } from "$lib/components/ui/skeleton/index.js";
  import { onMount } from "svelte";
  import { Search } from "lucide-svelte";
  import { toast } from "svelte-sonner";
  import { ApiError } from "@logit/core/api/client";
  import { dmApi } from "@logit/core/api/dmApi";
  import { socialApi } from "@logit/core/api/socialApi";
  import { authStore } from "$lib/api/authStore.svelte";
  import PersonAvatar from "./PersonAvatar.svelte";
  import { shortAgo } from "$lib/features/friends/dmTime";

  const { onsend, skip, empty }: {
    /** Sends it to this person; a throw shows the error and leaves the Send button. */
    onsend: (username: string) => Promise<void>;
    /** People not to list (a group's members). */
    skip?: () => Promise<Iterable<string>>;
    /** Said when there's nobody to list. */
    empty: string;
  } = $props();

  type Person = { username: string; displayName: string; avatarUrl: string | null; why: string };
  let people = $state<Person[] | null>(null);
  let query = $state("");
  let sent = $state(new Set<string>());
  let sending = $state<string | null>(null);

  onMount(async () => {
    const now = Date.now();
    const [threads, following, skipped] = await Promise.all([
      dmApi.threads("chats").catch(() => []),
      socialApi.getFollowing(authStore.user?.username ?? "").catch(() => []),
      skip ? skip().catch(() => []) : [],
    ]);
    const out = new Set(skipped);
    const list: Person[] = [];
    for (const t of threads) {
      if (!t.other || t.group || out.has(t.other.username)) continue;
      list.push({ username: t.other.username, displayName: t.other.displayName || t.other.username, avatarUrl: t.other.avatarUrl, why: `Chatted ${shortAgo(t.lastAtMs, now)} ago` });
    }
    for (const f of following) {
      if (out.has(f.username) || list.some((p) => p.username === f.username)) continue;
      list.push({ username: f.username, displayName: f.displayName || f.username, avatarUrl: f.avatarUrl, why: "You follow them" });
    }
    people = list;
  });

  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return (people ?? []).filter((p) => !q || p.displayName.toLowerCase().includes(q) || p.username.includes(q)).slice(0, 50);
  });

  async function send(p: Person) {
    sending = p.username;
    try {
      await onsend(p.username);
      sent = new Set([...sent, p.username]);
    } catch (e) {
      toast.error(e instanceof ApiError && e.status < 500 && e.message ? e.message : "Couldn't send it. Check your connection and try again.");
    } finally {
      sending = null;
    }
  }
</script>

{#if (people?.length ?? 0) > 6}
  <label class="flex h-10 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground">
    <Search class="size-4" /><input bind:value={query} placeholder="Search people you follow" aria-label="Search people you follow" class="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground" />
  </label>
{/if}
{#if people === null}
  {#each [0, 1, 2] as i (i)}<div class="flex items-center gap-3 py-1.5"><Skeleton class="size-10 rounded-full" /><Skeleton class="h-4 w-32 rounded" /></div>{/each}
{:else if people.length === 0}
  <p class="py-2 text-sm text-muted-foreground">{empty}</p>
{:else}
  <ul class="flex max-h-[40vh] flex-col overflow-y-auto">
    {#each shown as p (p.username)}
      {@const done = sent.has(p.username)}
      <li class="flex min-h-14 items-center gap-3">
        <PersonAvatar name={p.displayName} src={p.avatarUrl} size={40} />
        <span class="flex min-w-0 flex-1 flex-col"><span class="truncate text-[15px] font-medium">{p.displayName}</span><span class="truncate text-[12px] text-muted-foreground">{p.why}</span></span>
        <button type="button" disabled={done || sending === p.username} onclick={() => send(p)}
          class="h-9 min-w-[72px] shrink-0 rounded-lg px-3 text-[13px] font-semibold transition-colors {done ? 'border border-border text-muted-foreground' : 'bg-primary text-primary-foreground'} disabled:opacity-100">
          {done ? "Sent" : "Send"}
        </button>
      </li>
    {/each}
  </ul>
{/if}
