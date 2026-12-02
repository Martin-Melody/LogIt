<script lang="ts">
  import { weightUnit } from "$lib/weightUnit.svelte";
  import ActionMenu from "$lib/features/commands/ActionMenu.svelte";
  import { checkinActions, isTyping } from "$lib/features/commands/commands.svelte";
  import { questionsFor, type CheckinSchedule } from "@logit/core/domain/Checkin";
  import { answerText } from "@logit/core/domain/coachCards";
  import ClientHoverCard from "$lib/features/coaching/ClientHoverCard.svelte";
  import * as Tabs from "$lib/components/ui/tabs/index.js";
  import { guideSignal } from "$lib/features/guide/signal";
  import { onSampleActivity } from "$lib/features/guide/sampleActivity";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import * as Alert from "$lib/components/ui/alert";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { toast } from "$lib/components/ui/sonner";
  import { coachApi, type CheckinInboxItem } from "@logit/core/api/coachApi";
  import { messagesApi } from "@logit/core/api/messagesApi";
  import { apiClient } from "@logit/core/api/client";
  import type { CheckinReplyCard } from "@logit/core/domain/savedReplies";
  import CheckinWeekPanel from "$lib/features/coaching/CheckinWeekPanel.svelte";
  import SavedReplyPicker from "$lib/features/coaching/SavedReplyPicker.svelte";
  import MessageSquareQuoteIcon from "@lucide/svelte/icons/message-square-quote";
  import { createId } from "@logit/core/domain/ids";
  import Avatar from "$lib/features/coaching/Avatar.svelte";
  import CheckinAnswers from "$lib/features/coaching/CheckinAnswers.svelte";
  import FormsList from "$lib/features/coaching/forms/FormsList.svelte";
  import { coachBadges } from "$lib/features/coaching/badges.svelte";
  import {
    loadCoachingOverview,
    parseSubmission,
    type ClientSummary,
    type CoachingOverview,
  } from "$lib/features/coaching/coachingData";
  import { daysBetween, shortDate, weekdayDate, when } from "$lib/features/coaching/format";

  type Filter = "review" | "missed" | "reviewed" | "forms";

  let overview = $state<CoachingOverview | null>(null);
  let error = $state<string | null>(null);
  let reply = $state("");
  let busy = $state(false);

  const filter = $derived((page.url.searchParams.get("f") as Filter | null) ?? "review");
  const selectedId = $derived(page.url.searchParams.get("id"));
  const selectedClient = $derived(page.url.searchParams.get("client"));

  async function load() {
    try {
      overview = await loadCoachingOverview();
      coachBadges.fromOverview(overview);
      error = null;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load check-ins";
    }
  }
  onMount(load);
  onMount(() => onSampleActivity(() => void load()));

  const clientOf = (id: string): ClientSummary | undefined => overview?.clients.find((c) => c.id === id);
  // Canvas K4: a queue, oldest first, so a Sunday's check-ins are one sitting.
  const toReview = $derived(overview?.inbox.filter((i) => i.reviewedAtMs == null).sort((a, b) => a.submittedAtMs - b.submittedAtMs) ?? []);
  const reviewed = $derived(overview?.inbox.filter((i) => i.reviewedAtMs != null) ?? []);
  const missed = $derived(overview?.clients.filter((c) => c.missed) ?? []);
  const list = $derived(filter === "reviewed" ? reviewed : toReview);

  const selected = $derived.by((): CheckinInboxItem | null => {
    if (!overview || filter === "missed" || filter === "forms") return null;
    const hit = selectedId ? overview.inbox.find((i) => i.id === selectedId && (!selectedClient || i.clientUserId === selectedClient)) : null;
    return hit ?? list[0] ?? null;
  });
  const selClient = $derived(selected ? clientOf(selected.clientUserId) : undefined);

  // Mock-ups F10 and F15 (round 27): the reply already sent shows on a reviewed check-in, and what the client wrote
  // since your last message, unanswered, shows above the answers so the reply covers it.
  let thread = $state<{ relationshipId: string; messages: Awaited<ReturnType<typeof messagesApi.list>> } | null>(null);
  let adding = $state(false);
  async function loadThread(relationshipId: string) {
    const messages = await messagesApi.list(relationshipId).catch(() => null);
    if (messages && selected?.relationshipId === relationshipId) thread = { relationshipId, messages };
  }
  $effect(() => {
    const rel = selected?.relationshipId;
    adding = false;
    if (rel && thread?.relationshipId !== rel) { thread = null; void loadThread(rel); }
  });
  const sentReply = $derived.by(() => {
    if (!selected || thread?.relationshipId !== selected.relationshipId) return null;
    return thread.messages.filter((m) => {
      if (!m.mine || m.kind !== "checkin-reply" || !m.cardJson) return false;
      try { return (JSON.parse(m.cardJson) as { submissionId?: string }).submissionId === selected.id; } catch { return false; }
    }).at(-1) ?? null;
  });
  const asked = $derived.by(() => {
    if (!selected || thread?.relationshipId !== selected.relationshipId) return [];
    const lastMine = thread.messages.filter((m) => m.mine).at(-1)?.createdAtMs ?? 0;
    return thread.messages.filter((m) => !m.mine && m.body?.trim() && m.createdAtMs > lastMine && !m.kind).slice(-3);
  });
  const firstName = (n: string | undefined) => (n ?? "").split(" ")[0] || n || "them";
  /** Who's after this one in the queue. */
  const nextUp = $derived(selected && selected.reviewedAtMs == null ? toReview.find((i) => i !== selected) ?? null : null);
  const nextName = $derived(nextUp ? firstName(clientOf(nextUp.clientUserId)?.name) : null);
  const me = apiClient.getUser()?.displayName || apiClient.getUser()?.username || null;
  let picker = $state<SavedReplyPicker | null>(null);
  let repliesOpen = $state(false);
  const selSubmission = $derived(selected ? parseSubmission(selected) : null);
  const selSchedule = $derived(selected ? overview?.schedules.find((s) => s.schedule.id === selected.scheduleId)?.schedule ?? null : null);
  const previous = $derived.by(() => {
    if (!selected || !overview) return null;
    const earlier = overview.inbox
      .filter((i) => i.clientUserId === selected.clientUserId && i.scheduleId === selected.scheduleId && i.submittedAtMs < selected.submittedAtMs)
      .sort((a, b) => b.submittedAtMs - a.submittedAtMs)[0];
    return earlier ? parseSubmission(earlier) : null;
  });

  // A new selection starts with an empty reply.
  let lastSel = "";
  $effect(() => {
    const key = selected ? `${selected.clientUserId}/${selected.id}` : "";
    if (key !== lastSel) {
      lastSel = key;
      reply = "";
    }
  });

  function setFilter(f: Filter) {
    const u = new URL(page.url);
    u.searchParams.set("f", f);
    u.searchParams.delete("id");
    u.searchParams.delete("client");
    void goto(u, { replaceState: true, noScroll: true, keepFocus: true });
  }

  function select(i: CheckinInboxItem) {
    const u = new URL(page.url);
    u.searchParams.set("id", i.id);
    u.searchParams.set("client", i.clientUserId);
    void goto(u, { replaceState: true, noScroll: true, keepFocus: true });
  }

  /** The open check-in, or `item` (a row's menu). */
  async function markReviewed(sendReply: boolean, reviewedNow = true, item?: CheckinInboxItem) {
    const target = item ?? selected;
    if (!target || !overview || busy) return;
    busy = true;
    try {
      const text = sendReply ? reply.trim() : "";
      if (text) {
        // Canvas K4: it goes into your conversation, saying which check-in it answers.
        const card: CheckinReplyCard = { scheduleName: selSchedule?.name ?? "Check-in", periodStartMs: selSubmission?.periodStartMs ?? target.submittedAtMs, submissionId: target.id };
        await messagesApi.send({ relationshipId: target.relationshipId, messageId: createId("msg"), body: text, createdAtMs: Date.now(), kind: "checkin-reply", cardJson: JSON.stringify(card) });
      }
      // The reply is kept with the review too, so the client sees it with this check-in.
      const at = await coachApi.setCheckinReviewed(target.clientUserId, target.id, reviewedNow, text || undefined);
      const done = target;
      overview = {
        ...overview,
        inbox: overview.inbox.map((i) => (i.id === done.id && i.clientUserId === done.clientUserId ? { ...i, reviewedAtMs: at } : i)),
      };
      for (const c of overview.clients) c.toReview = overview.inbox.filter((i) => i.clientUserId === c.id && i.reviewedAtMs == null);
      coachBadges.fromOverview(overview);
      reply = "";
      if (reviewedNow) guideSignal("checkin.reviewed");
      // One toast that says the reply went (Grace only saw "That's every check-in reviewed", round 27 J12).
      const who = firstName(clientOf(done.clientUserId)?.name);
      const sentLine = text ? `Reply sent to ${who}` : null;
      if (reviewedNow && !toReview.length) toast.success(sentLine ? `${sentLine}. That's every check-in reviewed` : "That's every check-in reviewed");
      else toast.success(reviewedNow ? (sentLine ? `${sentLine}, marked as reviewed` : "Marked as reviewed") : "Moved back to review");
      if (text) void loadThread(done.relationshipId);
      adding = false;
      // Go on to the next one waiting.
      const u = new URL(page.url);
      u.searchParams.delete("id");
      u.searchParams.delete("client");
      void goto(u, { replaceState: true, noScroll: true, keepFocus: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      busy = false;
    }
  }

  // Canvas X4: Copy answers (as plain text, prompt then answer).
  function copyAnswers(i: CheckinInboxItem, schedule: CheckinSchedule | null) {
    const sub = parseSubmission(i);
    if (!sub) return;
    const text = questionsFor(sub, schedule).filter((q) => q.type !== "heading").map((q) => `${q.prompt}\n${answerText(q, sub.answers.find((a) => a.questionId === q.id), weightUnit())}`).join("\n\n");
    void navigator.clipboard.writeText(text).then(() => toast.success("Answers copied"), () => toast.error("Couldn't copy"));
  }

  // Canvas X3: J / K for the next and previous check-in, R for the reply box.
  function listKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e) || document.querySelector('[role="dialog"], [role="menu"]')) return;
    if (filter === "missed" || filter === "forms") return;
    const k = e.key.toLowerCase();
    if (k === "r") { e.preventDefault(); document.getElementById("reply")?.focus(); return; }
    if (k !== "j" && k !== "k") return;
    const at = selected ? list.indexOf(selected) : -1;
    const next = list[Math.min(list.length - 1, Math.max(0, at + (k === "j" ? 1 : -1)))];
    if (next && next !== selected) { e.preventDefault(); select(next); }
  }

  // Canvas K4: Ctrl/⌘ Enter sends and goes on to the next one.
  function replyKey(e: KeyboardEvent) {
    if (picker?.key(e)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && reply.trim() && !busy) {
      e.preventDefault();
      void markReviewed(true);
    }
  }

  const NUDGE = "Hi! Just a reminder your check-in is waiting. Fill it in when you get a minute.";
