<!-- My coach, for a client (canvas row 3, "Proposed · My coach"): who, what's due, their program,
     habits from them, the last reply, and what they can see. One place a client finds their
     coach's things (round 20.14–20.16: check-ins sat under More › Splits). -->
<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { ChevronRight } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { reveal } from "$lib/transitions";
  import { cachedCoaches, cachedReviews, refreshCoaches } from "$lib/features/coaching/coachCache.svelte";
  import { coachedToday } from "$lib/features/coaching/coachedToday";
  import { getAssignedHabitRepo, getCheckinRepo, getHabitRepo } from "$lib/data/repoProvider";
  import { asksNow, checkinRows, type CheckinRow } from "@logit/core/domain/Checkin";
  import { coachHabitAsHabit } from "@logit/core/domain/CoachHabit";
  import { weekSquares } from "@logit/core/domain/habit";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { addDays } from "@logit/core/domain/dateIso";
  import type { ProgramToday } from "@logit/core/domain/programToday";

  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  let coach = $state(cachedCoaches()[0] ?? null);
  let due = $state<CheckinRow[]>([]);
  let replied = $state<CheckinRow | null>(null);
  let program = $state<ProgramToday | null>(null);
  let habits = $state<{ name: string; line: string }[]>([]);
  let loaded = $state(false);

  const first = $derived(coach?.name.split(" ")[0] ?? "your coach");

  onMount(async () => {
    await refreshCoaches().catch(() => {});
    coach = cachedCoaches()[0] ?? null;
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
    replied = [...rows.current, ...rows.earlier].filter((r) => r.review?.reply).sort((a, b) => (b.review!.reviewedAtMs - a.review!.reviewedAtMs))[0] ?? null;
    program = p;
    habits = assigned.filter((h) => !h.archived).map((h) => {
      const w = weekSquares(coachHabitAsHabit(h), entries, today);
      return { name: h.name, line: `${w.done} of ${w.target} this week` };
    });
    loaded = true;
  });
</script>

<div class="flex flex-col pb-28">
  <PageHeader>
    <BackButton onclick={() => back("/")} />
    <h1 class="page-title">My coach</h1>
  </PageHeader>

  {#if !coach}
    <div class="flex flex-col gap-3 px-4 py-6">
      <p class="text-sm text-muted-foreground">You don't have a coach yet. Have one? Enter their code or scan their QR code.</p>
      <Button variant="outline" class="h-12" onclick={() => void goto("/onboarding/coach")}>I have a coach</Button>
    </div>
  {:else}
    <section class="flex items-center gap-3.5 border-b border-border px-4 py-4">
      <span class="flex size-13 shrink-0 items-center justify-center rounded-full bg-muted text-xl font-semibold" aria-hidden="true">{coach.name.charAt(0).toUpperCase()}</span>
      <span class="min-w-0 flex-1"><span class="block truncate text-[17px] font-semibold">{coach.name}</span><span class="block text-[13px] text-muted-foreground">Your coach</span></span>
      <Button onclick={() => void goto(`/messages/${coach!.relationshipId}?name=${encodeURIComponent(coach!.name)}`)}>Message</Button>
    </section>

    {#if loaded}
      {#if due.length}
        <section transition:reveal class="border-b border-border pb-1">
          <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Due</p>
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
          <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Your program</p>
          <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted/40" onclick={() => void goto(`/programs/${program!.program.id}`)}>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{program.program.name}</span>
              <span class="block truncate text-[13px] text-muted-foreground">Week {program.weekNumber} of {program.totalWeeks}{program.weekType ? ` · ${program.weekType.label}` : program.stretch ? ` · ${program.stretch}` : ""}{program.next ? ` · ${program.next.day.name?.trim() || "next day"} next` : ""}</span>
            </span>
            <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
          </button>
        </section>
      {/if}

      {#if habits.length}
        <section class="border-b border-border pb-1">
          <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Habits from {first}</p>
          {#each habits as h (h.name)}
            <button type="button" class="flex min-h-14 w-full items-center gap-3 border-t border-border px-4 py-2 text-left first-of-type:border-t-0 active:bg-muted/40" onclick={() => void goto("/habits")}>
              <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium">{h.name}</span><span class="block text-[13px] text-muted-foreground">{h.line}</span></span>
              <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
            </button>
          {/each}
        </section>
      {/if}

      <section class="border-b border-border pb-1">
        <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">Check-ins</p>
        {#if replied}
          <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted/40" onclick={() => void goto("/checkins")}>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{replied.schedule.name} · {fmt(replied.periodStartMs)}</span>
              <span class="block truncate text-[13px] text-muted-foreground"><span class="text-success">{first} replied</span> · "{replied.review?.reply}"</span>
            </span>
            <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
          </button>
        {/if}
        <button type="button" class="flex min-h-14 w-full items-center gap-3 border-t border-border px-4 py-2 text-left first-of-type:border-t-0 active:bg-muted/40" onclick={() => void goto("/checkins")}>
          <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">All check-ins</span><span class="block text-[13px] text-muted-foreground">What you sent and what {first} said</span></span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      </section>
    {/if}

    <section class="pb-1">
      <p class="px-4 pb-1.5 pt-4 text-[11px] uppercase tracking-wider text-muted-foreground">What {first} can see</p>
      <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted/40" onclick={() => void goto("/clients")}>
        <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">Sharing, your plan, and stopping coaching</span><span class="block text-[13px] text-muted-foreground">Never your social posts or other messages</span></span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </button>
    </section>
  {/if}
</div>
