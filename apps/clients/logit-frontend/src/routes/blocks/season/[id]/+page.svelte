<!-- A season (B35): its blocks in a row to the day, where you are, and the goal's pace. A meet's total (F2), and
     after weeks off, Welcome back with Shift the season (F3). -->
<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { get } from "svelte/store";
  import { ChevronRight, MoreHorizontal, CircleX, CalendarClock } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import ShiftSeasonSheet from "$lib/features/blocks/ShiftSeasonSheet.svelte";
  import { bigThreeNow } from "$lib/features/blocks/seasonPace";
  import { listOwnPlans } from "$lib/features/plans/ownPlans";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { splits } from "$lib/stores/splits.store";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import { BREAK_DAYS } from "@logit/core/domain/mesocycle";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { toast } from "svelte-sonner";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight, formatWeightChange } from "@logit/core/domain/units";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { endSeason } from "$lib/features/blocks/seasons";
  import { liftPace } from "$lib/features/blocks/seasonPace";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { PART_LABEL, seasonView, totalKg } from "@logit/core/domain/season";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const props = $props<{ params: { id: string } }>();
  let sessions = $state<WorkoutSession[]>(lastShown("logit:shown:sessions-300") ?? []);
  let programs = $state<{ id: string; name: string }[]>([]);
  onMount(() => {
    void loadBlocks();
    void listRecentSessions(300).then((s) => (sessions = keepShown("logit:shown:sessions-300", s))).catch(() => {});
    void listOwnPlans().then((p) => (programs = p)).catch(() => {});
    if (!get(splits).length) void splits.refresh({ limit: 50, sortBy: "updated", order: "desc" }).catch(() => {});
    void assignedPrograms.refresh().catch(() => {});
  });

  const now = Date.now();
  const WEEK = 7 * 86_400_000;
  const v = $derived(seasonView($blocks, props.params.id, now));
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const short = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const unit = $derived($profile.weightUnit);
  const goal = $derived(v?.aim.kind === "goal" && v.aim.exercise ? { name: v.aim.exercise, kg: v.aim.kg ?? 0, pace: liftPace(sessions, v.aim.exercise, v, now) } : null);

  function line(p: NonNullable<typeof v>["parts"][number]): string {
    if (p.part === "meet") return `Openers and rest · from ${short(p.from)}`;
    if (p.status === "done") {
      const so = blockSoFar(p.block, sessions.filter((s) => s.startedAtMs >= p.from && s.startedAtMs < p.from + p.weeks * WEEK), 1);
      const top = so.lifts[0];
      return `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"} · done${top ? ` · ${top.name.toLowerCase()} ${formatWeightChange(top.changeKg, unit)}` : ""}`;
    }
    const special = p.block.weeks.map((t, i) => (t ? `${weekTypeLabel(t)} in week ${i + 1}` : null)).filter(Boolean).join(" · ");
    if (p.status === "now") return `Week ${Math.round((now - p.from) / WEEK - 0.5) + 1} of ${p.weeks}${special ? ` · ${special}` : ""}`;
    return `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"} · from ${short(p.from)}${special ? ` · ${special}` : ""}`;
  }
  async function end() { if (!v) return; await endSeason(v.id); toast(`${v.name} ended`); back("/blocks"); }

  // What it follows (30.124: a season on an empty split while her program ran, and nothing said which).
  const follows = $derived.by(() => {
    const p = v?.parts[0]?.block.plan;
    if (!p || p.kind === "none") return "Follows whatever you log";
    if (p.kind === "program") { const n = [...programs, ...$assignedPrograms].find((x) => x.id === p.programId)?.name; return n ? `Follows your program, ${n}; its weeks run as written` : "Follows your program; its weeks run as written"; }
    const n = $splits.find((x) => x.id === p.splitId)?.name;
    return n ? `Follows ${n}` : "Follows your split";
  });
  // F2: the meet's total, squat + bench + deadlift, against the estimate now.
  const total = $derived(v?.aim.kind === "meet" && v.aim.total ? { goal: totalKg(v.aim.total), now: bigThreeNow(sessions, now).total } : null);
  // F3: back after weeks off. The season carried on (its blocks never wait, B35); offer to shift it.
  let shifting = $state(false);
  let carryOn = $state(0);
  const last = $derived(sessions.filter((s) => s.endedAtMs).map((s) => s.startedAtMs).sort((a, b) => b - a)[0] ?? 0);
  const off = $derived(v && v.now && v.week > 1 ? Math.floor((now - Math.max(last, v.parts[0]!.from)) / WEEK) : 0);
  const CARRY = (id: string) => `logit:season:carry-on:${id}`;
  const gap = $derived(v && off >= 1 && now - Math.max(last, v.parts[0]!.from) > BREAK_DAYS * 86_400_000
    && Number(getAccountItem(CARRY(v.id)) ?? 0) < last + 1 && carryOn < last + 1 ? off : 0);
  function carry() { if (!v) return; setAccountItem(CARRY(v.id), String(last + 1)); carryOn = last + 1; }
</script>

