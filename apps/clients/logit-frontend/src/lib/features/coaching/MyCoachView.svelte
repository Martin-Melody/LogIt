<!-- My coach, for a client (canvas Hb4rzcNx34mo6QmE5WHNTu, A2 + A3 + C1): one view, shown on /my-coach and in
     Coaching's My coach tab. Invites to answer, the coach and what's going on with them, what's due, their
     program, habits and replies, then what they can see, your plan and stopping. No coach: scan or type a code. -->
<script lang="ts">
  import { weekLine } from "@logit/core/domain/programToday";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { ChevronRight, ScanLine } from "lucide-svelte";
  import { coachApi, SHARE_ALL, SHARE_AREAS, type CoachRelationship, type ManageCoaching, type MyCoachingRequest, type ReceivedInvite, type Sharing } from "@logit/core/api/coachApi";
  import { coachPaymentsApi } from "@logit/core/api/coachPaymentsApi";
  import { apiClient } from "@logit/core/api/client";
  import { clientPaymentNote } from "@logit/core/domain/coachPayments";
  import { sentLine } from "@logit/core/domain/coachRequest";
  import { asksNow, checkinRows, type CheckinRow } from "@logit/core/domain/Checkin";
  import { coachHabitAsHabit } from "@logit/core/domain/CoachHabit";
  import { weekSquares } from "@logit/core/domain/habit";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { addDays } from "@logit/core/domain/dateIso";
  import type { ProgramToday } from "@logit/core/domain/programToday";
  import { getProgramProgress, getProgramStartMs } from "@logit/core/domain/CoachProgram";
  import { get } from "svelte/store";
  import { Button } from "$lib/components/ui/button";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { toast } from "$lib/components/ui/sonner/index";
  import { reveal } from "$lib/transitions";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import SharingList from "$lib/components/coaching/SharingList.svelte";
  import OfferButton from "$lib/components/coaching/OfferButton.svelte";
  import { cachedReviews, refreshCoaches } from "./coachCache.svelte";
  import { coachedToday } from "./coachedToday";
  import { keepProgramAsPlan } from "./keepProgram";
  import { pullAfterJoin, pullAndMergeCoachPrograms } from "$lib/sync/syncService";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { getAssignedHabitRepo, getCheckinRepo, getHabitRepo } from "$lib/data/repoProvider";
  import { isNativePlatform } from "$lib/platform/isNative";

  const { onhas }: { /** Tells the page whether there's a coach, a request or an invite (Coaching drops its tabs then). */ onhas?: (has: boolean) => void } = $props();

  // Play payments policy: no payment instructions in the app, so the coach's how-to-pay text never reaches the phone.
  const noNote = <T extends { payNote?: string } | null | undefined>(p: T): T => (p ? { ...p, payNote: undefined } : p);
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const nameOf = (u: { displayName?: string | null; username: string }) => u.displayName || u.username;
  const firstOf = (u: { displayName?: string | null; username: string }) => nameOf(u).split(" ")[0]!;

  let loaded = $state(false);
  let error = $state<string | null>(null);
  let busyId = $state<string | null>(null);
  let received = $state<ReceivedInvite[]>([]);
  let coaches = $state<CoachRelationship[]>([]);
  let requests = $state<MyCoachingRequest[]>([]);
  let manage = $state<Record<string, ManageCoaching>>({});
  let due = $state<CheckinRow[]>([]);
  let replied = $state<CheckinRow | null>(null);
  let program = $state<ProgramToday | null>(null);
  /** Round 30 (30.94): no program running yet: the one waiting to start, or none sent. */
  let upcoming = $state<{ id: string; name: string; startsAtMs: number | null } | null>(null);
  let habits = $state<{ name: string; line: string }[]>([]);

  // Sheets: accepting an invite (C1), what the coach can see, your plan.
  let accepting = $state<ReceivedInvite | null>(null);
  let acceptSharing = $state<Sharing>({ ...SHARE_ALL });
  let sharingFor = $state<CoachRelationship | null>(null);
  let planFor = $state<CoachRelationship | null>(null);
  // A free or direct-pay package the coach suggests: answered here (a card package is answered on the web).
  let offerFor = $state<CoachRelationship | null>(null);
  let opening = $state(false);
  async function seeDetails() {
    if (opening) return;
    opening = true;
    try {
      // Signed in there already: the link carries a one-time hand-off (as OfferButton does for paid offers).
      window.open(await apiClient.handoffLink(`${WEB_URL}/my-coach`), "_blank", "noopener");
    } catch {
      toast.error("Couldn't open the website. Check your connection.");
    } finally {
      opening = false;
    }
  }
  let confirmStop = $state<string | null>(null);
  let keepTheirs = $state(true);

  const coach = $derived(coaches[0] ?? null);
  const first = $derived(coach ? firstOf(coach.coach) : "your coach");

  async function load() {
    try {
      const [r, mine, reqs] = await Promise.all([
        coachApi.listReceivedInvites().catch(() => [] as ReceivedInvite[]),
        coachApi.listCoaches().catch(() => [] as CoachRelationship[]),
        coachApi.listMyRequests().catch(() => [] as MyCoachingRequest[]),
      ]);
      const m = await Promise.all(mine.map((x) => coachApi.manageCoaching(x.relationshipId).catch(() => null)));
      received = r;
      coaches = mine;
      requests = reqs;
      manage = Object.fromEntries(mine.flatMap((x, k) => (m[k] ? [[x.relationshipId, m[k]!]] : [])));
      onhas?.(r.length + mine.length + reqs.length > 0);
      if (mine.length) await loadCoached();
      error = null;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load your coaching";
    } finally {
      loaded = true;
    }
  }

  async function loadCoached() {
    const today = localDateIso();
    const [schedules, submissions, p, assigned, entries] = await Promise.all([
      getCheckinRepo().listAssignedSchedules().catch(() => []),
      getCheckinRepo().listSubmissions().catch(() => []),
      coachedToday().catch(() => null),
      getAssignedHabitRepo().listAssignedHabits().catch(() => []),
      getHabitRepo().listEntries({ fromIso: addDays(today, -7), toIso: today }).catch(() => []),
    ]);
    const rows = checkinRows(schedules, submissions, cachedReviews());
    due = rows.current.filter((r) => asksNow(r));
    replied = [...rows.current, ...rows.earlier].filter((r) => r.review?.reply).sort((a, b) => b.review!.reviewedAtMs - a.review!.reviewedAtMs)[0] ?? null;
    program = p;
    const waitingFor = p ? null : get(assignedPrograms).find((x) => !x.archived && ["not-started", "scheduled"].includes(getProgramProgress(x).status));
    upcoming = waitingFor ? { id: waitingFor.id, name: waitingFor.name, startsAtMs: getProgramStartMs(waitingFor) } : null;
    habits = assigned.filter((h) => !h.archived).map((h) => {
      const w = weekSquares(coachHabitAsHabit(h), entries, today);
      return { name: h.name, line: `${w.done} of ${w.target} this week` };
    });
  }

  onMount(() => {
    void refreshCoaches().catch(() => false).then(load);
  });

  async function act(id: string, fn: () => Promise<void>) {
    busyId = id;
    try {
      await fn();
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't do that. Try again.");
    } finally {
      busyId = null;
    }
  }

  async function accept(inv: ReceivedInvite) {
    busyId = inv.relationshipId;
    try {
      await coachApi.acceptInvite(inv.relationshipId, acceptSharing);
      await pullAfterJoin();
      accepting = null;
      // C2: tell them about My coach.
      await goto("/my-coach?joined=1");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't accept. Try again.");
    } finally {
      busyId = null;
    }
  }

  async function changeSharing(c: CoachRelationship, next: Sharing) {
    const before = c.sharing ?? SHARE_ALL;
    c.sharing = next;
    try {
      c.sharing = await coachApi.updateSharing(c.relationshipId, next);
    } catch (e) {
      c.sharing = before;
      toast.error(e instanceof Error ? e.message : "Couldn't change what your coach can see");
    }
  }

  function sharingLine(s: Sharing): string {
    const on = SHARE_AREAS.filter((a) => s[a.key]).map((a) => a.label);
    if (!on.length) return "Nothing";
    return on.map((l, k) => (k ? l.charAt(0).toLowerCase() + l.slice(1) : l)).join(", ");
  }

  async function stop(c: CoachRelationship) {
    await act(c.relationshipId, async () => {
      const theirs = $assignedPrograms.find((p) => !p.archived && p.coachId === c.coach.id);
      // Kept before stopping: the coach's program leaves with the coaching.
      if (theirs && keepTheirs) toast(`${await keepProgramAsPlan(theirs)} is your plan now`);
      await coachApi.stopCoaching(c.relationshipId);
      // Everything that names the coach (Home, the program) lets go of them now (round 27, J16).
      await refreshCoaches().catch(() => false);
      await pullAndMergeCoachPrograms().catch(() => false);
      await assignedPrograms.refresh().catch(() => {});
      confirmStop = null;
    });
  }

  const label = "px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground";
  const row = "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-inherit no-underline active:bg-muted/40";