</script>

<svelte:window onkeydown={listKey} />

<div class="flex flex-col gap-4">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="text-[26px] font-bold tracking-tight">Check-ins</h1>
      <p class="mt-1 text-[13px] text-muted-foreground">Your clients' answers in one place. Reviewed ones move out of the way on every device.</p>
    </div>
    <Tabs.Root value={filter} onValueChange={(v) => setFilter(v as Filter)}>
      <Tabs.List aria-label="Show" data-guide="checkins-tabs" class="h-auto w-auto flex-wrap gap-1 rounded-[10px] border border-border bg-card">
        {#each [["review", `To review · ${toReview.length}`], ["missed", `Missed · ${missed.length}`], ["reviewed", "Reviewed"], ["forms", "Forms"]] as [f, label] (f)}
          <Tabs.Trigger value={f} class="h-8 flex-none rounded-lg data-[state=active]:bg-muted data-[state=active]:font-semibold data-[state=active]:shadow-none">{label}</Tabs.Trigger>
        {/each}
      </Tabs.List>
    </Tabs.Root>
  </header>

  {#if error}
    <Alert.Root variant="destructive"><Alert.Description>{error}</Alert.Description></Alert.Root>
  {:else if !overview}
    <div class="flex flex-wrap gap-4"><Skeleton class="h-64 flex-[1_1_280px]" /><Skeleton class="h-96 flex-[999_1_560px]" /></div>
  {:else if filter === "missed"}
    <section class="flex flex-col rounded-[10px] border border-border bg-card px-[18px] py-2">
      {#each missed as c (c.id)}
        {@const late = daysBetween(c.missed!.dueMs, Date.now())}
        <div class="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-0">
          <Avatar name={c.name} url={c.avatarUrl} />
          <span class="flex min-w-0 flex-[1_1_240px] flex-col">
            <ClientHoverCard clientId={c.id} href="/clients/{c.id}?tab=checkins" class="w-fit text-[13px] font-semibold hover:underline">{c.name}</ClientHoverCard>
            <span class="text-xs text-muted-foreground">{c.missed!.schedule.name} · was due {weekdayDate(c.missed!.dueMs)}{late > 0 ? ` · ${late} day${late === 1 ? "" : "s"} late` : ""}</span>
          </span>
          <a href="/messages?c={c.relationshipId}&draft={encodeURIComponent(NUDGE)}" class="h-[30px] rounded-lg border border-border px-2.5 text-xs leading-[30px] hover:bg-muted">Nudge</a>
        </div>
      {:else}
        <p class="py-4 text-[13px] text-muted-foreground">No one has missed a check-in.</p>
      {/each}
    </section>
  {:else if filter === "forms"}
    <FormsList clients={overview.clients} />
  {:else}
    <div class="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_260px]">
      <section aria-label="Check-ins" class="flex flex-col gap-0.5 rounded-[10px] border border-border bg-card p-1.5">
        {#each list as i (i.clientUserId + i.id)}
          {@const c = clientOf(i.clientUserId)}
          {@const s = overview.schedules.find((x) => x.schedule.id === i.scheduleId)?.schedule}
          <ActionMenu actions={checkinActions({ name: c?.name ?? "them", relationshipId: i.relationshipId, open: () => select(i), copy: () => copyAnswers(i, s ?? null), markReviewed: i.reviewedAtMs == null ? () => void markReviewed(false, true, i) : undefined })} label="More for {c?.name ?? 'this check-in'}">
          {#snippet children({ props, more })}
          <div {...props} class="group flex items-center rounded-lg {selected === i ? 'bg-muted ring-1 ring-border' : 'hover:bg-muted/50'}">
          <button type="button" onclick={() => select(i)} aria-current={selected === i ? "true" : undefined}
            class="flex min-w-0 flex-1 items-center gap-2.5 p-3 text-left">
            <Avatar name={c?.name ?? "?"} url={c?.avatarUrl ?? null} size={30} />
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="text-[13px] font-semibold">{c?.name ?? "Client"}</span>
              <span class="truncate text-xs text-muted-foreground">{s?.name ?? "Check-in"} · {when(i.submittedAtMs, Date.now(), true)}</span>
            </span>
            {#if i.reviewedAtMs == null}<span class="rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">New</span>{/if}
          </button>
          {@render more("mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100")}
          </div>
          {/snippet}
          </ActionMenu>
        {:else}
          <p class="p-3 text-[13px] text-muted-foreground">{filter === "reviewed" ? "Nothing reviewed in the last 4 months." : "All caught up."}</p>
        {/each}
      </section>

      {#if selected && selSubmission}
        <section data-guide="checkin-review" class="flex min-w-0 flex-col gap-1 rounded-[10px] border border-border bg-card px-[22px] py-5">
          <div class="flex flex-wrap justify-between gap-2.5 pb-2">
            <div class="flex items-center gap-3">
              <Avatar name={selClient?.name ?? "?"} url={selClient?.avatarUrl ?? null} size={40} />
              <div>
                <h2 class="text-lg font-bold">{selClient?.name ?? "Client"} · {selSchedule?.name ?? "Check-in"}</h2>
                <p class="mt-0.5 text-xs text-muted-foreground">
                  Week of {shortDate(selSubmission.periodStartMs)} · sent {when(selected.submittedAtMs, Date.now(), true)}{previous?.submittedAtMs ? ` · compared with ${weekdayDate(previous.submittedAtMs)}` : " · their first one"}
                </p>
              </div>
            </div>
            {#if selected.reviewedAtMs == null}
              <span class="h-fit rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">To review</span>
            {:else}
              <span class="h-fit text-xs text-muted-foreground">Reviewed {when(selected.reviewedAtMs)}</span>
            {/if}
          </div>


          {#if asked.length}
            <div class="flex flex-col gap-1 rounded-[10px] bg-muted px-3.5 py-2.5">
              <span class="text-xs font-semibold text-highlight">{firstName(selClient?.name)} also asked you, {when(asked[0]!.createdAtMs)}</span>
              {#each asked as m (m.messageId)}<span class="text-[13px] leading-relaxed">“{m.body.trim()}”</span>{/each}
              <span class="text-xs text-muted-foreground">Your reply below answers both.</span>
            </div>
          {/if}
          <CheckinAnswers schedule={selSchedule} submission={selSubmission} {previous} />

          {#if selected.reviewedAtMs != null && sentReply && !adding}
            <div class="flex flex-col gap-2 border-t border-border pt-3">
              <span class="text-xs font-medium text-muted-foreground">Your reply · {when(sentReply.createdAtMs)}</span>
              <p class="max-w-[520px] self-start whitespace-pre-wrap rounded-xl bg-primary px-3 py-2.5 text-[13px] leading-relaxed text-primary-foreground">{sentReply.body}</p>
              <span class="text-xs text-muted-foreground">In your conversation with {firstName(selClient?.name)}. <a href="/messages?c={selected.relationshipId}" class="underline underline-offset-[3px]">Open it</a></span>
              <div class="flex flex-wrap gap-2">
                <button type="button" onclick={() => (adding = true)} class="h-[34px] rounded-[9px] border border-border px-3 text-[13px] font-medium hover:bg-muted">Add to the reply</button>
                <button type="button" disabled={busy} onclick={() => markReviewed(false, false)} class="h-[34px] rounded-[9px] border border-border px-3 text-[13px] font-medium hover:bg-muted disabled:opacity-50">Move back to review</button>
              </div>
            </div>
          {:else}
          <div class="flex flex-col gap-2 border-t border-border pt-3">
            <label for="reply" class="text-xs font-medium text-muted-foreground">Reply to {firstName(selClient?.name)}</label>
            <SavedReplyPicker bind:this={picker} bind:draft={reply} bind:open={repliesOpen} fill={{ firstName: firstName(selClient?.name), coachName: me }} />
            <div class="relative">
              <textarea id="reply" rows="3" bind:value={reply} onkeydown={replyKey} placeholder="Type / for a saved reply"
                class="w-full resize-y rounded-[10px] border border-input bg-background py-2.5 pl-3 pr-10 text-[13px] focus:outline-none focus:ring-1 focus:ring-ring"></textarea>
              <button type="button" onclick={() => (repliesOpen = !repliesOpen)} aria-label="Saved replies" aria-expanded={repliesOpen}
                class="absolute right-2 top-2 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><MessageSquareQuoteIcon class="size-4" /></button>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              {#if selected.reviewedAtMs == null}
                <button type="button" disabled={busy || !reply.trim()} onclick={() => markReviewed(true)}
                  class="h-[34px] rounded-[9px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground disabled:opacity-50">{nextName ? `Send and go to ${nextName}` : "Send and mark reviewed"}</button>
                <button type="button" disabled={busy} onclick={() => markReviewed(false)}
                  class="h-[34px] rounded-[9px] border border-border px-3 text-[13px] font-medium hover:bg-muted disabled:opacity-50">Mark reviewed, no reply</button>
              {:else}
                <button type="button" disabled={busy || !reply.trim()} onclick={() => markReviewed(true)}
                  class="h-[34px] rounded-[9px] bg-primary px-3 text-[13px] font-semibold text-primary-foreground disabled:opacity-50">Send reply</button>
                <button type="button" disabled={busy} onclick={() => markReviewed(false, false)}
                  class="h-[34px] rounded-[9px] border border-border px-3 text-[13px] font-medium hover:bg-muted disabled:opacity-50">Move back to review</button>
              {/if}
            </div>
            <p class="text-[11px] text-muted-foreground"><kbd class="font-sans">Ctrl</kbd> <kbd class="font-sans">Enter</kbd> sends{nextName ? ` and goes to ${nextName}` : ""} · the reply goes into your conversation with {firstName(selClient?.name)}, saying which check-in it answers.</p>
          </div>
          {/if}
        </section>
        <!-- `selected` goes null when the last one is reviewed; the key must not read it then. -->
        {#if selClient && selected}<div class="lg:col-start-2 xl:col-start-auto">{#key selected?.id}<CheckinWeekPanel client={selClient} untilMs={selected?.submittedAtMs ?? 0} />{/key}</div>{/if}
      {/if}
    </div>
  {/if}
</div>
