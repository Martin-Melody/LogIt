<!-- A season (B35): its blocks in a row to the day, where you are, and the goal's pace. -->
<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { ChevronRight, MoreHorizontal, CircleX } from "lucide-svelte";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { toast } from "svelte-sonner";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight, formatWeightChange } from "@logit/core/domain/units";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { endSeason } from "$lib/features/blocks/seasons";
  import { liftPace } from "$lib/features/blocks/seasonPace";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blockSoFar } from "@logit/core/domain/blockReview";
  import { PART_LABEL, seasonView } from "@logit/core/domain/season";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const props = $props<{ params: { id: string } }>();
  let sessions = $state<WorkoutSession[]>(lastShown("logit:shown:sessions-300") ?? []);
  onMount(() => { void loadBlocks(); void listRecentSessions(300).then((s) => (sessions = keepShown("logit:shown:sessions-300", s))).catch(() => {}); });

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
      return `${p.weeks} weeks · done${top ? ` · ${top.name.toLowerCase()} ${formatWeightChange(top.changeKg, unit)}` : ""}`;
    }
    const special = p.block.weeks.map((t, i) => (t ? `${weekTypeLabel(t)} in week ${i + 1}` : null)).filter(Boolean).join(" · ");
    if (p.status === "now") return `Week ${Math.round((now - p.from) / WEEK - 0.5) + 1} of ${p.weeks}${special ? ` · ${special}` : ""}`;
    return `${p.weeks} weeks · from ${short(p.from)}${special ? ` · ${special}` : ""}`;
  }
  async function end() { if (!v) return; await endSeason(v.id); toast(`${v.name} ended`); back("/blocks"); }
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
      <DropdownMenu.Content align="end"><DropdownMenu.Item class="text-destructive" onSelect={() => void end()}><CircleX /> End the season</DropdownMenu.Item></DropdownMenu.Content>
    </DropdownMenu.Root>
  {/if}
</PageHeader>

{#if !v}
  <p class="px-4 py-6 text-sm text-muted-foreground">This season isn't here any more.</p>
{:else}
  <div class="flex flex-col gap-4 px-3 pb-10 pt-2">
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
    <p class="text-[13px] text-muted-foreground">Easier weeks (deloads and the taper) don't count against the pace.</p>
  </div>
{/if}
