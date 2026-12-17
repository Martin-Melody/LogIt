<script lang="ts">
  import { get } from "svelte/store";
  import { splitDayName } from "@logit/core/domain/splitSchedule";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { autoTour } from "$lib/tour/index";
  import { Plus } from "lucide-svelte";

  import { Button } from "$lib/components/ui/button";
  import { Badge } from "$lib/components/ui/badge";

  import { splits } from "$lib/stores/splits.store";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { assignedPrograms } from "$lib/stores/assignedPrograms.store";

  import { createSplit } from "@logit/core/domain/WorkoutSplit";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import { getProgramProgress } from "@logit/core/domain/CoachProgram";
  import { getBuiltinProgram, isBuiltinProgramId } from "@logit/core/domain/builtinPrograms";
  import { reveal, popIn } from "$lib/transitions";
  import { saveSplit } from "$lib/usecases/Splits/saveSplit";
  import { getCheckinRepo, getCoachProgramRepo } from "$lib/data/repoProvider";
  import { listOwnPlans, newOwnPlan } from "$lib/features/plans/ownPlans";
  import MeetSheet from "$lib/features/blocks/MeetSheet.svelte";
  import { getAccountItem } from "$lib/data/accountStorage";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { seasonIds, seasonView } from "@logit/core/domain/season";
  import { ChevronRight } from "lucide-svelte";
  import type { OwnPlan } from "@logit/core/data/planRepo";

  let checkinCount = $state(0);
  /** Your plans with weeks or per-set cells (docs/plan-editor.md). */
  let ownPlans = $state<OwnPlan[]>([]);
  onMount(() => { void listOwnPlans().then((p) => (ownPlans = p), () => {}); void loadBlocks(); });
  // F2: the meet (a season to its date) from the plan, not only Progress › Blocks (round 30, Ciara).
  let meet = $state(false);
  // Offered here to someone who said they compete; everyone has it under Goals and Progress › Blocks.
  const competes = (() => { try { return JSON.parse(getAccountItem("logit:onboarding:answers") ?? "{}").experience === "compete"; } catch { return false; } })();
  const season = $derived(seasonIds($blocks).map((id) => seasonView($blocks, id, Date.now())).find((v) => v && v.parts.some((p) => p.status !== "done")) ?? null);
  async function newPlan() { const p = await newOwnPlan(); await goto(`/programs/own/${p.id}`); }
  // A solo-started built-in program (§6) — separate from $assignedPrograms
  // (coach-assigned), since it's tracked via the generic "active program id"
  // slot rather than a coach relationship.
  let activeBuiltinProgramId = $state<string | null>(null);
  const activeBuiltinProgram = $derived(
    activeBuiltinProgramId ? getBuiltinProgram(activeBuiltinProgramId) : null,
  );

  const ui = $state({
    loading: true,
    creating: false,
    error: null as string | null,
    settingActive: null as string | null,
  });

  function formatDate(ms: number): string {
    const days = Math.floor((Date.now() - ms) / 86_400_000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    if (days < 7) return `${days}d ago`;
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  function splitPreview(s: WorkoutSplit): string {
    const names = [...s.days]
      .filter((d) => !d.rest)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((d) => splitDayName(s, d));
    if (names.length === 0) return "No days yet";
    const shown = names.slice(0, 3).join(" · ");
    return names.length > 3 ? `${shown} +${names.length - 3}` : shown;
  }

  async function load() {
    ui.loading = true;
    ui.error = null;
    try {
      await Promise.all([
        splits.refresh({ limit: 50, sortBy: "updated", order: "desc" }),
        activeSplit.load(),
        assignedPrograms.refresh(),
        getCheckinRepo().listAssignedSchedules().then((s) => (checkinCount = s.length)).catch(() => {}),
        getCoachProgramRepo()
          .getActiveProgramId()
          .then((id) => { activeBuiltinProgramId = id && isBuiltinProgramId(id) ? id : null; })
          .catch(() => {}),
      ]);
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to load splits";
    } finally {
      ui.loading = false;
    }
  }

  async function newSplit() {
    if (ui.creating) return;
    ui.creating = true;
    ui.error = null;
    try {
      const split = createSplit("New Split");
      await saveSplit(split);
      // Only when there's no plan yet: an empty new split took over Ciara's running one (round 30). Its page has Set active.
      if (!get(activeSplit)) {
        await splits.setActive(split.id);
        await activeSplit.load();
      }
      await goto(`/splits/${split.id}`);
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to create split";
      ui.creating = false;
    }
  }

  async function setActive(id: string, e: MouseEvent) {
    e.stopPropagation();
    ui.settingActive = id;
    ui.error = null;
    try {
      await splits.setActive(id);
      await activeSplit.load();
    } catch (err) {
      ui.error = err instanceof Error ? err.message : "Failed to set active";
    } finally {
      ui.settingActive = null;
    }
  }

  onMount(() => {
    void load();
    setTimeout(() => autoTour("app.splits"), 400);
  });
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <h1 class="page-title">Splits</h1>
    <div class="flex items-center gap-2">
      <Button size="sm" variant="outline" onclick={() => goto("/programs/browse")}>
        Programs
      </Button>
      <Button size="sm" disabled={ui.creating} data-guide="splits-new" onclick={() => void newSplit()}>
        <Plus class="h-3.5 w-3.5 mr-1" />
        New
      </Button>
    </div>
  </PageHeader>

  {#if ui.error}
    <p class="px-3 py-2 text-sm text-destructive">{ui.error}</p>
  {/if}

  {#if season}
    <button type="button" class="mx-3 mt-3 flex min-h-14 items-center gap-3 rounded-xl border border-border px-3.5 py-2.5 text-left" onclick={() => goto(`/blocks/season/${season.id}`)} data-testid="plan-season-link">
      <span class="flex min-w-0 flex-1 flex-col"><b class="truncate text-[15px] font-semibold">{season.name}</b><span class="text-[13px] text-muted-foreground">{season.week ? `Week ${season.week} of ${season.of}` : "Not started"} · {season.weeksToGo} {season.weeksToGo === 1 ? "week" : "weeks"} to go</span></span>
      <ChevronRight class="size-4 text-muted-foreground" />
    </button>
  {:else if competes}
    <button type="button" class="mx-3 mt-3 flex min-h-14 items-center gap-3 rounded-xl border border-dashed border-input px-3.5 py-2.5 text-left" onclick={() => (meet = true)} data-testid="plan-meet">
      <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">Training for a meet</b><span class="text-[13px] text-muted-foreground">The meet day and your total</span></span>
      <ChevronRight class="size-4 text-muted-foreground" />
    </button>
  {/if}

  {#if !ui.loading && activeBuiltinProgram}
    <div class="border-b border-border">
      <p class="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
        Your program
      </p>
      <button
        type="button"
        class="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-muted/40 active:bg-muted/60 transition-colors"
        onclick={() => goto(`/programs/builtin/${activeBuiltinProgram!.id}`)}
      >
        <div class="min-w-0 flex-1">
          <span class="text-sm font-medium truncate">{activeBuiltinProgram.name}</span>
          <p class="text-xs text-muted-foreground mt-0.5">Guided program</p>
        </div>
        <span class="text-muted-foreground text-sm shrink-0">›</span>
      </button>
    </div>
  {/if}

  {#if !ui.loading && (($assignedPrograms.length > 0) || checkinCount > 0)}
    <div class="border-b border-border">
      <p class="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
        From your coach
      </p>
      <ul class="divide-y divide-border">
        {#if checkinCount > 0}
          <li>
            <button type="button"
              class="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-muted/40 active:bg-muted/60 transition-colors"
              onclick={() => void goto('/checkins')}>
              <div class="min-w-0 flex-1">
                <span class="text-sm font-medium">Check-ins</span>
                <p class="text-xs text-muted-foreground mt-0.5">
                  {checkinCount} check-in{checkinCount === 1 ? "" : "s"} from your coach
                </p>
              </div>
              <span class="text-muted-foreground text-sm shrink-0">›</span>
            </button>
          </li>
        {/if}
        {#each $assignedPrograms as p (p.id)}
          {@const progress = getProgramProgress(p)}
          <li>
            <button
              type="button"
              class="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-muted/40 active:bg-muted/60 transition-colors"
              onclick={() => void goto(`/programs/${p.id}`)}
            >
              <div class="min-w-0 flex-1">
                <span class="text-sm font-medium truncate">{p.name}</span>
                <p class="text-xs text-muted-foreground mt-0.5">
                  {p.weeks.length} week{p.weeks.length === 1 ? "" : "s"}
                  {#if progress.status === "running"} · week {progress.weekNumber}
                  {:else if progress.status === "scheduled"} · starts {new Date(progress.startsAtMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  {:else if progress.status === "finished"} · finished
                  {:else} · not started{/if}
                </p>
              </div>
              <span class="text-muted-foreground text-sm shrink-0">›</span>
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <!-- Your plans: weeks and per-set cells, the same table as the web (docs/plan-editor.md). -->
  <div class="flex items-center justify-between px-3 pb-1 pt-4">
    <span class="text-[11px] font-medium tracking-wide text-muted-foreground">YOUR PLANS</span>
    <button type="button" class="h-10 px-1 text-[13px] font-medium" onclick={() => void newPlan()}>+ New plan</button>
  </div>
  {#if ownPlans.length}
    <ul class="divide-y divide-border border-y border-border">
      {#each ownPlans as p (p.id)}
        <li>
          <button type="button" class="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted/40" onclick={() => void goto(`/programs/own/${p.id}`)}>
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2 text-sm font-medium">{p.name}{#if p.clientStartedAtMs != null}<Badge variant="secondary" class="shrink-0 px-1.5 py-0 text-xs">Running</Badge>{/if}</span>
              <span class="mt-0.5 block text-xs text-muted-foreground">{p.weeks.length} {p.weeks.length === 1 ? "week" : "weeks"}{p.repeats ? ", then repeat" : ""} · {p.schedule === "in-order" ? "in order" : "by weekday"}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="px-3 pb-2 text-[13px] text-muted-foreground">A plan with weeks: each week's sets, % of your max, deloads. Start one, or make a program yours from Programs.</p>
  {/if}
  <div class="px-3 pb-1 pt-4"><span class="text-[11px] font-medium tracking-wide text-muted-foreground">SPLITS</span></div>

  {#if ui.loading}
    <p class="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else if $splits.length === 0}
    <div class="px-3 py-12 flex flex-col items-center gap-3 text-center">
      <p class="text-sm text-muted-foreground">No splits yet.</p>
      <Button variant="outline" onclick={() => void newSplit()}>Create your first split</Button>
    </div>
  {:else}
    <ul class="divide-y divide-border">
      {#each $splits as s, i (s.id)}
        <li
          class="flex items-center hover:bg-muted/40 active:bg-muted/60 transition-colors {$activeSplit?.id === s.id ? 'bg-primary/[0.04]' : ''}"
          in:popIn={{ duration: 200, delay: Math.min(i * 30, 200) }}
        >
          <button
            type="button"
            class="flex-1 min-w-0 flex items-center gap-3 px-3 py-3 text-left"
            onclick={() => void goto(`/splits/${s.id}`)}
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="text-sm font-medium truncate">{s.name}</span>
                {#if $activeSplit?.id === s.id}
                  <Badge variant="secondary" class="text-xs px-1.5 py-0 shrink-0">Active</Badge>
                {/if}
              </div>
              <p class="text-xs text-muted-foreground mt-0.5 truncate">
                {s.days.length} day{s.days.length === 1 ? "" : "s"} · {splitPreview(s)}
              </p>
              <p class="text-[11px] text-muted-foreground mt-0.5">updated {formatDate(s.updatedAtMs)}</p>
            </div>
          </button>

          <div class="flex items-center gap-2 shrink-0 pr-3">
            {#if $activeSplit?.id !== s.id}
              <button
                type="button"
                data-guide="splits-set-active"
                class="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline py-3"
                disabled={ui.settingActive === s.id}
                onclick={(e) => void setActive(s.id, e)}
              >
                {ui.settingActive === s.id ? "…" : "Set active"}
              </button>
            {/if}
            <span class="text-muted-foreground text-sm">›</span>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if meet}<MeetSheet bind:open={meet} />{/if}
