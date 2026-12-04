<!-- The block on a split's page: "Run as a block" when there's none (B3), else the block's weeks with
     Change, How it's going and ⋯ (Rename, Pause or Pick up, End) (B6). -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { CalendarRange, ChevronRight, MoreHorizontal, Pause, Pencil, Play, CircleX } from "lucide-svelte";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { toast } from "svelte-sonner";
  import BlockWeekTiles from "./BlockWeekTiles.svelte";
  import BlockSetupSheet from "./BlockSetupSheet.svelte";
  import RenameBlockSheet from "./RenameBlockSheet.svelte";
  import { blocks, loadBlocks, saveBlock } from "./blocksStore";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blockToday, blockTitle, endBlock, pauseBlock, resumeBlock, type BlockToday } from "@logit/core/domain/mesocycle";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const { split }: { split: WorkoutSplit } = $props();

  let setup = $state(false);
  let renaming = $state(false);
  let sessions = $state<WorkoutSession[]>([]);
  $effect(() => { void loadBlocks(); void listRecentSessions(200).then((s) => (sessions = s)).catch(() => {}); });

  const block = $derived($blocks.filter((b) => b.plan.kind === "split" && b.plan.splitId === split.id && b.startedAtMs && b.endedAtMs == null)
    .sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0))[0] ?? null);
  // A drafted block on this split (copied from a post, B17, or drafted on the web, B61): set it up and start it.
  const draft = $derived(block ? null : $blocks.find((b) => b.plan.kind === "split" && b.plan.splitId === split.id && !b.startedAtMs && b.plannedStartMs) ?? null);
  const today = $derived<BlockToday | null>(block ? blockToday(block, Date.now(), split, sessions) : null);
  const title = $derived(block ? blockTitle(block, split.name) : "");
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const line = $derived.by(() => {
    if (!today || !block) return "";
    const end = block.startedAtMs! + block.weeks.length * 7 * 86_400_000 - 86_400_000;
    const after = block.endsWith === "repeat" ? "then starts again" : "then asks what's next";
    if (today.status === "upcoming") return `Starts ${fmt(block.startedAtMs!)} · ${block.weeks.length} weeks`;
    if (today.status === "paused") return `Paused at week ${today.number} of ${today.of}`;
    if (today.status === "done") return "Done: see how it went";
    return `Week ${today.number} of ${today.of} · ends ${fmt(end)}, ${after}`;
  });

  async function pause() { if (block) { await saveBlock(pauseBlock(block, Date.now(), "break")); toast(`${title} paused. Its weeks wait.`); } }
  async function resume() { if (block) { await saveBlock(resumeBlock(block, Date.now(), split, sessions)); toast(`${title}: back at week ${today?.number}`); } }
  async function end() {
    if (!block) return;
    const before = block;
    await saveBlock(endBlock(block, Date.now()));
    toast(`${title} ended`, { action: { label: "Undo", onClick: () => void saveBlock({ ...before, updatedAtMs: Date.now() }) } });
  }
</script>

{#if !block && draft}
  <section class="mx-3 my-2 flex flex-col gap-3 rounded-xl border border-dashed border-input p-3" aria-label="A block drafted">
    <div class="flex flex-col"><b class="text-[15px] font-semibold">{blockTitle(draft, split.name)} · draft</b><span class="text-[13px] text-muted-foreground">{draft.weeks.length} weeks, ready when you are. Nothing starts until you press Start.</span></div>
    <BlockWeekTiles weeks={draft.weeks} />
    <button type="button" class="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => (setup = true)}>Set it up and start</button>
  </section>
{:else if !block}
  <button type="button" class="mx-3 my-2 flex items-center gap-3 rounded-xl border border-dashed border-input p-3 text-left active:scale-[0.99]" onclick={() => (setup = true)} data-testid="run-as-block">
    <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted"><CalendarRange class="size-5" /></span>
    <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">Run as a block</b><span class="text-[13px] text-muted-foreground">A few weeks with an easier week at the end</span></span>
    <ChevronRight class="size-4 text-muted-foreground" />
  </button>
{:else if today}
  <section class="mx-3 my-2 flex flex-col gap-3 rounded-xl border border-border bg-card p-3" aria-label={title} data-testid="split-block">
    <div class="flex items-start justify-between gap-2">
      <div class="flex flex-col"><b class="text-[15px] font-semibold">{title}</b><span class="text-[13px] text-muted-foreground">{line}</span></div>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground" aria-label="More for {title}"><MoreHorizontal class="size-5" /></DropdownMenu.Trigger>
        <DropdownMenu.Content align="end">
          <DropdownMenu.Item onSelect={() => (renaming = true)}><Pencil /> Rename</DropdownMenu.Item>
          {#if today.status === "paused"}
            <DropdownMenu.Item onSelect={() => void resume()}><Play /> Pick up at week {today.number}</DropdownMenu.Item>
          {:else if today.status === "running"}
            <DropdownMenu.Item onSelect={() => void pause()}><Pause /> Pause the block</DropdownMenu.Item>
          {/if}
          <DropdownMenu.Item class="text-destructive" onSelect={() => void end()}><CircleX /> End the block</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </div>
    <BlockWeekTiles weeks={block.weeks} current={today.status === "running" || today.status === "paused" ? today.number : null} done={today.status === "upcoming" ? 0 : today.status === "done" ? block.weeks.length : today.number - 1} />
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="h-11 rounded-xl border border-border text-sm font-medium" onclick={() => (setup = true)}>Change</button>
      <button type="button" class="h-11 rounded-xl border border-border text-sm font-medium" onclick={() => void goto(`/blocks/${block.id}`)}>{today.status === "done" ? "How it went" : "How it's going"}</button>
    </div>
  </section>
{/if}

<BlockSetupSheet open={setup} onOpenChange={(v) => (setup = v)} plan={{ kind: "split", splitId: split.id }} planName={split.name} block={block ?? draft} title={!block && draft ? `Run ${split.name} as a block` : undefined} />
{#if block}
  <RenameBlockSheet bind:open={renaming} name={block.name ?? ""} placeholder={blockTitle({ name: undefined }, split.name)} onsave={(name) => void saveBlock({ ...block, name: name || undefined })} />
{/if}
