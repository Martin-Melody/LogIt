<!-- Messages (design canvas M1): chats with people, groups and coach threads in one list, newest first,
     Instagram's inbox. Message requests are a row at the top with their count; they never badge
     Social. Bold = unread; a green dot = training now. -->
<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import { apiClient } from "@logit/core/api/client";
  import { authStore } from "$lib/api/authStore.svelte";
  import { Skeleton } from "$lib/components/ui/skeleton/index.js";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Ban, ChevronRight, Flag, MessageSquare, SquarePen, Trash2, User, Users } from "lucide-svelte";
  import NewMessageSheet from "$lib/features/social/NewMessageSheet.svelte";
  import { toast } from "svelte-sonner";
  import ActionSheet from "$lib/components/ActionSheet.svelte";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import ReportSheet from "$lib/components/social/ReportSheet.svelte";
  import { longpress } from "$lib/swipe";
  import { socialApi } from "@logit/core/api/socialApi";
  import { replayTour } from "$lib/tour/index";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import PersonAvatar from "$lib/components/social/PersonAvatar.svelte";
  import GroupAvatar from "$lib/components/social/GroupAvatar.svelte";
  import GroupFormSheet from "$lib/components/social/GroupFormSheet.svelte";
  import { back } from "$lib/navigation";
  import { coachApi, isRealClient } from "@logit/core/api/coachApi";
  import { dmApi } from "@logit/core/api/dmApi";
  import { groupsApi } from "@logit/core/api/groupsApi";
  import { offerStateNow, requestLine } from "@logit/core/domain/coachRequest";
  import { trainingApi } from "@logit/core/api/trainingApi";
  import { getMessagesRepo } from "$lib/data/repoProvider";
  import { pullAndMergeMessages } from "$lib/sync/syncService";
  import { shortAgo } from "$lib/features/friends/dmTime";
  import { outbox } from "$lib/features/friends/dmOutbox.svelte";

  type Chip = "friends" | "coaches" | "clients" | "requests";
  type Row = {
    key: string;
    href: string;
    name: string;
    username: string | null;
    avatarUrl: string | null;
    preview: string;
    atMs: number;
    unread: boolean;
    coach: boolean;
    /** Which chip it's under (canvas MS2): your role in the conversation. */
    group: Chip;
    /** A chat with a person: its thread and their account id (report). */
    threadId?: string;
    userId?: string;
    /** The label beside the name: "Coach", or a request's ("Request", "Waiting list"). */
    label?: string;
    /** A group's chat: the group's id and member count. */
    groupId?: string;
    members?: number;
  };

  // Long-press a chat (Instagram's inbox): View profile, Delete chat, Report, Block.
  let picked = $state<Row | null>(null);
  let confirm = $state<{ kind: "delete" | "block"; row: Row } | null>(null);
  let reporting = $state<Row | null>(null);
  const rowActions = $derived.by(() => {
    const r = picked;
    if (!r || r.coach) return [];
    if (r.groupId) return [{ icon: Users, label: "Group page", onSelect: () => void goto(`/groups/${r.groupId}`) }];
    return [
      ...(r.username ? [{ icon: User, label: "View profile", onSelect: () => void goto(`/social/${r.username}`) }] : []),
      { icon: Trash2, label: "Delete chat", destructive: true, onSelect: () => (confirm = { kind: "delete", row: r }) },
      ...(r.userId ? [{ icon: Flag, label: "Report", destructive: true, onSelect: () => (reporting = r) }] : []),
      ...(r.username ? [{ icon: Ban, label: `Block ${r.name}`, destructive: true, onSelect: () => (confirm = { kind: "block", row: r }) }] : []),
    ];
  });

  async function act() {
    const c = confirm;
    confirm = null;
    if (!c) return;
    try {
      if (c.kind === "delete" && c.row.threadId) await dmApi.remove(c.row.threadId);
      if (c.kind === "block" && c.row.username) await socialApi.blockUser(c.row.username);
      rows = (rows ?? []).filter((x) => x.key !== c.row.key);
      toast.success(c.kind === "delete" ? "Chat deleted" : `Blocked ${c.row.name}`);
    } catch {
      toast.error("Couldn't do that. Try again.");
    }
  }

  // Last visit's conversations straight away; fetched again behind them.
  let rows = $state<Row[] | null>(lastShown("logit:shown:messages") ?? null);
  // Chips by role (canvas MS2): Clients and Requests only for coaches, Coaches only when coached
  // or asking; no coaching at all, no chips. The last one picked is remembered.
  const CHIP_KEY = "logit:messages-chip";
  let chip = $state<"all" | Chip>((typeof localStorage !== "undefined" ? (localStorage.getItem(CHIP_KEY) as "all" | Chip | null) : null) ?? "all");
  const chips = $derived.by(() => {
    const has = (g: Chip) => (rows ?? []).some((x) => x.group === g);
    const list: { id: "all" | Chip; label: string }[] = [{ id: "all", label: "All" }, { id: "friends", label: "Friends" }];
    if (has("coaches")) list.push({ id: "coaches", label: "Coaches" });
    if (has("clients")) list.push({ id: "clients", label: "Clients" });
    if (has("requests")) list.push({ id: "requests", label: "Requests" });
    return list.length > 2 ? list : [];
  });
  const unreadIn = (g: Chip) => (rows ?? []).filter((x) => x.group === g && x.unread).length;
  const shownRows = $derived(chips.some((c) => c.id === chip) ? (rows ?? []).filter((x) => chip === "all" || x.group === chip) : (rows ?? []));
  function pick(c: "all" | Chip) {
    chip = c;
    try { localStorage.setItem(CHIP_KEY, c); } catch { /* fine */ }
  }
  let creating = $state(false);
  // The pen: New message, with New group inside it (mock-up B2).
  let composing = $state(false);
  let requests = $state(0);
  let sent = $state(0);
  // Coaches' offers waiting for an answer: the Requests row says so (21.60).
  let offers = $state(0);
  let training = $state<Set<string>>(new Set());
  let error = $state(false);
  let now = $state(Date.now());

  async function coachRows(): Promise<Row[]> {
    await pullAndMergeMessages().catch(() => {});
    const [coaches, clients, asking] = await Promise.all([
      coachApi.listCoaches().catch(() => []),
      coachApi.listClients().then((xs) => xs.filter(isRealClient)).catch(() => []),
      // Only a coach (Studio, or any self-hosted account) has requests; anyone else gets a 403.
      authStore.user?.tier === "Studio" || apiClient.isSelfHosted() ? coachApi.listRequests().then((xs) => xs.filter(isRealClient)).catch(() => []) : Promise.resolve([]),
    ]);
    // Canvas R3/Z8: people asking you to coach them, as conversations with a label.
    const requestRows: Row[] = asking.map((q) => {
      const name = q.client.displayName || q.client.username;
      return {
        key: `request:${q.relationshipId}`,
        href: `/messages/request/${q.relationshipId}?name=${encodeURIComponent(name)}`,
        name,
        username: q.client.username,
        avatarUrl: q.client.avatarUrl ?? null,
        preview: q.stage === "waiting" ? "On your waiting list" : `Asked you to coach them · ${requestLine(q.stage ?? "asked", q.offer ?? null, Date.now())}`,
        atMs: Date.parse(q.requestedAt),
        unread: (q.stage ?? "asked") === "asked",
        coach: true,
        group: "requests" as Chip,
        label: q.stage === "waiting" ? "Waiting list" : "Request",
      };
    });
    const repo = getMessagesRepo();
    const threads = [
      ...coaches.filter((c) => c.status !== "paused").map((c) => ({ id: c.relationshipId, person: c.coach, group: "coaches" as Chip })),
      ...clients.map((c) => ({ id: c.relationshipId, person: c.client, group: "clients" as Chip })),
    ];
    return [...requestRows, ...(await Promise.all(
      threads.map(async ({ id, person, group }) => {
        const last = (await repo.listThread(id)).at(-1);
        const name = person.displayName || person.username;
        return {
          key: `coach:${id}`,
          href: `/messages/${id}?name=${encodeURIComponent(name)}`,
          name,
          username: person.username,
          avatarUrl: person.avatarUrl ?? null,
          preview: last ? `${last.mine ? "You: " : ""}${last.body || (last.photo ? "Sent a photo" : last.voice ? "Voice message" : "")}` : "No messages yet",
          atMs: last?.createdAtMs ?? 0,
          unread: (await repo.unreadCount(id)) > 0,
          coach: true,
          group,
          label: group === "coaches" ? "Your coach" : "Client",
        };
      }),
    ))];
  }

  async function load() {
    try {
      const [chats, unread, coach, friends] = await Promise.all([
        dmApi.threads("chats"),
        dmApi.unread(),
        coachRows(),
        trainingApi.friends().catch(() => []),
      ]);
      requests = unread.requests;
      void Promise.all([coachApi.listMyRequests().catch(() => []), groupsApi.myRequests().catch(() => [])]).then(([c, g]) => {
        sent = c.length + g.length;
        offers = c.filter((r) => r.offer && offerStateNow(r.offer, Date.now()) === "open").length;
      });
      training = new Set(friends.map((f) => f.username));
      now = Date.now();
      rows = [
        ...chats.map((t) => ({
          key: t.id,
          href: `/messages/chat?t=${t.id}`,
          name: t.group ? t.group.name : t.other ? t.other.displayName || t.other.username : "Deleted account",
          username: t.other?.username ?? null,
          avatarUrl: t.group ? t.group.photoUrl : (t.other?.avatarUrl ?? null),
          preview: t.group && !t.lastBody && !t.lastMine && !t.lastBy ? "New group" : `${t.lastMine ? "You: " : t.lastBy ? `${t.lastBy}: ` : ""}${t.lastBody}`,
          atMs: t.lastAtMs,
          unread: t.unread,
          coach: false,
          group: "friends" as Chip,
          threadId: t.id,
          userId: t.group ? undefined : t.other?.id,
          groupId: t.group?.id,
          members: t.group?.members,
        })),
        ...coach,
      ].sort((a, b) => b.atMs - a.atMs);
      keepShown("logit:shown:messages", rows);
      error = false;
    } catch {
      error = true;
      rows ??= [];
    }
  }

  onMount(() => {
    void load();
    const poll = setInterval(() => void load(), 30_000);
    setTimeout(() => replayTour("phone.messages"), 600);
    return () => clearInterval(poll);
  });

  const waiting = $derived(outbox.items.filter((p) => !p.error).length);
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/social")} />
    <h1 class="page-title flex-1">Messages</h1>
    <button type="button" aria-label="New message" class="flex size-11 items-center justify-center text-muted-foreground" onclick={() => (composing = true)}><SquarePen class="size-5" /></button>
  </PageHeader>

  {#if requests > 0 || sent > 0}
    <!-- Canvas R4: received message requests, and coaches and groups you asked. -->
    <a href={requests > 0 && !offers ? "/messages/requests" : "/messages/requests?tab=sent"} class="flex min-h-13 items-center justify-between gap-3 border-b border-border px-4 text-[15px] font-medium text-inherit no-underline hover:bg-muted/40">
      Requests
      <span class="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
        {#if offers > 0}<span class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{offers === 1 ? "1 offer" : `${offers} offers`}</span>{:else}{requests > 0 ? requests : `${sent} sent`}{/if}<ChevronRight class="size-4" />
      </span>
    </a>
  {/if}
  {#if chips.length}
    <div role="tablist" aria-label="Which conversations" class="flex gap-1.5 overflow-x-auto px-4 py-2">
      {#each chips as c (c.id)}
        {@const n = c.id === "all" ? 0 : unreadIn(c.id)}
        <button type="button" role="tab" aria-selected={chip === c.id} onclick={() => pick(c.id)}
          class="h-9 shrink-0 rounded-full border px-3.5 text-[13px] transition-colors {chip === c.id ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-border text-muted-foreground'}">{c.label}{#if n}<span class="ml-1 tabular-nums">{n}</span>{/if}</button>
      {/each}
    </div>
  {/if}
  {#if waiting > 0}
    <p class="px-4 py-2 text-[13px] text-muted-foreground">{waiting === 1 ? "1 message is" : `${waiting} messages are`} waiting to send. They go when you're back online.</p>
  {/if}

  {#if error && rows?.length === 0}
    <p class="px-4 py-6 text-sm text-muted-foreground">Couldn't load your messages. <button type="button" class="font-medium text-foreground underline underline-offset-4" onclick={load}>Try again</button></p>
  {:else if rows === null}
    <div class="flex flex-col">
      {#each [0, 1, 2] as i (i)}<div class="flex items-center gap-3 px-4 py-3"><Skeleton class="size-12 rounded-full" /><Skeleton class="h-4 w-40 rounded" /></div>{/each}
    </div>
  {:else if rows.length === 0}
    <div class="flex flex-col items-center gap-2 px-6 py-14 text-center text-muted-foreground">
      <MessageSquare class="size-6" />
      <p class="text-sm">No messages yet. Tap the pen to write to someone or start a group.</p>
    </div>
  {:else}
    <ul data-guide="phone-messages-list">
      {#each shownRows as r (r.key)}
        <li>
          <button type="button" class="flex w-full select-none items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40" onclick={() => { if (!picked) void goto(r.href); }}
            use:longpress={() => { if (!r.coach) picked = r; }}>
            {#if r.groupId}<GroupAvatar name={r.name} src={r.avatarUrl} size={52} />
            {:else}<PersonAvatar name={r.name} src={r.avatarUrl} size={52} training={!!r.username && training.has(r.username)} />{/if}
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="flex items-center gap-2 text-[15px] {r.unread ? 'font-semibold' : 'font-medium'}">
                <span class="truncate">{r.name}</span>
                {#if r.members}<span class="shrink-0 text-[13px] font-normal text-muted-foreground tabular-nums">· {r.members}</span>{/if}
                {#if r.coach}<span class="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{r.label ?? "Coach"}</span>{/if}
              </span>
              <span class="flex min-w-0 gap-1 text-sm {r.unread ? 'font-semibold text-foreground' : 'text-muted-foreground'}">
                <span class="truncate">{r.preview}</span>{#if r.atMs}<span class="shrink-0 font-normal text-muted-foreground">· {shortAgo(r.atMs, now)}</span>{/if}
              </span>
            </span>
            {#if r.unread}<span class="size-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread"></span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<ActionSheet open={!!picked} onOpenChange={(v) => { if (!v) picked = null; }} title={picked?.name ?? ""} items={rowActions} />
<ConfirmDialog
  open={!!confirm}
  onOpenChange={(v) => { if (!v) confirm = null; }}
  title={confirm?.kind === "block" ? `Block ${confirm.row.name}?` : "Delete this chat?"}
  description={confirm?.kind === "block"
    ? "They can't message you, see your profile, stories or training, or find you. They aren't told. You can unblock them in Settings › Privacy."
    : `It's removed for you only. ${confirm?.row.name ?? "They"} keep their copy, and a new message from them starts it again.`}
  confirmLabel={confirm?.kind === "block" ? "Block" : "Delete"}
  onConfirm={act}
/>
{#if reporting?.userId}
  <ReportSheet open targetType="User" targetId={reporting.userId} what="@{reporting.username}" onclose={() => (reporting = null)} />
{/if}
{#if creating}<GroupFormSheet onclose={() => (creating = false)} />{/if}
{#if composing}<NewMessageSheet onclose={() => (composing = false)} onnewgroup={() => (creating = true)} />{/if}
