<!-- The end of a coach's program on Home (decision 8, canvas YQ1qdF7ANDdCMrQ1dSwN3K, approved 2026-11-30).
     Coaching carries on (8a): what they did, the coach sends what's next, and something to train meanwhile.
     A one-off package that ended with it (8b): says so and what the coach's payment rule means; keeping
     the program as their own plan comes first. Never a price or a way to pay (app store rules). -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { get } from "svelte/store";
  import { Check } from "lucide-svelte";
  import { toast } from "$lib/components/ui/sonner/index";
  import { profile } from "$lib/stores/profile.store";
  import { splits } from "$lib/stores/splits.store";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { startEmptyWorkout } from "$lib/features/session/startWorkout";
  import { setAccountItem } from "$lib/data/accountStorage";
  import { coachFor, coachPayment } from "./coachCache.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { keepProgramAsPlan } from "./keepProgram";
  import { programWeeksDiffer } from "@logit/core/domain/programToSplit";
  import FollowProgramSheet from "$lib/features/blocks/FollowProgramSheet.svelte";
  import { blockNow, saveBlock } from "$lib/features/blocks/blocksStore";
  import { blockTitle, resumeBlock } from "@logit/core/domain/mesocycle";
  import type { ProgramEnd } from "@logit/core/domain/programEnd";

  let { end, onchosen }: { end: ProgramEnd; onchosen: () => void } = $props();

  // The lifter's own block that waited while the program ran (B9).
  const waitingBlock = $derived.by(() => {
    const t = $blockNow;
    if (!t || t.status !== "paused" || t.block.pausedFor !== "coach") return null;
    return { t, title: blockTitle(t.block), week: t.number, of: t.of };
  });
  async function backToBlock() {
    const w = waitingBlock;
    if (!w) return;
    const b = w.t.block;
    if (b.plan.kind === "split" && b.plan.splitId !== $activeSplit?.id) await splits.setActive(b.plan.splitId);
    await saveBlock(resumeBlock(b, Date.now()));
    toast(`Back to your ${w.title}: week ${w.week}`);
    chosen();
  }

  const coach = $derived(coachFor(end.program.coachId));
  const pay = $derived(coachPayment(end.program.coachId));
  const name = $derived(coach?.name ?? pay?.name ?? "your coach");
  const first = $derived(name.split(" ")[0] ?? name);
  // A one-off package that's over, or coaching paused: the package ended with the program.
  const packageEnded = $derived(pay?.status === "paused" || (pay?.payment?.interval === "once" && pay.payment.state === "ended"));
  const paused = $derived(pay?.status === "paused");
  const actionAt = $derived(pay?.payment?.actionAt ? new Date(pay.payment.actionAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : null);
  const weeks = $derived(end.program.weeks.length);
  const ownPlan = $derived(
    $splits.filter((s) => !s.archived && s.days.some((d) => !d.rest)).sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0))[0] ?? null,
  );

  /** Seen: chosen something, so the card goes. */
  function chosen() {
    setAccountItem(`logit:program-end-seen:${end.program.id}`, "1");
    onchosen();
  }

  let following = $state(false);
  const differ = $derived(end.program.weeks.length > 1 && programWeeksDiffer(end.program));
  async function keepAsPlan() {
    const last = Math.max(...end.program.weeks.map((w) => w.weekNumber));
    toast(`${await keepProgramAsPlan(end.program, last)} is your plan now`);
    chosen();
  }

  async function usePlan(id: string) {
    await splits.setActive(id);
    chosen();
  }

  async function empty() {
    chosen();
    await startEmptyWorkout();
  }
</script>

