<!-- Lighter for a while (mock-up "How hard was that?", board 5): a training block that plans some lifts, or
     all of them, at a % until a date or until "I'm back", optionally building back up to 100% each week. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { chip, segment, segmentTrack } from "$lib/components/ui/choice";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import DateField from "$lib/components/ui/date-field";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import { X } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import { toast } from "svelte-sonner";
  import type { TrainingBlockTagReason } from "@logit/core/domain/trainingBlockTag";
  import { deleteLighterGroup, endLighterGroup, groupLabel, saveLighterGroup, type LighterGroup } from "./lighterBlocks";

  const { open, onOpenChange, group = null, seed = {} }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    /** Editing this block; otherwise a new one. */
    group?: LighterGroup | null;
    /** A new block's starting lifts and %. */
    seed?: { lifts?: { id?: string; name: string }[]; allLifts?: boolean; pct?: number };
  } = $props();

  const REASONS: [TrainingBlockTagReason, string][] = [["injury", "Injury"], ["tempo-technique-change", "Changing technique"], ["other", "Other"]];
  const PCTS = [90, 80, 70, 60, 50];
  const isoOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const msOf = (iso: string, end: boolean) => new Date(`${iso}T${end ? "23:59:59.999" : "00:00:00.000"}`).getTime();

  let reason = $state<TrainingBlockTagReason>("injury");
  let note = $state("");
  let allLifts = $state(false);
  let lifts = $state<{ id?: string; name: string }[]>([]);
  let pct = $state(70);
  let startIso = $state(isoOf(Date.now()));
  let hasEnd = $state(true);
  let endIso = $state(isoOf(Date.now() + 14 * 86_400_000));
  let ramp = $state(true);
  let saving = $state(false);

  // Fill the form each time it opens.
  $effect(() => {
    if (!open) return;
    const g = group;
    reason = g?.reason ?? "injury";
    note = g?.note ?? "";
    allLifts = g ? g.allLifts : !!seed.allLifts;
    lifts = g ? [...g.lifts] : [...(seed.lifts ?? [])];
    pct = g?.loadPct ?? seed.pct ?? 70;
    startIso = isoOf(g?.startMs ?? Date.now());
    hasEnd = g ? g.endMs !== undefined : true;
    endIso = isoOf(g?.endMs ?? Date.now() + 14 * 86_400_000);
    ramp = g ? g.rampToFull : true;
  });

  const what = $derived(allLifts ? "Every lift" : lifts.length ? lifts.map((l) => l.name).join(", ") : "No lifts yet");
  const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const rampText = $derived(ramp && hasEnd ? `${pct}% to start, up a little each week, 100% by ${fmt(endIso)}.` : `${pct}% the whole time.`);
  // A coach's block: shown, not changed here (board 7).
  const fromCoach = $derived(group?.setBy ?? null);
  const canSave = $derived(!fromCoach && (allLifts || lifts.length > 0) && (reason !== "other" || !!note.trim()) && (!hasEnd || endIso > startIso));

  function addLift(sel: { name: string; exerciseId?: string }) {
    if (lifts.some((l) => (sel.exerciseId && l.id === sel.exerciseId) || l.name.toLowerCase() === sel.name.toLowerCase())) return;
    lifts = [...lifts, { id: sel.exerciseId, name: sel.name }];
  }

  async function save() {
    if (!canSave || saving) return;
    saving = true;
    try {
      await saveLighterGroup({
        reason, note: note.trim() || undefined, allLifts, lifts, loadPct: pct,
        startMs: msOf(startIso, false), endMs: hasEnd ? msOf(endIso, true) : undefined, rampToFull: hasEnd && ramp,
      }, group ?? undefined);
      toast(`${allLifts ? "Every lift" : `${lifts.length} ${lifts.length === 1 ? "lift" : "lifts"}`} at ${pct}%${hasEnd ? ` until ${fmt(endIso)}` : ""}`);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that");
    } finally {
      saving = false;
    }
  }

  async function imBack() {
    if (!group) return;
    await endLighterGroup(group);
    toast(`${groupLabel(group)} ended. Plans are back to full.`);
    onOpenChange(false);
  }

  async function remove() {
    if (!group) return;
    await deleteLighterGroup(group);
    onOpenChange(false);
  }
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-4 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">{group ? groupLabel(group) : "Lighter for a while"}</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">{fromCoach ? `From your coach, ${fromCoach.name}. Ask them to change or end it.` : "A training block that plans lighter weights."}</span>
    </div>
    <fieldset class={fromCoach ? "pointer-events-none flex flex-col gap-4 opacity-60" : "contents"} disabled={!!fromCoach}>

    <div class="flex flex-col gap-2">
      <span class="text-[13px] text-muted-foreground">Why</span>
      <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why">
        {#each REASONS as [id, label] (id)}
          <button type="button" role="radio" aria-checked={reason === id} class={chip(reason === id)} onclick={() => (reason = id)}>{label}</button>
        {/each}
      </div>
      <input class="h-11 rounded-xl border border-input bg-background px-3 text-[15px]" aria-label="Note" placeholder={reason === "other" ? "What it's for (needed)" : "e.g. Left shoulder"} bind:value={note} />
    </div>

    <div class="flex flex-col gap-2">
      <span class="text-[13px] text-muted-foreground">Which lifts</span>
      <div class={segmentTrack} role="radiogroup" aria-label="Which lifts">
        <button type="button" role="radio" aria-checked={!allLifts} class={segment(!allLifts)} onclick={() => (allLifts = false)}>These lifts</button>
        <button type="button" role="radio" aria-checked={allLifts} class={segment(allLifts)} onclick={() => (allLifts = true)}>All lifts</button>
      </div>
      {#if !allLifts}
        <div class="flex flex-col gap-2" transition:slide={{ duration: 160 }}>
          {#if lifts.length}
            <div class="flex flex-wrap gap-1.5">
              {#each lifts as l (l.id ?? l.name)}
                <span class="flex h-9 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-[13px]">
                  {l.name}
                  {#if !fromCoach}<button type="button" class="flex size-8 items-center justify-center rounded-full" aria-label="Take {l.name} out" onclick={() => (lifts = lifts.filter((x) => x !== l))}><X class="size-3.5" /></button>{/if}
                </span>
              {/each}
            </div>
          {/if}
          <ExerciseSearchInput clearOnConfirm placeholder="Add a lift" onConfirm={addLift} />
        </div>
      {/if}
    </div>

    <div class="flex flex-col gap-2">
      <span class="text-[13px] text-muted-foreground">Lift at</span>
      <div class={segmentTrack} role="radiogroup" aria-label="Lift at">
        {#each PCTS as p (p)}
          <button type="button" role="radio" aria-checked={pct === p} class={segment(pct === p)} onclick={() => (pct = p)}>{p}%</button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <div class="flex flex-col gap-1.5"><span class="text-[13px] text-muted-foreground">From</span><DateField bind:value={startIso} aria-label="From" /></div>
      {#if hasEnd}
        <div class="flex flex-col gap-1.5" transition:slide={{ duration: 160, axis: "x" }}><span class="text-[13px] text-muted-foreground">Until</span><DateField bind:value={endIso} minIso={startIso} aria-label="Until" /></div>
      {/if}
    </div>
    <label class="flex min-h-12 items-center gap-3">
      <span class="flex flex-1 flex-col"><span class="text-[15px]">Until I say I'm back</span><span class="text-[13px] text-muted-foreground">No end date</span></span>
      <Switch checked={!hasEnd} label="Until I say I'm back" onchange={(v) => (hasEnd = !v)} />
    </label>
    {#if hasEnd}
      <label class="flex min-h-12 items-center gap-3 border-t border-border pt-2" transition:slide={{ duration: 160 }}>
        <span class="flex flex-1 flex-col"><span class="text-[15px]">Build back up</span><span class="text-[13px] text-muted-foreground">{rampText}</span></span>
        <Switch checked={ramp} label="Build back up" onchange={(v) => (ramp = v)} />
      </label>
    {/if}

    <p class="text-[13px] text-muted-foreground">{what} planned at {pct}% of where you were. Nothing you lift while it's on lowers your plans afterwards.</p>
    </fieldset>

    <div class="flex flex-col gap-2 pb-1">
      {#if fromCoach}
        <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => onOpenChange(false)}>Close</button>
      {:else}
        <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={!canSave || saving} onclick={save}>{saving ? "Saving…" : "Save"}</button>
      {/if}
      {#if group && !fromCoach}
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={imBack}>I'm back</button>
          <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium text-destructive" onclick={remove}>Delete</button>
        </div>
      {/if}
    </div>
  </Dialog.Content>
</Dialog.Root>
