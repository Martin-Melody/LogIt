<script lang="ts">
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight, formatWeightChange, formatEstimate } from "@logit/core/domain/units";
  import { formatSetLoad } from "@logit/core/domain/bodyweight";
  import * as Table from "$lib/components/ui/table/index.js";
  import * as ContextMenu from "$lib/components/ui/context-menu";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import SessionMenuItems from "$lib/features/sessions/SessionMenuItems.svelte";
  import ExerciseHoverCard from "$lib/features/exercise/ExerciseHoverCard.svelte";
  import Composer from "$lib/features/social/Composer.svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import * as Alert from "$lib/components/ui/alert";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { getWebDeps, loadStartingLifts } from "$lib/deps";
  import type { StartingLift } from "@logit/core/domain/startingLift";
  import { viewingClient } from "$lib/viewingClient.svelte";
  import {
    blockDisplayName,
    type SessionBlock,
    type StrengthBlockData,
    type WorkoutSession,
  } from "@logit/core/domain/workout";
  import {
    bestWorkingSet,
    compareSessions,
    historyPRs,
    sessionMatches,
    sessionTitle,
    type HistoryPR,
    type SessionComparison,
  } from "@logit/core/domain/sessionHistory";
  import { estimated1RM } from "@logit/core/domain/oneRepMax";
  import { weekStartIso } from "@logit/core/domain/dateIso";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { loadSessionVolume } from "$lib/features/sessionVolume";
  import { blockLighter, sessionEffort } from "@logit/core/domain/lighter";
  import { groupLabel } from "@logit/core/domain/lighterGroups";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { loadBlocks } from "$lib/features/blocks/blocks";
  import { blockSessions } from "@logit/core/domain/blockReview";
  import { blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { workoutWeek } from "@logit/core/domain/workout";
  import { syncApi } from "@logit/core/api/syncApi";
  import type { TrainingBlockTag } from "@logit/core/domain/trainingBlockTag";

  // Every workout, readable on a big screen: a list by week on the left, the chosen one on
  // the right. Read-only: workouts are logged on the phone.

  let sessions = $state<WorkoutSession[]>([]);
  let sessionVolumeKg = $state<(s: WorkoutSession) => number>(() => 0);
  let assistedOf = $state<(id: string | undefined) => boolean>(() => false);
  let before = $state<StartingLift[]>([]);
  let blockTags = $state<Map<string, TrainingBlockTag>>(new Map());
  /** "90% today · planned 70 kg", or "70% · Left shoulder · planned 85 kg", for a done exercise planned lighter. */
  function lighterLine(b: WorkoutSession["blocks"][number]): string | null {
    if (b.type !== "strength") return null;
    const l = blockLighter(b.data as StrengthBlockData);
    if (!l) return null;
    const tag = l.tagId ? blockTags.get(l.tagId) : null;
    return `${l.pct}% ${l.tagId ? `· ${tag ? groupLabel(tag) : "lighter for a while"}` : "today"} · planned ${formatWeight(l.fromKg, weightUnit())}`;
  }
  let loading = $state(true);
  let error = $state<string | null>(null);
  let query = $state("");
  let myBlocks = $state<Mesocycle[]>([]);
  let blockFilter = $state("all");
  // "Post it to my feed" from a session's menu opens the composer with it attached.
  let posting = $state(false);
  let postId = $state<string | undefined>(undefined);
  const post = (id: string) => { postId = id; posting = true; };

  async function load(clientId: string | null) {
    loading = true;
    error = null;
    try {
      const [all, typed, volume] = await Promise.all([getWebDeps(clientId ?? undefined).workoutRepo.listAllSessions(), loadStartingLifts(clientId ?? undefined), loadSessionVolume(clientId ?? undefined)]);
      before = typed;
      sessionVolumeKg = volume;
      assistedOf = volume.assistedOf;
      sessions = all.filter((s) => s.endedAtMs != null).sort((a, b) => b.startedAtMs - a.startedAtMs);
      // Your blocks (B50): sessions grouped by block and week, each with its week.
      void loadBlocks(clientId ?? undefined).then((b) => (myBlocks = b), () => {});
      // Lighter blocks, to say which one a lighter exercise was in (mock-up "How hard was that?", board 9).
      void syncApi.pullTrainingBlocks(0, clientId ?? undefined).then(({ blocks }) => {
        blockTags = new Map(blocks.flatMap((r) => {
          try { const t = r.dataJson ? (JSON.parse(r.dataJson) as TrainingBlockTag) : null; return t ? [[t.id, t] as const] : []; } catch { return []; }
        }));
      }, () => {});
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load your sessions.";
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    void load(viewingClient.id);
  });

  const comparisons = $derived<Map<string, SessionComparison>>(compareSessions(sessions, assistedOf));
  const prs = $derived<Map<string, HistoryPR[]>>(historyPRs(sessions, before, assistedOf));
  const filtered = $derived(query.trim() ? sessions.filter((s) => sessionMatches(s, query).length > 0 || sessionTitle(s).toLowerCase().includes(query.trim().toLowerCase())) : sessions);

  const todayIso = localDateIso(new Date());
  const thisWeek = weekStartIso(todayIso);
  function weekLabel(weekIso: string): string {
    if (weekIso === thisWeek) return "This week";
    const lastWeek = weekStartIso(localDateIso(new Date(Date.now() - 7 * 86_400_000)));
    if (weekIso === lastWeek) return "Last week";
    return `Week of ${new Date(weekIso + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  }
  // Each session's block and week (B50): saved on it, or for older ones, done in the block's dates on its split.
  const inBlock = $derived.by(() => {
    const m = new Map<string, { block: Mesocycle; week: number }>();
    for (const b of myBlocks) {
      if (!b.startedAtMs) continue;
      for (const x of blockSessions(b, sessions)) {
        const w = workoutWeek(x);
        m.set(x.id, { block: b, week: w?.blockId === b.id ? w.number : Math.floor((x.startedAtMs - b.startedAtMs) / (7 * 86_400_000)) + 1 });
      }
    }
    return m;
  });
  const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  function weekTag(s: WorkoutSession): { text: string; easy: boolean } | null {
    const w = workoutWeek(s);
    const easy = !!w && w.progression === "pauses" && w.kind !== "find";
    const b = inBlock.get(s.id);
    if (easy) return { text: w!.name, easy };
    if (b) return { text: `Week ${b.week}`, easy: false };
    return w ? { text: `Week ${w.number}${w.kind !== "normal" ? ` · ${w.name}` : ""}`, easy: false } : null;
  }
  const blockOptions = $derived([{ value: "all", label: "All blocks" }, ...myBlocks.filter((b) => b.startedAtMs).sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0)).map((b) => ({ value: b.id, label: blockTitle(b) })), { value: "none", label: "No block" }]);
  const shown = $derived(blockFilter === "all" ? filtered : filtered.filter((x) => (blockFilter === "none" ? !inBlock.has(x.id) : inBlock.get(x.id)?.block.id === blockFilter)));
  const groups = $derived.by(() => {
    const out: { label: string; items: WorkoutSession[] }[] = [];
    if (myBlocks.length) {
      const seen = new Set<string>();
      for (const s of shown) {
        const b = inBlock.get(s.id);
        let label = "No block";
        if (b) {
          const first = !seen.has(b.block.id);
          seen.add(b.block.id);
          label = first ? `${blockTitle(b.block)} · ${b.block.endedAtMs ? `ended ${fmtDay(b.block.endedAtMs)}` : `week ${b.week} of ${b.block.weeks.length}`}` : `Week ${b.week}`;
          const last = out.at(-1);
          if (last && !first && last.items.some((x) => inBlock.get(x.id)?.block.id === b.block.id && inBlock.get(x.id)?.week === b.week)) { last.items.push(s); continue; }
        }
        const last = out.at(-1);
        if (last?.label === label) last.items.push(s);
        else out.push({ label, items: [s] });
      }
      return out;
    }
    for (const s of shown) {
      const label = weekLabel(weekStartIso(localDateIso(new Date(s.startedAtMs))));
      const last = out.at(-1);
      if (last?.label === label) last.items.push(s);
      else out.push({ label, items: [s] });
    }
    return out;
  });

  const selectedId = $derived(page.url.searchParams.get("id") ?? filtered[0]?.id ?? null);
  const selected = $derived(sessions.find((s) => s.id === selectedId) ?? null);

  let detailEl = $state<HTMLElement | null>(null);
  async function select(id: string) {
    await goto(`/sessions?id=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
    // On a phone the details sit below the list.
    if (detailEl && window.innerWidth < 900) detailEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const minutes = (s: WorkoutSession) => Math.round(((s.endedAtMs ?? s.startedAtMs) - s.startedAtMs) / 60000);
  const tonnes = (kg: number) => `${(kg / 1000).toFixed(1)} t`;
  const dateLine = (s: WorkoutSession) =>
    new Date(s.startedAtMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const kg = (n: number) => formatWeight(n, weightUnit(), { withUnit: false });

  function workingSets(b: SessionBlock) {
    return (b.data as StrengthBlockData).sets.filter((s) => (!s.setType || s.setType === "normal") && s.completed !== false && s.reps > 0);
  }
  function setsText(b: SessionBlock): string {
    if (b.type !== "strength") return "";
    const name = (b.data as StrengthBlockData).exerciseName;
    return workingSets(b).map((s) => formatSetLoad(s, weightUnit(), undefined, name)).join(" · ");
  }
  function changeText(sessionId: string, blockId: string): { text: string; tone: string } | null {
    const c = comparisons.get(sessionId)?.byBlockId[blockId];
    if (!c || c.kind === "new") return c ? { text: "First time", tone: "text-muted-foreground" } : null;
    if (c.kind === "same") return { text: "Same as last time", tone: "text-muted-foreground" };
    const parts: string[] = [];
    if (c.weightDelta) parts.push(formatWeightChange(c.weightDelta, weightUnit()));
    if (c.repsDelta) parts.push(`${c.repsDelta > 0 ? "+" : "−"}${Math.abs(c.repsDelta)} rep${Math.abs(c.repsDelta) === 1 ? "" : "s"}`);
    return { text: parts.join(", ") || (c.kind === "up" ? "Better" : "Lower"), tone: c.kind === "up" ? "text-success" : "text-muted-foreground" };
  }
  const workingSetCount = (s: WorkoutSession) => s.blocks.filter((b) => b.type === "strength").reduce((n, b) => n + workingSets(b).length, 0);
  const ordered = (s: WorkoutSession) => [...s.blocks].sort((a, b) => a.orderIndex - b.orderIndex);
</script>

<div class="flex flex-col gap-4">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="text-[26px] font-bold tracking-tight">Sessions</h1>
    <div>
      {#if myBlocks.length}<div class="mr-2 inline-block w-44 align-middle"><OptionSelect options={blockOptions} bind:value={blockFilter} /></div>{/if}
      <label for="session-search" class="sr-only">Search sessions</label>
      <input id="session-search" type="search" placeholder="Search exercise or workout" bind:value={query}
        class="h-9 w-64 max-w-full rounded-[10px] border border-input bg-card px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
    </div>
  </header>

  {#if error}
    <Alert.Root variant="destructive"><Alert.Description>{error}</Alert.Description></Alert.Root>
  {:else if loading}
    <div class="flex flex-wrap gap-4"><Skeleton class="h-96 flex-[1_1_300px]" /><Skeleton class="h-96 flex-[999_1_520px]" /></div>
  {:else if sessions.length === 0}
    <p data-guide="sessions-list" data-guide-empty class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">No workouts synced yet. Log one in the app and it appears here.</p>
  {:else}
    <div class="flex flex-wrap items-start gap-4">
      <nav aria-label="Sessions" data-guide="sessions-list" class="flex max-h-[calc(100svh-9rem)] flex-[1_1_300px] flex-col overflow-y-auto rounded-[10px] border border-border bg-card p-1.5">
        {#if groups.length === 0}<p class="p-4 text-sm text-muted-foreground">No sessions match “{query}”.</p>{/if}
        {#each groups as g, gi (g.label + gi)}
          <p class="px-3.5 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p>
          {#each g.items as s (s.id)}
            {@const prCount = prs.get(s.id)?.length ?? 0}
            <!-- Right-click a row = its ⋯ menu (canvas board 11). -->
            <ContextMenu.Root>
            <ContextMenu.Trigger>
            {#snippet child({ props })}
            <div {...props} class="group/row relative rounded-lg data-[state=open]:bg-muted/50">
            <button type="button" onclick={() => void select(s.id)} aria-current={s.id === selectedId ? "true" : undefined}
              class="flex w-full flex-col gap-0.5 rounded-lg px-3.5 py-3 pr-11 text-left {s.id === selectedId ? 'bg-muted ring-1 ring-border' : 'hover:bg-muted/50'}">
              <span class="flex items-center justify-between gap-2">
                <span class="truncate text-sm font-semibold">{sessionTitle(s)}</span>
                {#if prCount > 0}<span class="shrink-0 rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">{prCount} PR{prCount === 1 ? "" : "s"}</span>{/if}
              </span>
              <span class="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{dateLine(s)}{minutes(s) ? ` · ${minutes(s)} min` : ""} · {tonnes(sessionVolumeKg(s))}
                {#if weekTag(s)}{@const t = weekTag(s)!}<span class="rounded px-1.5 py-0.5 text-[11px] font-semibold {t.easy ? 'bg-warning/15 text-warning' : 'border border-border'}">{t.text}</span>{/if}</span>
            </button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger aria-label="More for {sessionTitle(s)}"
                class="absolute top-2.5 right-2 grid size-8 place-items-center rounded-md text-muted-foreground opacity-0 hover:bg-background/60 hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100 data-[state=open]:opacity-100">
                <EllipsisIcon class="size-4" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end" class="min-w-56"><SessionMenuItems session={s} {sessions} kind="dropdown" onpost={post} /></DropdownMenu.Content>
            </DropdownMenu.Root>
            </div>
            {/snippet}
            </ContextMenu.Trigger>
            <ContextMenu.Content class="min-w-56"><SessionMenuItems session={s} {sessions} kind="context" onpost={post} /></ContextMenu.Content>
            </ContextMenu.Root>
          {/each}
        {/each}
      </nav>

      {#if selected}
        {@const sessionPrs = prs.get(selected.id) ?? []}
        <section bind:this={detailEl} data-guide="session-detail" class="flex min-w-0 flex-[999_1_520px] scroll-mt-14 flex-col gap-4 rounded-[10px] border border-border bg-card px-[22px] py-5">
          <div>
            <h2 class="text-xl font-bold">{sessionTitle(selected)}</h2>
            <p class="mt-1 text-[13px] text-muted-foreground">
              {new Date(selected.startedAtMs).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
              · {new Date(selected.startedAtMs).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}–{new Date(selected.endedAtMs ?? selected.startedAtMs).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
              {#if selected.source}· {selected.source.parentName}{/if}
            </p>
            {#if sessionEffort(selected)}
              {@const eff = sessionEffort(selected)!}
              {@const from = selected.blocks.find((b) => b.id === eff.fromBlockId)}
              <span class="mt-2 inline-flex rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-xs text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                Done at {eff.pct}%{!eff.fromStart && from ? ` from ${blockDisplayName(from)} on` : ""}
              </span>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div class="rounded-lg bg-muted p-3"><div class="text-lg font-bold">{minutes(selected) ? `${minutes(selected)} min` : "–"}</div><div class="text-xs text-muted-foreground">Duration</div></div>
            <div class="rounded-lg bg-muted p-3"><div class="text-lg font-bold">{workingSetCount(selected)}</div><div class="text-xs text-muted-foreground">Working sets</div></div>
            <div class="rounded-lg bg-muted p-3"><div class="text-lg font-bold">{tonnes(sessionVolumeKg(selected))}</div><div class="text-xs text-muted-foreground">Volume</div></div>
            <div class="rounded-lg bg-muted p-3"><div class="text-lg font-bold {sessionPrs.length ? 'text-warning' : ''}">{sessionPrs.length}</div><div class="text-xs text-muted-foreground">Records</div></div>
          </div>

          <div class="overflow-x-auto">
            <Table.Root class="w-full min-w-[540px] border-collapse text-[13px]">
              <Table.Header>
                <Table.Row class="text-left text-xs text-muted-foreground">
                  <Table.Head class="px-2.5 py-2 font-medium">Exercise</Table.Head>
                  <Table.Head class="px-2.5 py-2 font-medium">Sets</Table.Head>
                  <Table.Head class="px-2.5 py-2 font-medium">Best set</Table.Head>
                  <Table.Head class="px-2.5 py-2 font-medium">e1RM</Table.Head>
                  <Table.Head class="px-2.5 py-2 font-medium">vs last time</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each ordered(selected) as b (b.id)}
                  {@const best = b.type === "strength" ? bestWorkingSet((b.data as StrengthBlockData).sets) : null}
                  {@const change = changeText(selected.id, b.id)}
                  {@const isPr = sessionPrs.some((p) => p.blockId === b.id)}
                  <Table.Row class="border-t border-border align-top">
                    <Table.Cell class="px-2.5 py-2.5 font-medium">
                      {#if b.type === "strength" && (b.data as StrengthBlockData).exerciseId}
                        <ExerciseHoverCard exerciseId={(b.data as StrengthBlockData).exerciseId!} name={blockDisplayName(b)} {sessions} class="hover:underline">{blockDisplayName(b)}</ExerciseHoverCard>
                      {:else}{blockDisplayName(b)}{/if}
                      {#if isPr}<span class="ml-1.5 rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">PR</span>{/if}
                      {#if lighterLine(b)}<div class="mt-0.5 text-xs font-normal text-sky-700 dark:text-sky-300">{lighterLine(b)}</div>{/if}
                    </Table.Cell>
                    <Table.Cell class="px-2.5 py-2.5 text-muted-foreground">{b.type === "strength" ? setsText(b) : b.type === "cardio" ? "Cardio" : b.type === "mobility" ? "Mobility" : ((b.data as { summary?: string }).summary ?? "")}</Table.Cell>
                    <Table.Cell class="px-2.5 py-2.5">{best ? formatSetLoad(best, weightUnit(), undefined, blockDisplayName(b)) : "—"}</Table.Cell>
                    <Table.Cell class="px-2.5 py-2.5">{best && best.weight > 0 ? formatEstimate(estimated1RM(best.weight, best.reps), weightUnit(), { about: false }) : "—"}</Table.Cell>
                    <Table.Cell class="px-2.5 py-2.5 {change?.tone ?? ''}">{change?.text ?? ""}</Table.Cell>
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </div>

          {#if selected.note?.trim()}
            <div class="flex flex-col gap-1.5">
              <h3 class="text-[13px] font-semibold">Notes</h3>
              <p class="text-[13px] leading-relaxed text-muted-foreground">{selected.note}</p>
            </div>
          {/if}
        </section>
      {/if}
    </div>
  {/if}
</div>

<Composer bind:open={posting} workoutId={postId} />