<PageHeader>
  <BackButton onclick={() => back("/blocks")} />
  <div class="min-w-0 flex-1">
    <h1 class="page-title truncate leading-tight">{v?.name ?? "Season"}</h1>
    {#if v}<p class="text-xs text-muted-foreground">{fmt(v.dateMs)} · {v.weeksToGo === 0 ? "this week" : `${v.weeksToGo} ${v.weeksToGo === 1 ? "week" : "weeks"} to go`}{v.parts[0]?.block.season?.plannedBy ? ` · planned by ${v.parts[0].block.season.plannedBy}` : ""}</p>{/if}
  </div>
  {#if v}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger class="flex size-11 items-center justify-center rounded-md text-muted-foreground" aria-label="More for {v.name}"><MoreHorizontal class="size-5" /></DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        {#if v.now && v.week > 1}<DropdownMenu.Item onSelect={() => (shifting = true)}><CalendarClock /> Shift the season</DropdownMenu.Item>{/if}
        <DropdownMenu.Item class="text-destructive" onSelect={() => void end()}><CircleX /> End the season</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  {/if}
</PageHeader>

{#if !v}
  <p class="px-4 py-6 text-sm text-muted-foreground">This season isn't here any more.</p>
{:else}
  <div class="flex flex-col gap-4 px-3 pb-10 pt-2">
    {#if gap}
      <section class="flex flex-col gap-2.5 rounded-2xl border border-border p-3.5" transition:slide={{ duration: 160 }} data-testid="season-welcome-back">
        <div class="flex items-center gap-2"><span class="rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning">{gap} {gap === 1 ? "week" : "weeks"} off</span><b class="text-[15px] font-semibold">Welcome back</b></div>
        <p class="text-[13px] text-muted-foreground">Your season carried on without you: it thinks you're in week {v.week} of {v.of}.</p>
        <button type="button" class="h-11 rounded-[10px] bg-primary text-sm font-semibold text-primary-foreground" onclick={() => (shifting = true)}>Shift my season</button>
        <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={carry}>Carry on from week {v.week}</button>
      </section>
    {/if}
    <div class="flex flex-col gap-1">
      <div class="flex gap-1" role="img" aria-label="Week {v.week} of {v.of}">
        {#each v.parts as p (p.block.id)}
          <span class="flex min-w-9 items-center justify-center rounded-lg py-3 text-[13px] font-semibold {p.status === 'done' ? 'bg-success/15 text-success' : p.status === 'now' ? 'border-2 border-foreground' : 'bg-muted'}" style="flex: {p.weeks}">{p.part === "meet" ? "M" : PART_LABEL[p.part]}{p.status === "done" ? " ✓" : ""}</span>
        {/each}
      </div>
      <div class="flex justify-between text-[11px] text-muted-foreground"><span>{short(v.parts[0]!.from)}</span><span>{v.week ? `you are here: week ${v.week} of ${v.of}` : `starts ${fmt(v.parts[0]!.from)}`}</span><span>{short(v.dateMs)}</span></div>
    </div>
    <ul class="flex flex-col">
      {#each v.parts as p (p.block.id)}
        <li class="border-t border-border">
          <button type="button" class="flex min-h-14 w-full items-center gap-2 py-3 text-left" onclick={() => goto(`/blocks/${p.block.id}`)}>
            <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">{p.part === "meet" ? "Meet week" : `${PART_LABEL[p.part]} block`}</b><span class="text-[13px] text-muted-foreground">{line(p)}</span></span>
            {#if p.status === "now"}<span class="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">Now</span>{/if}
            <ChevronRight class="size-4 text-muted-foreground" />
          </button>
        </li>
      {/each}
    </ul>
    {#if goal?.pace}
      <section class="flex flex-col gap-1 rounded-2xl border border-border p-3.5">
        <b class="text-[15px] font-semibold">{goal.name} on the way to {formatWeight(goal.kg, unit)}</b>
        <p class="text-[13px]">Estimated {formatWeight(goal.pace.now, unit)} now. The season planner expects about {formatWeight(goal.pace.expected, unit)} by meet week; the goal stays your call.</p>
      </section>
    {/if}
    {#if total}
      <section class="flex flex-col gap-1 rounded-2xl border border-border p-3.5">
        <span class="flex justify-between text-[15px]"><b class="font-semibold">Total</b><span class="tabular-nums"><b>{formatWeight(total.goal, unit)}</b>{#if total.now} <span class="text-muted-foreground">· now about {formatWeight(total.now, unit)}</span>{/if}</span></span>
        {#if v.aim.kind === "meet" && v.aim.total}<p class="text-[13px] text-muted-foreground tabular-nums">Squat {formatWeight(v.aim.total.squat, unit)} · bench {formatWeight(v.aim.total.bench, unit)} · deadlift {formatWeight(v.aim.total.deadlift, unit)}</p>{/if}
      </section>
    {/if}
    <p class="text-[13px] text-muted-foreground">{follows}. Easier weeks (deloads and the taper) don't count against the pace.</p>
  </div>
{/if}

{#if v && v.now && v.week > 1}<ShiftSeasonSheet bind:open={shifting} {v} weeks={Math.max(1, off)} onshifted={carry} />{/if}