<section aria-labelledby="program-end-h" class="flex flex-col gap-3.5">
  {#if packageEnded}
    <div class="flex flex-col gap-1">
      <h2 id="program-end-h" class="text-xl font-bold tracking-tight">Your {pay?.payment?.packageName ?? "package"} with {first} has ended</h2>
      <span class="text-[13px] text-muted-foreground">{end.program.name} was its last block · {end.sessionsDone} of {end.sessionsPlanned} sessions</span>
    </div>
  {:else}
    <div class="flex items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"><Check class="h-[18px] w-[18px]" aria-hidden="true" /></span>
      <div class="flex min-w-0 flex-col">
        <h2 id="program-end-h" class="text-xl font-bold tracking-tight">{end.program.name} is done</h2>
        <span class="text-[13px] text-muted-foreground">From {name} · {weeks} {weeks === 1 ? "week" : "weeks"} · {end.sessionsDone} of {end.sessionsPlanned} sessions</span>
      </div>
    </div>
  {/if}

  {#if end.best.length}
    <div class="flex flex-col gap-1.5">
      <span class="text-[13px] font-semibold text-muted-foreground">Best sets</span>
      {#each end.best as b (b.exerciseName)}
        <div class="flex justify-between gap-3 text-[15px]"><span class="truncate">{b.exerciseName}</span><span class="shrink-0 font-semibold tabular-nums">{formatWeight(b.weight, $profile.weightUnit)} × {b.reps}</span></div>
      {/each}
    </div>
  {/if}

  <div class="flex flex-col gap-2 border-t border-border pt-3">
    {#if packageEnded}
      <p class="text-sm">Ask {first} how to carry on.{#if paused} Coaching is paused; {first} can’t see your new workouts while it is.{:else if actionAt} If it’s not sorted, coaching {pay?.payment?.rule === "end" ? "ends" : "pauses"} on {actionAt}.{/if}</p>
      <p class="text-xs text-muted-foreground">Your workouts, your history and this program stay yours either way.</p>
    {:else}
      <p class="text-sm">{first} will send what’s next.</p>
    {/if}
    {#if coach && !paused}
      <button type="button" class="h-12 rounded-[10px] {packageEnded ? 'border border-border' : 'bg-primary text-primary-foreground'} text-[15px] font-semibold"
        onclick={() => void goto(`/messages/${coach.relationshipId}?name=${encodeURIComponent(coach.name)}`)}>Message {first}</button>
    {/if}
  </div>

  <div class="flex flex-col gap-2.5 rounded-[14px] border border-border p-3.5">
    <h3 class="text-[15px] font-semibold">{packageEnded ? "Keep training" : "Until then"}</h3>
    {#if waitingBlock}
      <!-- B9: the lifter's own block, paused while the program ran, offered back first. -->
      <button type="button" onclick={() => void backToBlock()} class="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl bg-primary px-3.5 py-2.5 text-left text-[15px] font-semibold text-primary-foreground">
        Back to your {waitingBlock.title}
        <span class="text-[13px] font-normal text-primary-foreground/75">Week {waitingBlock.week} of {waitingBlock.of}, planned from your numbers now</span>
      </button>
    {/if}
    {#if differ}
      <!-- B33: weeks that differ run as written, as a block. -->
      <button type="button" onclick={() => (following = true)} class="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl border border-border px-3.5 py-2.5 text-left text-[15px] font-semibold">
        Follow {end.program.name} as your block
        <span class="text-[13px] font-normal text-muted-foreground">All {end.program.weeks.length} weeks as written, weights from your numbers now</span>
      </button>
    {/if}
    <button type="button" onclick={() => void keepAsPlan()}
      class="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl px-3.5 py-2.5 text-left text-[15px] font-semibold {packageEnded ? 'bg-primary text-primary-foreground' : 'border border-border'}">
      {packageEnded ? `Keep ${end.program.name} as your plan` : `Carry on with ${end.program.name}`}
      <span class="text-[13px] font-normal {packageEnded ? 'text-primary-foreground/75' : 'text-muted-foreground'}">{packageEnded ? "The same days, planned on from where you are" : `Your own plan, weights going on from where you are, until ${first} sends more`}</span>
    </button>
    {#if ownPlan && ownPlan.id !== $activeSplit?.id}
      <div class="flex items-center justify-between gap-2.5 rounded-xl border border-border px-3.5 py-2.5">
        <span class="flex min-w-0 flex-col"><span class="text-[13px] text-muted-foreground">One of your plans</span><span class="truncate text-[15px] font-semibold">{ownPlan.name}</span></span>
        <button type="button" class="h-10 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-semibold" onclick={() => void usePlan(ownPlan.id)}>Use it</button>
      </div>
    {/if}
    <div class="grid grid-cols-2 gap-2.5">
      <button type="button" class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border border-border px-2 py-2 text-sm font-semibold" onclick={() => void goto("/programs/browse")}>
        Find a plan<span class="text-xs font-normal text-muted-foreground">LogIt’s, or make one</span>
      </button>
      <button type="button" class="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border border-border px-2 py-2 text-sm font-semibold" onclick={() => void empty()}>
        Empty workout<span class="text-xs font-normal text-muted-foreground">Train your own way</span>
      </button>
    </div>
  </div>
</section>

{#if following}<FollowProgramSheet bind:open={following} program={end.program} from="From {name}" onchosen={chosen} />{/if}
