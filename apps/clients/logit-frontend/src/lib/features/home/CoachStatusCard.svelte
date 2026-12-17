<!-- Round 30, canvas B2 + B3: Home says where coaching stands. Just joined a coach whose program hasn't
     started (or hasn't come yet): "You're coached by Pat" and when week 1 starts. A request still out:
     "Waiting for Pat", with Message and Cancel. An open offer has its own card (OfferCard). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { popIn } from "$lib/transitions";
  import { authStore } from "$lib/api/authStore.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Badge } from "$lib/components/ui/badge";
  import { toast } from "$lib/components/ui/sonner";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { coachApi, type CoachRelationship, type MyCoachingRequest } from "@logit/core/api/coachApi";
  import { getProgramProgress, type CoachProgram } from "@logit/core/domain/CoachProgram";
  import { firstName, offerStateNow } from "@logit/core/domain/coachRequest";

  const DAY = 86_400_000;
  /** A coach with no program yet is news for the first two weeks, not for ever. */
  const NEW_FOR = 14 * DAY;

  let coached = $state<{ coach: CoachRelationship; program: CoachProgram | null; startsAtMs: number | null } | null>(null);
  let waiting = $state<MyCoachingRequest | null>(null);
  let confirmCancel = $state(false);

  onMount(async () => {
    if (!authStore.isAuthenticated) return;
    const now = Date.now();
    const [coaches, requests, programs] = await Promise.all([
      coachApi.listCoaches().catch(() => [] as CoachRelationship[]),
      coachApi.listMyRequests().catch(() => [] as MyCoachingRequest[]),
      assignedPrograms.refresh(),
    ]);
    waiting = requests.find((r) => !r.closed && !(r.offer && offerStateNow(r.offer, now) === "open")) ?? null;
    const coach = coaches.find((c) => c.status !== "paused");
    if (!coach) return;
    const theirs = programs.filter((p) => !p.archived && (!p.coachId || p.coachId === coach.coach.id));
    // Running (or done) already: the Today card has it.
    if (theirs.some((p) => !["not-started", "scheduled"].includes(getProgramProgress(p, now).status))) return;
    const next = theirs.map((p) => ({ p, progress: getProgramProgress(p, now) })).sort((a, b) => startOf(a.progress) - startOf(b.progress))[0];
    if (next) coached = { coach, program: next.p, startsAtMs: next.progress.status === "scheduled" ? next.progress.startsAtMs : null };
    else if (coach.since && now - Date.parse(coach.since) < NEW_FOR) coached = { coach, program: null, startsAtMs: null };
  });

  const startOf = (p: ReturnType<typeof getProgramProgress>) => (p.status === "scheduled" ? p.startsAtMs : Infinity);
  const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const nameOf = (u: { displayName?: string | null; username: string }) => u.displayName || u.username;

  async function cancel() {
    const r = waiting;
    if (!r) return;
    try {
      await coachApi.withdrawMyRequest(r.relationshipId);
      waiting = null;
      toast.success(r.stage === "waiting" ? `You've left ${firstName(nameOf(r.coach))}'s waiting list` : "Request withdrawn");
    } catch {
      toast.error("Couldn't do that. Try again.");
    }
  }
</script>

{#if coached}
  {@const coach = nameOf(coached.coach.coach)}
  {@const first = firstName(coach)}
  {@const p = coached.program}
  <section in:popIn class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4" aria-labelledby="coached-card-title">
    <div class="flex items-center gap-3">
      <span class="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted font-semibold" aria-hidden="true">{coach.charAt(0).toUpperCase()}</span>
      <span class="flex min-w-0 flex-col">
        <h2 id="coached-card-title" class="text-[17px] font-semibold">You're coached by {first}</h2>
        <span class="truncate text-[13px] text-muted-foreground">{p ? `${p.name} · ${p.weeks.length} ${p.weeks.length === 1 ? "week" : "weeks"}` : "No program yet"}</span>
      </span>
    </div>
    <p class="text-[14px] leading-relaxed">
      {#if coached.startsAtMs}Week 1 starts <b class="font-semibold">{day(coached.startsAtMs)}</b>. Until then train as you like; it all counts.
      {:else if p}Start week 1 from Today when you're ready.
      {:else}{first} sends your program here. Until then train as you like; it all counts.{/if}
    </p>
    <div class="grid grid-cols-2 gap-2">
      {#if p}<Button variant="outline" onclick={() => void goto(`/programs/${p.id}`)}>See the program</Button>
      {:else}<Button variant="outline" onclick={() => void goto("/my-coach")}>Open My coach</Button>{/if}
      <Button variant="outline" onclick={() => void goto(`/messages/${coached!.coach.relationshipId}?name=${encodeURIComponent(coach)}`)}>Message {first}</Button>
    </div>
  </section>
{/if}

{#if waiting}
  {@const coach = nameOf(waiting.coach)}
  {@const first = firstName(coach)}
  <section in:popIn class="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4" aria-labelledby="waiting-card-title">
    <div class="flex items-center gap-2">
      <Badge variant="outline">Waiting</Badge>
      <h2 id="waiting-card-title" class="text-[17px] font-semibold">Waiting for {first}</h2>
    </div>
    <p class="text-[14px] leading-relaxed text-muted-foreground">
      {#if waiting.stage === "waiting"}
        You're on {first}'s waiting list{waiting.waitingSince ? ` since ${day(Date.parse(waiting.waitingSince))}` : ""}.{waiting.expectSpots ? ` ${first} expects spots in ${waiting.expectSpots}.` : ""} Train as usual meanwhile.
      {:else}
        You asked on {day(Date.parse(waiting.requestedAt))}.{waiting.answers?.length ? ` ${first} has your answers.` : ""} Train as usual meanwhile; {first} sees it all once you join.
      {/if}
    </p>
    <div class="grid grid-cols-2 gap-2">
      <Button variant="outline" onclick={() => void goto(`/messages/request/${waiting!.relationshipId}?name=${encodeURIComponent(coach)}`)}>Message {first}</Button>
      <Button variant="outline" class="text-destructive hover:text-destructive" onclick={() => (confirmCancel = true)}>{waiting.stage === "waiting" ? "Leave the list" : "Cancel request"}</Button>
    </div>
  </section>
  <ConfirmDialog open={confirmCancel} onOpenChange={(o) => (confirmCancel = o)}
    title={waiting.stage === "waiting" ? `Leave ${first}'s waiting list?` : "Cancel your request?"}
    description={`${first} is told. You can ask again later.`} confirmLabel={waiting.stage === "waiting" ? "Leave" : "Cancel request"} cancelLabel="Keep it" onConfirm={cancel} />
{/if}
