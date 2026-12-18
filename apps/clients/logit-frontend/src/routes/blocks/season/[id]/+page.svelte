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
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import MeetTotalFields from "$lib/features/blocks/MeetTotalFields.svelte";
  import SeasonWelcomeBack from "$lib/features/blocks/SeasonWelcomeBack.svelte";
  import { listStartingLifts } from "$lib/features/onboarding/startingLifts";
  import type { StartingLift } from "@logit/core/domain/startingLift";
  import { listOwnPlans } from "$lib/features/plans/ownPlans";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";
  import { splits } from "$lib/stores/splits.store";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { toast } from "svelte-sonner";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight, formatWeightChange } from "@logit/core/domain/units";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { endSeason, setSeasonTotal } from "$lib/features/blocks/seasons";
  import { liftPace } from "$lib/features/blocks/seasonPace";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { PART_LABEL, bigThreeNow, seasonView, totalKg, type MeetTotal } from "@logit/core/domain/season";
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

  let starts = $state<StartingLift[]>([]);
  void listStartingLifts().then((l) => (starts = l)).catch(() => {});
  const now = Date.now();
  const WEEK = 7 * 86_400_000;
  const v = $derived(seasonView($blocks, props.params.id, now));
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const short = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const unit = $derived($profile.weightUnit);
  const goal = $derived(v?.aim.kind === "goal" && v.aim.exercise ? { name: v.aim.exercise, kg: v.aim.kg ?? 0, pace: liftPace(sessions, v.aim.exercise, v, now, starts) } : null);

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
  const three = $derived(bigThreeNow(sessions, starts, now));
  const total = $derived(v?.aim.kind === "meet" && v.aim.total ? { goal: totalKg(v.aim.total), now: three.total } : null);
  let settingTotal = $state(false);
  let typedTotal = $state<MeetTotal | null>(null);
  async function saveTotal() { if (!v || !typedTotal) return; await setSeasonTotal(v.id, typedTotal); settingTotal = false; toast("Total set"); }
  let shifting = $state(false);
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
        <DropdownMenu.Item onSelect={() => (shifting = true)}><CalendarClock /> Shift the season</DropdownMenu.Item>
        <DropdownMenu.Item class="text-destructive" onSelect={() => void end()}><CircleX /> End the season</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  {/if}
</PageHeader>

{#if !v}
  <p class="px-4 py-6 text-sm text-muted-foreground">This season isn't here any more.</p>
{:else}
  <div class="flex flex-col gap-4 px-3 pb-10 pt-2">
    <SeasonWelcomeBack {v} {sessions} bind:shifting />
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
    {#if v.aim.kind === "meet"}
      <button type="button" class="flex flex-col gap-1 rounded-2xl border border-border p-3.5 text-left" onclick={() => (settingTotal = true)} aria-label={total ? "Change the total" : "Set your total"}>
        {#if total && v.aim.kind === "meet" && v.aim.total}
        <span class="flex justify-between text-[15px]"><b class="font-semibold">Total</b><span class="tabular-nums"><b>{formatWeight(total.goal, unit)}</b>{#if total.now} <span class="text-muted-foreground">· now about {formatWeight(total.now, unit)}</span>{/if}</span></span>
        <p class="text-[13px] text-muted-foreground tabular-nums">Squat {formatWeight(v.aim.total.squat, unit)} · bench {formatWeight(v.aim.total.bench, unit)} · deadlift {formatWeight(v.aim.total.deadlift, unit)}</p>
        {:else}
        <span class="flex justify-between text-[15px]"><b class="font-semibold">Set your total</b>{#if three.total}<span class="tabular-nums text-muted-foreground">now about {formatWeight(three.total, unit)}</span>{/if}</span>
        <p class="text-[13px] text-muted-foreground">Squat, bench and deadlift you're aiming for at the meet. Optional.</p>
        {/if}
      </button>
    {/if}
    <p class="text-[13px] text-muted-foreground">{follows}. Easier weeks (deloads and the taper) don't count against the pace.</p>
  </div>
{/if}

{#if v?.aim.kind === "meet"}
  <Dialog.Root bind:open={settingTotal}>
    <Dialog.Content sheet showCloseButton={false} class="max-h-[92svh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
      <Dialog.Title class="text-lg font-semibold">{total ? "Your total" : "Set your total"}</Dialog.Title>
      <MeetTotalFields bind:total={typedTotal} estimate={three} initial={v.aim.total ?? null} optional={false} />
      <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={!typedTotal} onclick={saveTotal}>Save</button>
    </Dialog.Content>
  </Dialog.Root>
{/if}
