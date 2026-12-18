<!-- Block setup (B4, B46): run a split, or whatever you log, as a block. The shape fills the weeks; tap a
     week to change it (B5); deload, what happens at the end and when it starts. Also edits a block (Change, B6). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { toast } from "svelte-sonner";
  import BlockWeekTiles from "./BlockWeekTiles.svelte";
  import WeekTypeSheet from "./WeekTypeSheet.svelte";
  import PlannersSheet from "./PlannersSheet.svelte";
  import { planWeeksWith, type PlannerOption } from "./planners";
  import { blocks, saveBlock } from "./blocksStore";
  import {
    BLOCK_TEMPLATES, blockTitle, currentBlock, endBlock, mondayOf, newMesocycle, nextMonday, pauseBlock, replanWeeks, setBlockWeek, templateLabel,
    type BlockDeload, type Mesocycle,
  } from "@logit/core/domain/mesocycle";
  import { addWeeks, weekIndex } from "@logit/core/domain/time";
  import type { WeekType } from "@logit/core/domain/weekTypes";

  const { open, onOpenChange, plan, planName, block = null, title, intro, onsaved }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    plan: Mesocycle["plan"];
    /** The split's name, for "Run Upper / Lower as a block". */
    planName?: string;
    /** Changing this block instead of starting one. */
    block?: Mesocycle | null;
    title?: string;
    intro?: string;
    onsaved?: (b: Mesocycle) => void;
  } = $props();

  let draft = $state<Mesocycle | null>(null);
  let startsNext = $state(true);
  let other = $state<"end" | "pause">("end");
  let picking = $state<number | null>(null);
  let saving = $state(false);

  $effect(() => {
    if (!open) return;
    const now = Date.now();
    draft = block ? structuredClone($state.snapshot(block) as Mesocycle) : newMesocycle({ plan, nowMs: now });
    startsNext = block?.startedAtMs ? block.startedAtMs > now : true;
  });

  const now = Date.now();
  const running = $derived(currentBlock($blocks, now));
  // Starting a block on another plan ends or pauses the one on now (one running block at a time).
  const clash = $derived(!block && running && running.id !== draft?.id ? running : null);
  const startMs = $derived(block?.startedAtMs && block.startedAtMs <= now ? block.startedAtMs : startsNext ? nextMonday(now) : mondayOf(now));
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const endsMs = $derived(draft ? addWeeks(startMs, draft.weeks.length) - 1 : 0);
  const deload = $derived<BlockDeload>(draft?.planner.prefs?.deload ?? "planned");
  const doneWeeks = $derived(block?.startedAtMs && block.startedAtMs <= now ? Math.max(0, weekIndex(block.startedAtMs, mondayOf(now))) : 0);

  let planners = $state(false);
  // B28: any planner, LogIt's or a plugin's; a plugin plans the weeks now.
  async function usePlanner(p: PlannerOption, prefs: Record<string, unknown>) {
    if (!draft) return;
    const d = p.id === "when-needed" ? "when-needed" : deload === "when-needed" ? "planned" : deload;
    if (!p.plugin) { draft = replanWeeks({ ...draft, planner: { id: p.id, prefs: { deload: d } }, pinnedWeeks: [] }, p.id === "531" ? Math.max(4, Math.round(draft.weeks.length / 4) * 4) : draft.weeks.length, d); return; }
    try {
      const r = await planWeeksWith(p, draft.weeks.length, d, prefs);
      draft = { ...draft, planner: { id: p.id, prefs: { ...prefs, deload: d } }, weeks: r.weeks, pinnedWeeks: [] };
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `${p.label} couldn't plan the weeks`);
    }
  }
  function shape(id: string) { if (draft) draft = replanWeeks({ ...draft, planner: { ...draft.planner, id }, pinnedWeeks: [] }, draft.weeks.length, deload); }
  function length(d: number) { if (draft) draft = replanWeeks(draft, Math.max(Math.max(1, doneWeeks + 1), Math.min(16, draft.weeks.length + d)), deload); }
  function setDeload(v: BlockDeload) { if (draft) draft = replanWeeks(draft, draft.weeks.length, v); }
  function setWeek(n: number, t: WeekType | null) { if (draft) draft = setBlockWeek(draft, n, t, Date.now()); }

  async function save() {
    if (!draft || saving) return;
    saving = true;
    // The block prop turns into the new block once it's saved; what this was is decided now.
    const changing = !!block?.startedAtMs;
    try {
      const at = Date.now();
      if (clash) await saveBlock(other === "end" ? endBlock(clash, at) : pauseBlock(clash, at, "break"));
      const { plannedStartMs: _p, ...rest } = draft;
      const b: Mesocycle = { ...rest, startedAtMs: startMs, updatedAtMs: at };
      await saveBlock(b);
      toast.success(changing ? "Block changed" : `${blockTitle(b, planName)} starts ${startMs <= at ? "this week" : fmt(startMs)}`);
      onsaved?.(b);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the block");
    } finally {
      saving = false;
    }
  }
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-4 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    {#if draft}
      <div class="flex flex-col gap-0.5">
        <Dialog.Title class="text-lg font-semibold">{title ?? (block ? `Change ${blockTitle(block, planName)}` : planName ? `Run ${planName} as a block` : "Start a block")}</Dialog.Title>
        <span class="text-[13px] text-muted-foreground">{intro ?? (plan.kind === "split" ? "Your split stays as it is. The block adds weeks around it." : "A few weeks with an easier one at the end. You don't need a split for it.")}</span>
      </div>

      <div class="flex flex-col gap-2">
        <span class="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Shape</span>
        <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Shape">
          {#each BLOCK_TEMPLATES as t (t.id)}
            {@const on = draft.planner.id === t.id}
            <button type="button" role="radio" aria-checked={on} class="flex min-h-16 items-start gap-2 rounded-xl border p-3 text-left transition-colors {on ? 'border-foreground bg-background' : 'border-border'}" onclick={() => shape(t.id)}>
              <span class="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2 {on ? 'border-primary' : 'border-input'}">{#if on}<span class="size-2 rounded-full bg-primary"></span>{/if}</span>
              <span class="flex flex-col"><b class="text-[14px] font-semibold">{t.label}</b><span class="text-[12px] text-muted-foreground">{t.text}</span></span>
            </button>
          {/each}
        </div>
      </div>

      <button type="button" class="-mt-1 h-10 self-start rounded-lg border border-border px-3 text-[13px] font-medium" onclick={() => (planners = true)}>
        {BLOCK_TEMPLATES.some((t) => t.id === draft!.planner.id) ? "More planners ›" : `Weeks: ${templateLabel(draft.planner.id)} ›`}
      </button>
      <div class="flex items-center justify-between">
        <span class="flex flex-col"><span class="text-[15px] font-medium">Weeks</span><span class="text-[13px] text-muted-foreground">Ends {fmt(endsMs)}</span></span>
        <div class="flex h-11 items-center rounded-lg border border-input">
          <button type="button" class="h-full w-11 text-lg disabled:opacity-40" aria-label="One week fewer" disabled={draft.weeks.length <= Math.max(1, doneWeeks + 1)} onclick={() => length(-1)}>−</button>
          <b class="w-8 text-center tabular-nums">{draft.weeks.length}</b>
          <button type="button" class="h-full w-11 text-lg disabled:opacity-40" aria-label="One week more" disabled={draft.weeks.length >= 16} onclick={() => length(1)}>+</button>
        </div>
      </div>
      <BlockWeekTiles weeks={draft.weeks} done={doneWeeks} onpick={(n) => (picking = n)} />
      <p class="-mt-2 text-[13px] text-muted-foreground">Tap a week to change what it does.{deload === "planned" && draft.endsWith === "repeat" ? ` Planned, and Repeat when it ends: an easier week every ${draft.weeks.length}th week until you stop it.` : ""}</p>

      <div class="flex flex-col gap-2">
        <span class="text-[15px] font-medium">Deload</span>
        <div class={segmentTrack} role="radiogroup" aria-label="Deload">
          {#each [["planned", "Planned"], ["when-needed", "When I need it"], ["off", "Off"]] as [v, l] (v)}
            <button type="button" role="radio" aria-checked={deload === v} class={segment(deload === v)} onclick={() => setDeload(v as BlockDeload)}>{l}</button>
          {/each}
        </div>
        {#if deload === "when-needed"}<span class="text-[13px] text-muted-foreground">No week set aside: Home asks when lifts stop moving, or after 6 weeks.</span>{/if}
      </div>

      <div class="flex flex-col gap-2">
        <span class="text-[15px] font-medium">When it ends</span>
        <div class={segmentTrack} role="radiogroup" aria-label="When it ends">
          <button type="button" role="radio" aria-checked={draft.endsWith === "ask"} class={segment(draft.endsWith === "ask")} onclick={() => (draft = { ...draft!, endsWith: "ask" })}>Ask me</button>
          <button type="button" role="radio" aria-checked={draft.endsWith === "repeat"} class={segment(draft.endsWith === "repeat")} onclick={() => (draft = { ...draft!, endsWith: "repeat" })}>Repeat it every time</button>
        </div>
      </div>

      {#if !block || !block.startedAtMs || block.startedAtMs > now}
        <div class="flex flex-col gap-2">
          <span class="text-[15px] font-medium">Starts</span>
          <div class={segmentTrack} role="radiogroup" aria-label="Starts">
            <button type="button" role="radio" aria-checked={!startsNext} class={segment(!startsNext)} onclick={() => (startsNext = false)}>This week · {fmt(mondayOf(now))}</button>
            <button type="button" role="radio" aria-checked={startsNext} class={segment(startsNext)} onclick={() => (startsNext = true)}>Next week · {fmt(nextMonday(now))}</button>
          </div>
        </div>
      {/if}

      {#if clash}
        <div class="flex flex-col gap-2 rounded-xl border border-border p-3">
          <span class="text-[14px]">{blockTitle(clash)} is on now. One block at a time:</span>
          <div class={segmentTrack} role="radiogroup" aria-label="The block on now">
            <button type="button" role="radio" aria-checked={other === "end"} class={segment(other === "end")} onclick={() => (other = "end")}>End it</button>
            <button type="button" role="radio" aria-checked={other === "pause"} class={segment(other === "pause")} onclick={() => (other = "pause")}>Pause it</button>
          </div>
        </div>
      {/if}

      <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={saving} onclick={save}>{saving ? "Saving…" : block?.startedAtMs ? "Save" : "Start the block"}</button>
    {/if}
  </Dialog.Content>
</Dialog.Root>

{#if draft && picking}
  <WeekTypeSheet open={picking !== null} onOpenChange={(v) => { if (!v) picking = null; }} week={picking} value={draft.weeks[picking - 1] ?? null}
    subtitle="{templateLabel(draft.planner.id)} · {fmt(addWeeks(startMs, picking - 1))} to {fmt(addWeeks(startMs, picking) - 1)}" onpick={(t) => setWeek(picking!, t)} />
{/if}

{#if draft}
  <PlannersSheet bind:open={planners} current={draft.planner.id} blockName={blockTitle(draft, planName)} onpick={(p, prefs) => void usePlanner(p, prefs)} onownweek={() => (picking = 1)} />
{/if}
