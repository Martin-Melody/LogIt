<!-- The lifter's own block on Home: the week's type and what it changes, with Why? (B1, B2, B24); back after a
     break (B8); paused while a coach's program runs (B9, B26); no split: the block line (B47); no plan and no
     block: an easier week offered after five busy weeks (B58), then set (B60). -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { slide } from "svelte/transition";
  import WhyWeekSheet from "./WhyWeekSheet.svelte";
  import BlockSetupSheet from "./BlockSetupSheet.svelte";
  import PausedBlockSheet from "./PausedBlockSheet.svelte";
  import { remindBlock } from "./blockReminders";
  import AutoSetsCard from "./AutoSetsCard.svelte";
  import DeloadProposal from "./DeloadProposal.svelte";
  import { localInbox } from "$lib/features/inbox/localInbox";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { getAllExerciseProgressStories } from "@logit/core/usecases/progression/getAllExerciseProgressStories";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { isEasierWeek } from "@logit/core/domain/weekTypes";
  import { workoutWeek } from "@logit/core/domain/workout";
  import { addWeeks } from "@logit/core/domain/time";
  import { deloadProposal, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { attempts, seasonView, weeksToMeet } from "@logit/core/domain/season";
  import SeasonWelcomeBack from "./SeasonWelcomeBack.svelte";
  import { estimatesFrom } from "@logit/core/domain/programPlan";
  import { liftTrend } from "@logit/core/domain/goals";
  import { formatWeight } from "@logit/core/domain/units";
  import { profile } from "$lib/stores/profile.store";
  import { loadReview, nextRound } from "./review";
  import { getSetsSettings } from "./trainingPrefs";
  import { blockNow, blocks, loadBlocks, refreshBlockNow, saveBlock, deleteBlock } from "./blocksStore";
  import {
    blockTitle, easeBackIn, easierWeek, easierWeekDue, endBlock, everyNthWeek, mondayOf, pauseBlock, repeatIfDue, resumeBlock, shouldPauseForBreak,
  } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel, weekTypeText } from "@logit/core/domain/weekTypes";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  const { coached = false, coachName = "your coach", split = null, sessions = [], part = "cards" }: {
    /** "cards": the top of the Today card (a break, a coach, done, an offer; the no-split week). "tag": the
     * week's type under the day's name (B1, B2). */
    part?: "cards" | "tag";
    /** A coach's program leads Home: the lifter's own block waits (B9). */
    coached?: boolean;
    coachName?: string;
    split?: WorkoutSplit | null;
    sessions?: WorkoutSession[];
  } = $props();

  const WEEK = 7 * 86_400_000;
  const DISMISS = "logit:blocks:easierOfferDismissedAt";
  let why = $state(false);
  let manage = $state(false);
  let every = $state(false);
  let busy = $state(false);

  $effect(() => { void loadBlocks(); });
  // Deload when needed (B12): asks when the block's main lifts stop, or after six weeks; also in the inbox (B27).
  let stories = $state<{ exerciseName: string; status: string; statusDetail: string }[]>([]);
  $effect(() => {
    if (part !== "cards" || t?.block.planner.prefs?.deload !== "when-needed") return;
    void getAllExerciseProgressStories(getProgressionDeps()).then((s) => (stories = s)).catch(() => {});
  });
  const proposal = $derived.by(() => {
    if (!t || coached || part !== "cards") return null;
    const main = blockSoFar(t.block, sessions).lifts.map((l) => l.name);
    const lastEasy = sessions.filter((s) => isEasierWeek(workoutWeek(s))).map((s) => s.startedAtMs).sort((a, b) => b - a)[0] ?? null;
    return deloadProposal(t, stories, main, lastEasy, Date.now());
  });
  $effect(() => {
    const p = proposal, cur = t;
    if (!p || !cur) return;
    localInbox.addOnce({ id: `block:${cur.block.id}:deload-ask:${cur.number}`, kind: "block", blockId: cur.block.id, action: "deload", week: cur.number,
      exerciseName: "Time for an easier week?", text: `${p.reason} Make next week a deload?`, createdAtMs: Date.now(), read: false });
  });

  // Deload week starts Monday, Block done (B27): inbox entries and phone reminders.
  $effect(() => { if (part !== "cards") return; const cur = t; void remindBlock(cur, cur ? blockTitle(cur.block, splitName) : ""); });

  const now = Date.now();
  const t = $derived($blockNow);
  const splitName = $derived(t?.block.plan.kind === "split" && split?.id === t.block.plan.splitId ? split.name : undefined);
  const title = $derived(t ? blockTitle(t.block, splitName) : "");
  const lastWorkoutMs = $derived(sessions.filter((s) => s.endedAtMs).map((s) => s.startedAtMs).sort((a, b) => b - a)[0] ?? null);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const nextType = $derived(t && t.status === "running" ? t.block.weeks[t.number] ?? null : null);
  const doneThisWeek = $derived(sessions.filter((s) => s.endedAtMs && s.startedAtMs >= mondayOf(now)).length);

  // The block waits on its own: for a break (B8), or while a coach's program runs (B9). A block set to repeat
  // starts its next round when it's done.
  $effect(() => {
    const cur = t;
    if (!cur || busy || part !== "cards") return;
    const b = cur.block;
    let change = null as null | Promise<void>;
    if (coached && cur.status === "running" && b.plan.kind === "split") change = saveBlock(pauseBlock(b, Date.now(), "coach"));
    else if (!coached && shouldPauseForBreak(b, lastWorkoutMs, Date.now())) change = saveBlock(pauseBlock(b, (lastWorkoutMs ?? Date.now()) + 86_400_000, "break"));
    else {
      const r = repeatIfDue(b, Date.now());
      // A block set to repeat starts its next round; with "Adjust automatically", next block's sets come too (B56).
      if (r) change = (async () => {
        await saveBlock(r.ended);
        const rev = getSetsSettings().mode === "auto" ? await loadReview(b.id).catch(() => null) : null;
        await saveBlock(rev ? { ...nextRound(rev, Date.now(), true), startedAtMs: r.next.startedAtMs } : r.next);
      })();
    }
    if (change) { busy = true; void change.finally(() => { busy = false; void refreshBlockNow(); }); }
  });

  async function pickUp() {
    if (!t) return;
    await saveBlock(resumeBlock(t.block, Date.now(), split, sessions));
    toast(`${title}: week ${t.number}`);
  }
  async function easeIn() {
    if (!t) return;
    await saveBlock(easeBackIn(t.block, Date.now(), split, sessions));
    toast("An Intro week first, load −10%. The block ends a week later.");
  }
  async function end() {
    if (!t) return;
    const b = t.block;
    await saveBlock(endBlock(b, Date.now()));
    void goto(`/blocks/${b.id}`);
  }

  // No plan, no block: an easier week after five busy weeks (B58), unless "Not now" in the last four weeks.
  const offer = $derived(!t && !split && !coached && easierWeekDue(sessions, now)
    && (typeof localStorage === "undefined" || now - Number(localStorage.getItem(DISMISS) ?? 0) > 4 * WEEK));
  const set = $derived(t && t.block.plan.kind === "none" && t.status === "upcoming" && t.block.weeks.length === 1 ? t : null);
  async function makeEasier() {
    const b = easierWeek(Date.now());
    await saveBlock(b);
  }
  function notNow() { localStorage.setItem(DISMISS, String(Date.now())); void refreshBlockNow(); offerHidden = true; }
  let offerHidden = $state(false);
  async function undoEasier() { if (set) { await deleteBlock(set.block); toast("No easier week, then"); } }
  const fiveWeek = $derived(set ? everyNthWeek(set.block, 5, now) : null);
  // Seasons (B36, B37).
  function seasonLine(se: NonNullable<Mesocycle["season"]>): string {
    const weeks = weeksToMeet(Date.now(), se.dateMs);
    // A meet reads "Meet in 12 weeks" (board F3), not the bare date.
    const what = se.aim.kind === "event" ? se.aim.title : se.aim.kind === "goal" ? se.aim.text : se.aim.kind === "meet" ? "Meet" : new Date(se.dateMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    return weeks <= 0 ? `${what} ${new Date(se.dateMs).toLocaleDateString(undefined, { weekday: "long" }) === new Date().toLocaleDateString(undefined, { weekday: "long" }) ? "today" : `on ${new Date(se.dateMs).toLocaleDateString(undefined, { weekday: "long" })}`}${se.aim.kind === "event" && se.aim.group ? ` · ${se.aim.group}` : ""}` : `${what} in ${weeks} ${weeks === 1 ? "week" : "weeks"}`;
  }
  const season = $derived(part === "cards" && t?.block.season ? seasonView($blocks, t.block.season.id, now) : null);
  const openers = $derived.by(() => {
    if (t?.block.season?.part !== "meet") return [];
    const est = estimatesFrom(sessions, Date.now());
    return [["Squat", /\bsquat\b/i], ["Bench Press", /bench press/i], ["Deadlift", /^deadlift|conventional deadlift|sumo deadlift/i]].flatMap(([label, re]) => {
      const hit = [...est.entries()].find(([n]) => (re as RegExp).test(n) && !/split|goblet|romanian|front/i.test(n));
      const kg = hit ? liftTrend(sessions, hit[0], Date.now())?.nowKg : undefined; // the goal chart's estimate, as on the season page
      return kg ? [{ name: label as string, text: attempts(kg).map((kg) => formatWeight(kg, $profile.weightUnit, { withUnit: false })).join(" / ") + ` ${$profile.weightUnit}` }] : [];
    });
  });
</script>

{#if part === "cards" && t?.block.season && t.status !== "paused" && !coached}
  <!-- B36: the season this block is part of. -->
  <a href="/blocks/season/{t.block.season.id}" class="flex flex-col text-left" data-testid="season-line">
    <span class="text-[13px] font-semibold">{seasonLine(t.block.season)} ›</span>
  </a>
  <!-- F3: back after weeks off, the season carried on. -->
  {#if season}<SeasonWelcomeBack v={season} {sessions} />{/if}
{/if}
{#if part === "tag"}
  {#if t && t.status === "running" && !coached && t.block.plan.kind === "split"}
    {@render weekTag(t)}
  {/if}
{:else if t && t.status === "running" && t.block.season?.part === "meet" && !coached}
  <!-- B37: meet week, openers and rest. -->
  <div class="flex flex-col gap-1.5 rounded-xl bg-muted/60 px-3.5 py-3" data-testid="meet-week">
    <p class="text-[13px]"><span class="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">Meet week</span> A single at each of your openers, then rest until {new Date(t.block.season.dateMs).toLocaleDateString(undefined, { weekday: "long" })}.</p>
    {#each openers as o (o.name)}<p class="flex justify-between text-[13px]"><span>{o.name}</span><span class="tabular-nums text-muted-foreground">{o.text}</span></p>{/each}
    {#if openers.length}<p class="text-xs text-muted-foreground">Openers, second and third attempts from your expected max on the day.</p>
    {:else}<p class="text-xs text-muted-foreground">No heavy sets in the last 12 weeks to work openers out from. Open with a weight you'd get on a bad day.</p>{/if}
  </div>
{:else if t && proposal}
  <DeloadProposal {t} {proposal} />
{:else if t && (t.status === "running" || t.status === "upcoming") && !coached && t.block.setsNote && !t.block.setsNote.dismissed && t.block.setsNote.rows.length}
  <AutoSetsCard block={t.block} {splitName} />
{:else if t && t.status === "paused" && t.block.pausedFor === "coach" && coached}
  <!-- B9: the lifter's own block waits while the coach's program runs. -->
  <div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3.5 py-3" transition:slide={{ duration: 160 }}>
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="text-[15px] font-semibold">Your {title} is paused</span>
      <span class="text-[13px] text-muted-foreground">At week {t.number} of {t.of}, while {coachName}'s program runs. It's offered back when the program ends.</span>
    </div>
    <button type="button" class="h-11 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => (manage = true)}>Manage</button>
  </div>
{:else if t && t.status === "paused" && !coached}
  <!-- B8: back after a break. -->
  <div class="flex flex-col gap-3" transition:slide={{ duration: 160 }} data-testid="block-break">
    <span class="text-[13px] text-muted-foreground">{title} · waiting at week {t.number} of {t.of}</span>
    <div class="flex flex-col gap-1">
      <h2 class="text-2xl font-bold tracking-tight">{t.block.pausedFor === "coach" ? "Back to your block" : "Welcome back"}</h2>
      <p class="text-[14px]">{t.block.pausedFor === "coach" ? "Your coach's program is over. " : lastWorkoutMs ? `Your last workout was ${Math.round((now - lastWorkoutMs) / 86_400_000)} days ago. ` : ""}The block waited for you: nothing counts as missed.</p>
    </div>
    <button type="button" class="h-[52px] rounded-xl bg-primary text-base font-semibold text-primary-foreground" onclick={pickUp}>Pick up at week {t.number}</button>
    <button type="button" class="flex flex-col rounded-xl border border-border px-3.5 py-2.5 text-left" onclick={easeIn}>
      <b class="text-[14px] font-semibold">Ease back in first</b>
      <span class="text-[13px] text-muted-foreground">Adds one Intro week (load −10%) before week {t.number}. The block ends a week later.</span>
    </button>
    <button type="button" class="flex flex-col rounded-xl border border-border px-3.5 py-2.5 text-left" onclick={end}>
      <b class="text-[14px] font-semibold">End the block</b>
      <span class="text-[13px] text-muted-foreground">See how it went, then train {split ? "your split" : "your way"} without weeks.</span>
    </button>
  </div>
{:else if t && t.status === "running" && !coached && t.block.plan.kind === "none"}
  <div class="flex flex-col gap-1.5" data-testid="block-week">
    <!-- B47: no split; the week applies to whatever's logged. -->
    <span class="text-[13px] text-muted-foreground">{title} · week {t.number} of {t.of} · {doneThisWeek} {doneThisWeek === 1 ? "workout" : "workouts"} this week</span>
    {@render weekTag(t)}
  </div>
{:else if t && t.status === "upcoming" && !set && !coached}
  <p class="text-[13px] text-muted-foreground">{title} starts {fmt(t.block.startedAtMs!)} · {t.of} weeks</p>
{:else if t && t.status === "done" && !coached}
  <div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3.5 py-3">
    <span class="flex-1 text-[15px] font-semibold">{title} is done</span>
    <button type="button" class="h-11 shrink-0 rounded-[10px] border border-border px-3.5 text-sm font-medium" onclick={() => goto(`/blocks/${t!.block.id}`)}>How it went</button>
  </div>
{:else if set}
  <!-- B60: an easier week, set. -->
  <div class="flex flex-col gap-2 rounded-xl bg-muted/60 px-3.5 py-3" transition:slide={{ duration: 160 }}>
    <div class="flex flex-col"><span class="text-[15px] font-semibold">Next week is an easier week</span><span class="text-[13px] text-muted-foreground">{fmt(set.block.startedAtMs!)} to {fmt(addWeeks(set.block.startedAtMs!, 1) - 1)}</span></div>
    <p class="text-[13px]">Half the sets, same weights, on whatever you log. That's a deload: an easy week every so often so the hard weeks keep working.</p>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={undoEasier}>Undo</button>
      <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={() => (every = true)}>Do this every 5th week</button>
    </div>
  </div>
{:else if offer && !offerHidden}
  <!-- B58: no plan; five weeks running. -->
  <div class="flex flex-col gap-2 rounded-xl bg-muted/60 px-3.5 py-3" transition:slide={{ duration: 160 }} data-testid="easier-week-offer">
    <span class="text-[15px] font-semibold">An easier week?</span>
    <p class="text-[13px]">You've trained 5 weeks running, 3 or more times a week. Next week: half the sets, same weights, on whatever you log. Lifters who take one every few weeks tend to come back stronger.</p>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="h-11 rounded-[10px] bg-primary text-sm font-semibold text-primary-foreground" onclick={makeEasier}>Make it easier</button>
      <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={notNow}>Not now</button>
    </div>
  </div>
{/if}

{#snippet weekTag(cur: NonNullable<typeof t>)}
  {#if cur.type}
    <button type="button" class="flex items-start gap-2 text-left text-[13px]" onclick={() => (why = true)} aria-label="Why is this a {weekTypeLabel(cur.type)} week?" data-testid="block-week-type">
      <span class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold {cur.type.progression === 'pauses' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{weekTypeLabel(cur.type)}</span>
      <span>{weekTypeText(cur.type).replace(/^./, (c) => c.toUpperCase())}{cur.block.plan.kind === "none" ? ", on whatever you do this week" : ""}. <span class="font-medium">Why?</span></span>
    </button>
  {:else if nextType}
    <p class="flex items-start gap-2 text-[13px]"><span class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold {nextType.progression === 'pauses' ? 'bg-warning/15 text-warning' : 'bg-muted'}">{weekTypeLabel(nextType)}</span><span>Next week: {weekTypeText(nextType).replace(/^./, (c) => c.toLowerCase())}.</span></p>
  {/if}
{/snippet}

{#if t}<WhyWeekSheet bind:open={why} today={t} {splitName} />{/if}
{#if t && part === "cards"}
  <PausedBlockSheet bind:open={manage} block={t.block} week={t.number} {coachName} {title} />
{/if}
{#if set && fiveWeek && part === "cards"}
  <BlockSetupSheet open={every} onOpenChange={(v) => (every = v)} plan={{ kind: "none" }} block={fiveWeek}
    title="An easier week every 5th week" intro="Four normal weeks, then an easier one, round and round. No plan needed. The easier week you just set is week 5." />
{/if}