</script>

{#if !loaded}
  <p class="px-4 py-4 text-sm text-muted-foreground">Loading…</p>
{:else}
  {#if error}<p class="px-4 py-2 text-sm text-destructive" role="alert">{error}</p>{/if}

  {#if received.length}
    <section transition:reveal aria-label="Invited you">
      <p class={label}>Invited you</p>
      {#each received as inv (inv.relationshipId)}
        {@const name = nameOf(inv.coach)}
        <div class="mx-4 mb-2 flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5">
          <div class="flex items-center gap-3">
            <span class="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-[17px] font-semibold" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
            <span class="min-w-0 flex-1"><span class="block text-[15px] font-semibold">{name} wants to coach you</span><span class="block text-[13px] text-muted-foreground">Sent {fmt(Date.parse(inv.createdAt))}</span></span>
          </div>
          {#if inv.offer && inv.offer.state === "open"}
            <!-- An invite with an offer: taken here when free, on the website when paid (21.61). -->
            <div class="grid grid-cols-2 gap-2">
              <OfferButton offerId={inv.offer.card.offerId} pays={inv.offer.card.pays} label="See the offer" />
              <Button variant="outline" class="h-11" disabled={busyId === inv.relationshipId} onclick={() => act(inv.relationshipId, () => coachApi.declineInvite(inv.relationshipId))}>Decline</Button>
            </div>
          {:else}
            <p class="text-[13px] leading-relaxed text-muted-foreground">Next you pick what {firstOf(inv.coach)} can see. Their program, check-ins and messages then show up in My coach.</p>
            <div class="grid grid-cols-2 gap-2">
              <Button class="h-11" disabled={busyId === inv.relationshipId} onclick={() => { acceptSharing = { ...SHARE_ALL }; accepting = inv; }}>Accept…</Button>
              <Button variant="outline" class="h-11" disabled={busyId === inv.relationshipId} onclick={() => act(inv.relationshipId, () => coachApi.declineInvite(inv.relationshipId))}>Decline</Button>
            </div>
          {/if}
        </div>
      {/each}
    </section>
  {/if}

  {#each coaches as c (c.relationshipId)}
    {@const name = nameOf(c.coach)}
    {@const note = clientPaymentNote(noNote(c.payment), c.status, name)}
    {@const problem = note && (note.tone !== "ok" || c.payment?.billing) ? note : null}
    {@const m = manage[c.relationshipId]}
    <section class="flex items-center gap-3.5 border-b border-border px-4 py-4">
      <span class="flex size-13 shrink-0 items-center justify-center rounded-full bg-muted text-xl font-semibold" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[17px] font-semibold">{name}</span>
        <span class="block text-[13px] text-muted-foreground">Your coach{c.since ? ` · since ${new Date(c.since).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}{c.status === "paused" ? " · paused" : ""}</span>
      </span>
      <Button onclick={() => void goto(`/messages/${c.relationshipId}?name=${encodeURIComponent(name)}`)}>Message</Button>
    </section>
    {#if m?.pausedUntil}
      <p role="status" class="mx-4 mt-3 rounded-lg bg-warning/10 px-3 py-2 text-xs leading-relaxed">{name} paused coaching until {fmt(Date.parse(m.pausedUntil))}. Payments and check-ins pause; your program keeps going.</p>
    {:else if m?.endsAt}
      <p role="status" class="mx-4 mt-3 rounded-lg bg-muted px-3 py-2 text-xs">Coaching with {name} ends {fmt(Date.parse(m.endsAt))}.</p>
    {/if}
    {#if c.away?.now}
      <!-- Canvas Z7: pinned while the coach is away. -->
      <div role="status" class="mx-4 mt-3 flex flex-col gap-1 rounded-lg bg-muted px-3 py-2.5">
        <span class="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{name} is away until {new Date(c.away.until).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
        {#if c.away.note}<span class="text-[13px] leading-relaxed">{c.away.note}</span>{/if}
      </div>
    {/if}
    {#if m?.change && !m.change.pays}
      <!-- Free or direct-pay: nothing is paid through LogIt, so it's answered here. -->
      <div role="status" class="mx-4 mt-3 flex flex-col gap-2 rounded-lg border border-primary/40 px-3 py-2.5">
        <span class="text-sm font-semibold">{name} suggests {m.change.packageName}</span>
        <span class="text-xs text-muted-foreground">Nothing changes unless you accept.</span>
        <Button size="sm" class="h-9 self-start" onclick={() => (offerFor = c)}>See the offer</Button>
      </div>
    {:else if m?.change || m?.payDue}
      <!-- Canvas K14: answering a change of package and paying happen on the web (W6). -->
      <div role="status" class="mx-4 mt-3 flex flex-col gap-2 rounded-lg border border-primary/40 px-3 py-2.5">
        <span class="text-sm font-semibold">{m.payDue ? `Time to pay for ${m.payDue.packageName}` : `${name} suggests ${m.change?.packageName}`}</span>
        <span class="text-xs text-muted-foreground">{m.payDue ? "Pay on the web; coaching carries on once it's paid." : "Nothing changes unless you accept. Accept or keep your package on the web."}</span>
        <Button size="sm" class="h-9 self-start" href="{WEB_URL}/my-coach" target="_blank" rel="noopener">{m.payDue ? "Pay on the web" : "See it on the web"}</Button>
      </div>
    {/if}
    {#if m?.quiet}
      <!-- Canvas Z2: the coach hasn't replied for a week. -->
      <div role="status" class="mx-4 mt-3 flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5">
        <span class="text-sm font-semibold">{name} hasn't replied for {m.quiet.days} days</span>
        <div class="flex gap-2">
          <Button size="sm" variant="outline" onclick={() => goto(`/messages/${c.relationshipId}?name=${encodeURIComponent(name)}`)}>Message again</Button>
          <Button size="sm" variant="destructive" disabled={busyId === c.relationshipId}
            onclick={() => act(c.relationshipId, async () => { await coachApi.stopCoaching(c.relationshipId, true); await refreshCoaches().catch(() => false); })}>{m.plan ? "Stop and get a refund" : "Stop coaching"}</Button>
        </div>
      </div>
    {/if}
    {#if problem}
      <!-- No price, no pay button and no link to pay: the app only says what's happening. -->
      <div role="status" class="mx-4 mt-3 flex flex-col gap-1 rounded-lg border px-3 py-2.5 {problem.tone === 'bad' ? 'border-destructive/30 bg-destructive/5' : 'border-border bg-muted/40'}">
        <span class="text-sm font-semibold">{problem.title}</span>
        <span class="text-xs leading-relaxed">{problem.body}</span>
      </div>
    {/if}
  {/each}

  {#if coach}
    {#if due.length}
      <section transition:reveal class="border-b border-border pb-1">
        <p class={label}>Due</p>
        {#each due as r (r.schedule.id + r.periodIndex)}
          <div class="flex min-h-14 items-center gap-3 px-4 py-2">
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{r.schedule.name}</span>
              <span class="block truncate text-[13px] text-muted-foreground">{r.state === "late" ? "Late" : r.dueMs ? `Due ${fmt(r.dueMs)}` : "Whenever you're ready"} · {r.schedule.questions.filter((q) => q.type !== "heading").length} questions</span>
            </span>
            <Button variant="outline" class="h-10" onclick={() => void goto(`/checkins/${r.schedule.id}`)}>{r.state === "draft" ? "Carry on" : "Fill in"}</Button>
          </div>
        {/each}
      </section>
    {/if}

    {#if program}
      <section class="border-b border-border pb-1">
        <p class={label}>Your program</p>
        <button type="button" class={row} onclick={() => void goto(`/programs/${program!.program.id}`)}>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium">{program.program.name}</span>
            <span class="block truncate text-[13px] text-muted-foreground">{weekLine(program).replace(/^./, (c) => c.toUpperCase())}{program.weekType ? ` · ${program.weekType.label}` : program.stretch ? ` · ${program.stretch}` : ""}{program.next ? ` · ${program.next.day.name?.trim() || "next day"} next` : ""}</span>
          </span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      </section>
    {:else}
      <section class="border-b border-border pb-1">
        <p class={label}>Your program</p>
        {#if upcoming}
          <button type="button" class={row} onclick={() => void goto(`/programs/${upcoming!.id}`)}>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{upcoming.name}</span>
              <span class="block truncate text-[13px] text-muted-foreground">{upcoming.startsAtMs ? `Week 1 starts ${new Date(upcoming.startsAtMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}` : "Start it from Today when you're ready"}</span>
            </span>
            <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
          </button>
        {:else}
          <p class="px-4 py-3 text-[13px] text-muted-foreground">Waiting for {first} to send your program. It comes here and on Home.</p>
        {/if}
      </section>
    {/if}

    {#if habits.length}
      <section class="border-b border-border pb-1">
        <p class={label}>Habits from {first}</p>
        {#each habits as h (h.name)}
          <button type="button" class="{row} border-t border-border first-of-type:border-t-0" onclick={() => void goto("/habits")}>
            <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium">{h.name}</span><span class="block text-[13px] text-muted-foreground">{h.line}</span></span>
            <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
          </button>
        {/each}
      </section>
    {/if}

    <section class="border-b border-border pb-1">
      <p class={label}>Check-ins</p>
      {#if replied}
        <button type="button" class={row} onclick={() => void goto("/checkins")}>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium">{replied.schedule.name} · {fmt(replied.periodStartMs)}</span>
            <span class="block truncate text-[13px] text-muted-foreground"><span class="text-success">{first} replied</span> · "{replied.review?.reply}"</span>
          </span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      {/if}
      <button type="button" class="{row} border-t border-border first-of-type:border-t-0" onclick={() => void goto("/checkins")}>
        <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">All check-ins</span><span class="block text-[13px] text-muted-foreground">What you sent and what {first} said</span></span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </button>
    </section>
  {/if}

  {#if requests.length}
    <section class="border-b border-border pb-1">
      <p class={label}>You asked</p>
      {#each requests as r (r.relationshipId)}
        {@const name = nameOf(r.coach)}
        <!-- R5: a request is its conversation, where it can be withdrawn. -->
        <a href="/messages/request/{r.relationshipId}?name={encodeURIComponent(name)}" class={row}>
          <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">{name}</span><span class="block text-[13px] text-muted-foreground">Coach request · {sentLine(r, Date.now())}</span></span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </a>
      {/each}
      {#if coach}<p class="px-4 pb-3 text-xs text-muted-foreground">{first} can't see your {requests.length === 1 ? "request" : "requests"}.</p>{/if}
    </section>
  {/if}

  {#each coaches as c (c.relationshipId)}
    {@const name = nameOf(c.coach)}
    {@const short = firstOf(c.coach)}
    {@const note = clientPaymentNote(noNote(c.payment), c.status, name)}
    <section class="pb-1" aria-label="Your coaching with {name}">
      <p class={label}>Your coaching{coaches.length > 1 ? ` with ${short}` : ""}</p>
      <button type="button" class={row} onclick={() => (sharingFor = c)}>
        <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">What {short} can see</span><span class="block truncate text-[13px] text-muted-foreground">{sharingLine(c.sharing ?? SHARE_ALL)}</span></span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </button>
      {#if note?.tone === "ok" && c.payment}
        <button type="button" class="{row} border-t border-border" onclick={() => (planFor = c)}>
          <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">Your plan with {short}</span><span class="block truncate text-[13px] text-muted-foreground">{note.title}</span></span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      {/if}
      <div class="px-4 py-3">
        {#if confirmStop === c.relationshipId}
          {@const plan = manage[c.relationshipId]?.plan}
          {@const theirs = $assignedPrograms.find((p) => !p.archived && p.coachId === c.coach.id) ?? null}
          <!-- Mock-up F14 (round 27): a question, and Cancel, not "Keep" under "Keep <program>". -->
          <div transition:reveal>
            <p class="pb-1 text-[17px] font-bold">Stop coaching with {short}?</p>
            <p class="pb-2 text-xs text-muted-foreground">
              {plan && plan.interval === "month" && plan.state === "paid" && plan.paidUntil && Date.parse(plan.paidUntil) > Date.now()
                ? `Your plan stops renewing. Coaching carries on until ${new Date(plan.paidUntil).toLocaleDateString(undefined, { day: "numeric", month: "short" })}, the end of what you paid for.`
                : `${name} stops seeing your data. Your own workouts, food and weigh-ins stay; check-ins, habits and meal plans from ${short} leave your app.`}
            </p>
            {#if theirs}
              <!-- J16: the program they were following stays, as their own plan (on unless they switch it off). -->
              <div class="mb-2 flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <span class="flex flex-col">
                  <span class="text-sm font-medium">Keep {theirs.name}</span>
                  <span class="text-xs text-muted-foreground">As your own plan, with {short}'s numbers</span>
                </span>
                <Switch checked={keepTheirs} label="Keep {theirs.name} as your own plan" onchange={(v: boolean) => (keepTheirs = v)} />
              </div>
            {/if}
            <div class="flex gap-2">
              <Button variant="destructive" class="h-11" disabled={busyId === c.relationshipId} onclick={() => void stop(c)}>Stop coaching</Button>
              <Button variant="outline" class="h-11" onclick={() => (confirmStop = null)}>Cancel</Button>
            </div>
          </div>
        {:else}
          <Button variant="outline" class="h-11 text-destructive" onclick={() => { keepTheirs = true; confirmStop = c.relationshipId; }}>Stop coaching with {short}</Button>
        {/if}
      </div>
    </section>
  {/each}

  {#if !coaches.length}
    <!-- No coach (never had one, or just left one): the way to one (bug hunt 10.8, canvas A3). -->
    <section class="flex flex-col gap-2.5 px-4 pt-6">
      <p class="text-[15px] font-semibold">Have a coach?</p>
      <p class="text-[13px] leading-relaxed text-muted-foreground">{isNativePlatform() ? "Scan their QR code or type their code." : "Type their code."} Or open their link and tap Ask to be coached.</p>
      <div class="grid {isNativePlatform() ? 'grid-cols-2' : 'grid-cols-1'} gap-2">
        {#if isNativePlatform()}
          <Button variant="outline" class="h-12" onclick={() => void goto("/onboarding/coach?scan=1")}><ScanLine class="size-4" aria-hidden="true" />Scan QR</Button>
        {/if}
        <Button variant="outline" class="h-12" onclick={() => void goto("/onboarding/coach")}>Type a code</Button>
      </div>
    </section>
  {/if}
{/if}

{#if accepting}
  {@const inv = accepting}
  <BottomSheet label="What {firstOf(inv.coach)} can see" onclose={() => (accepting = null)}>
    <h2 class="px-4 text-[17px] font-semibold">What {firstOf(inv.coach)} can see</h2>
    <p class="px-4 pb-2 pt-1 text-[13px] text-muted-foreground">Change it any time in My coach. Switching one off hides it from {firstOf(inv.coach)} straight away, past entries too.</p>
    <SharingList sharing={acceptSharing} disabled={busyId === inv.relationshipId} onchange={(s) => (acceptSharing = s)} />
    {#snippet footer()}
      <div class="grid grid-cols-2 gap-2 pt-1">
        <Button variant="outline" class="h-12" onclick={() => (accepting = null)}>Back</Button>
        <Button class="h-12" disabled={busyId === inv.relationshipId} onclick={() => void accept(inv)}>Accept {firstOf(inv.coach)}</Button>
      </div>
    {/snippet}
  </BottomSheet>
{/if}

{#if sharingFor}
  {@const c = sharingFor}
  <BottomSheet label="What {firstOf(c.coach)} can see" onclose={() => (sharingFor = null)}>
    <h2 class="px-4 text-[17px] font-semibold">What {firstOf(c.coach)} can see</h2>
    <p class="px-4 pb-2 pt-1 text-[13px] text-muted-foreground">Switching one off hides it from {firstOf(c.coach)} straight away, past entries too.</p>
    <SharingList sharing={c.sharing ?? SHARE_ALL} onchange={(s) => changeSharing(c, s)} />
    {#snippet footer()}
      <div class="pt-1"><Button class="h-12 w-full" onclick={() => (sharingFor = null)}>Done</Button></div>
    {/snippet}
  </BottomSheet>
{/if}

<!-- Google Play payments policy: a direct-pay package shows no price, period or how-to-pay text here; the website has them. -->
{#if offerFor && manage[offerFor.relationshipId]?.change}
  {@const c = offerFor}
  {@const ch = manage[c.relationshipId]!.change!}
  {@const coachFirst = firstOf(c.coach)}
  {@const direct = ch.billing === "direct"}
  <BottomSheet label="{coachFirst}'s offer" onclose={() => (offerFor = null)}>
    <div class="flex flex-col gap-3 px-4 pb-2">
      <h2 class="text-[17px] font-semibold">{coachFirst}'s offer</h2>
      <p class="text-[13px] text-muted-foreground">{nameOf(c.coach)} would like to move you to</p>
      <div class="flex flex-col gap-1 rounded-xl border border-border p-3.5">
        <span class="break-words text-[17px] font-semibold">{ch.packageName}</span>
        {#if ch.billing === "free"}<span class="text-[15px] font-medium">Free</span>{/if}
        {#if ch.packageDescription}<span class="break-words text-[13px] text-muted-foreground">{ch.packageDescription}</span>{/if}
      </div>
      {#if direct}
        <p class="text-[14px]">You arrange payment with {coachFirst} directly. LogIt doesn't take payment.</p>
        <Button variant="outline" class="h-11" disabled={opening} onclick={() => void seeDetails()}>See the details</Button>
      {/if}
      <p class="text-[13px] text-muted-foreground">Until you accept, nothing changes{c.payment?.packageName ? `: you stay on ${c.payment.packageName}${c.payment.billing === "free" ? " (free)" : ""}` : ""}.</p>
    </div>
    {#snippet footer()}
      <div class="flex flex-col gap-2 pt-1">
        <Button class="h-12" disabled={busyId === c.relationshipId}
          onclick={() => act(c.relationshipId, async () => { await coachPaymentsApi.answerPackageChange(c.relationshipId, ch.offerId, true); offerFor = null; await refreshCoaches().catch(() => false); })}>Accept</Button>
        <Button variant="outline" class="h-12" disabled={busyId === c.relationshipId}
          onclick={() => act(c.relationshipId, async () => { await coachPaymentsApi.answerPackageChange(c.relationshipId, ch.offerId, false); offerFor = null; })}>Not now</Button>
        <Button variant="ghost" class="h-12" onclick={() => void goto(`/messages/${c.relationshipId}?name=${encodeURIComponent(nameOf(c.coach))}`)}>Message {coachFirst}</Button>
      </div>
    {/snippet}
  </BottomSheet>
{/if}

{#if planFor && planFor.payment}
  {@const c = planFor}
  {@const pay = planFor.payment}
  {@const note = clientPaymentNote(noNote(c.payment), c.status, nameOf(c.coach))}
  <BottomSheet label="Your plan with {firstOf(c.coach)}" onclose={() => (planFor = null)}>
    <div class="flex flex-col gap-1.5 px-4 pb-2">
      <h2 class="text-[17px] font-semibold">Your plan with {firstOf(c.coach)}</h2>
      {#if note}<p class="text-[15px]">{note.title}</p><p class="text-[13px] text-muted-foreground">{note.body}</p>{/if}
      {#if pay.canStop}
        <Button variant="outline" class="mt-2 h-11 self-start" disabled={busyId === c.relationshipId}
          onclick={() => act(c.relationshipId, async () => { await coachPaymentsApi.stopMyPlan(c.relationshipId, !pay.stopsAtPeriodEnd); planFor = null; })}>{pay.stopsAtPeriodEnd ? "Keep my plan going" : "Stop paying at the end of the month"}</Button>
      {/if}
    </div>
  </BottomSheet>
{/if}
