<!-- Mark an injury or break (B22; was "Tag a training block"): a period whose workouts are kept but left out of
     these lifts' progress charts and plans' "last time". On one lift, several, or every lift; until a date
     or "not sure yet"; and, from here, plan them lighter for a while too (LighterBlockSheet). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import DateField from "$lib/components/ui/date-field";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import { chip } from "$lib/components/ui/choice";
  import { Tag, Trash2, X } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import { createTrainingBlockTag } from "@logit/core/usecases/progression/createTrainingBlockTag";
  import { closeTrainingBlockTag } from "@logit/core/usecases/progression/closeTrainingBlockTag";
  import { deleteTrainingBlockTag } from "@logit/core/usecases/progression/deleteTrainingBlockTag";
  import type { TrainingBlockTag, TrainingBlockTagReason } from "@logit/core/domain/trainingBlockTag";
  import { exerciseKey } from "@logit/core/domain/progression";
  import { createId } from "@logit/core/domain/ids";
  import { getProgressionDeps } from "$lib/usecases/progressionDeps";
  import { pushTrainingBlocks } from "$lib/sync/syncService";
  import LighterBlockSheet from "$lib/features/lighter/LighterBlockSheet.svelte";
  import ShiftSeasonSheet from "$lib/features/blocks/ShiftSeasonSheet.svelte";
  import { blocks, loadBlocks } from "$lib/features/blocks/blocksStore";
  import { seasonIds, seasonView } from "@logit/core/domain/season";

  const {
    exercise,
    initialStartIso,
    initialEndIso,
    triggerLabel = "Mark an injury or break",
    triggerVariant = "outline",
    onSaved,
  }: {
    exercise: { id?: string; name: string };
    /** Seeds the form's date range — e.g. session edit passes the session's own date. */
    initialStartIso?: string;
    initialEndIso?: string;
    triggerLabel?: string;
    triggerVariant?: "outline" | "ghost" | "secondary";
    /** Called after a period is saved, ended, or deleted, so the caller can refresh its trend. */
    onSaved?: () => void;
  } = $props();

  const REASONS: [TrainingBlockTagReason, string][] = [
    ["injury", "Injury"], ["tempo-technique-change", "Changing tempo or technique"], ["deliberate-variation", "Just different for a while"], ["other", "Something else"],
  ];
  const LABEL = Object.fromEntries(REASONS) as Record<TrainingBlockTagReason, string>;
  const isoOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const msOf = (iso: string, end: boolean) => new Date(`${iso}T${end ? "23:59:59.999" : "00:00:00.000"}`).getTime();
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  let open = $state(false);
  let tags = $state<TrainingBlockTag[]>([]);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let lifts = $state<{ id?: string; name: string }[]>([]);
  let every = $state(false);
  let reason = $state<TrainingBlockTagReason>("injury");
  let startIso = $state(initialStartIso ?? isoOf(Date.now()));
  let hasEnd = $state(!!initialEndIso);
  let endIso = $state(initialEndIso ?? isoOf(Date.now() + 14 * 86_400_000));
  let note = $state("");
  let lighter = $state(false);
  let shifting = $state(false);
  // A meet season running: the plan keeps its dates through a break unless it's shifted (round 30, Tom).
  const meet = $derived(seasonIds($blocks).map((id) => seasonView($blocks, id, Date.now())).find((v) => v?.aim.kind === "meet" && v.parts.some((p) => p.status !== "done")) ?? null);

  $effect(() => {
    if (!open) return;
    lifts = [{ id: exercise.id, name: exercise.name }];
    every = false;
    error = null;
    void loadBlocks();
    void refresh();
  });

  async function refresh() {
    tags = await getProgressionDeps().trainingBlockTagRepo.listForExercise(exerciseKey(exercise));
  }

  async function save() {
    error = null;
    if (reason === "other" && !note.trim()) { error = "Say what it's for in the note."; return; }
    if (!every && !lifts.length) { error = "Pick a lift, or every lift."; return; }
    saving = true;
    try {
      const groupId = createId("tbg");
      const targets = every ? [{ name: "All lifts" }] : lifts;
      for (const l of targets) {
        await createTrainingBlockTag({
          exerciseId: "id" in l ? l.id : undefined, exerciseName: l.name,
          startMs: msOf(startIso, false), endMs: hasEnd ? msOf(endIso, true) : undefined,
          reason, note: note.trim() || undefined, allLifts: every || undefined, ...(targets.length > 1 || every ? { groupId } : {}),
        }, getProgressionDeps());
      }
      note = "";
      await refresh();
      void pushTrainingBlocks();
      onSaved?.();
      open = false;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't save that.";
    } finally {
      saving = false;
    }
  }

  async function end(tag: TrainingBlockTag) {
    await closeTrainingBlockTag(exerciseKey(exercise), tag.id, getProgressionDeps());
    await refresh(); void pushTrainingBlocks(); onSaved?.();
  }
  async function remove(tag: TrainingBlockTag) {
    await deleteTrainingBlockTag(tag.id, getProgressionDeps());
    await refresh(); void pushTrainingBlocks([tag.id]); onSaved?.();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger class="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground" data-variant={triggerVariant}>
    <Tag class="h-3 w-3" />
    {triggerLabel}
  </Dialog.Trigger>

  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-4 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">Mark an injury or break</Dialog.Title>
      <span class="text-[13px] text-muted-foreground">Workouts in it are kept, but left out of these lifts' progress charts.</span>
    </div>

    {#if tags.filter((t) => !t.loadPct).length}
      <div class="flex flex-col gap-1.5">
        {#each tags.filter((t) => !t.loadPct) as t (t.id)}
          <div class="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-[13px]">
            <span class="min-w-0"><b class="font-medium">{LABEL[t.reason] ?? "Marked"}</b>{t.note ? ` · ${t.note}` : ""}<br /><span class="text-muted-foreground">{fmt(t.startMs)} – {t.endMs ? fmt(t.endMs) : "not sure yet"}{t.allLifts ? " · every lift" : ""}</span></span>
            <span class="flex shrink-0 items-center gap-1">
              {#if !t.endMs}<button type="button" class="h-9 rounded-lg border border-border px-2.5 text-[13px] font-medium" onclick={() => end(t)}>End it</button>{/if}
              <button type="button" class="flex size-9 items-center justify-center rounded-lg text-muted-foreground" aria-label="Delete" onclick={() => remove(t)}><Trash2 class="size-4" /></button>
            </span>
          </div>
        {/each}
      </div>
    {/if}

    <div class="flex flex-col gap-2">
      <span class="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Lifts</span>
      <div class="flex flex-wrap gap-1.5">
        {#if every}
          <span class="flex h-9 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-[13px]">Every lift<button type="button" class="flex size-8 items-center justify-center rounded-full" aria-label="Not every lift" onclick={() => (every = false)}><X class="size-3.5" /></button></span>
        {:else}
          {#each lifts as l (l.id ?? l.name)}
            <span class="flex h-9 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-[13px]">{l.name}<button type="button" class="flex size-8 items-center justify-center rounded-full" aria-label="Take {l.name} out" onclick={() => (lifts = lifts.filter((x) => x !== l))}><X class="size-3.5" /></button></span>
          {/each}
          <button type="button" class={chip(false, "h-9")} onclick={() => (every = true)}>Every lift</button>
        {/if}
      </div>
      {#if !every}<div transition:slide={{ duration: 160 }}><ExerciseSearchInput clearOnConfirm placeholder="Add a lift" onConfirm={(e) => { if (!lifts.some((l) => l.name === e.name)) lifts = [...lifts, { id: e.exerciseId, name: e.name }]; }} /></div>{/if}
    </div>

    <div class="flex flex-col gap-2" role="radiogroup" aria-label="Why">
      <span class="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Why</span>
      {#each REASONS as [id, label] (id)}
        <button type="button" role="radio" aria-checked={reason === id} class="flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-[14px] font-medium {reason === id ? 'border-foreground' : 'border-border'}" onclick={() => (reason = id)}>
          <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {reason === id ? 'border-primary' : 'border-input'}">{#if reason === id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>{label}
        </button>
      {/each}
    </div>

    <div class="grid grid-cols-2 gap-2">
      <div class="flex flex-col gap-1.5"><span class="text-[13px] text-muted-foreground">From</span><DateField bind:value={startIso} aria-label="From" /></div>
      <div class="flex flex-col gap-1.5"><span class="text-[13px] text-muted-foreground">Until</span>
        {#if hasEnd}<DateField bind:value={endIso} minIso={startIso} aria-label="Until" />{:else}<button type="button" class="h-11 rounded-xl border border-input px-3 text-left text-[15px] text-muted-foreground" onclick={() => (hasEnd = true)}>Not sure yet</button>{/if}
      </div>
    </div>
    {#if hasEnd}
      <label class="flex min-h-11 items-center gap-3"><span class="flex-1 text-[14px]">Not sure when it ends</span><Switch checked={false} label="Not sure when it ends" onchange={(v) => (hasEnd = !v)} /></label>
    {/if}

    <label class="flex flex-col gap-1.5"><span class="text-[13px] text-muted-foreground">Note{reason === "other" ? " (needed)" : ""}</span>
      <input class="h-11 rounded-xl border border-input bg-background px-3 text-[15px]" placeholder="e.g. left wrist" bind:value={note} /></label>

    {#if error}<p class="text-[13px] text-destructive">{error}</p>{/if}
    <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => (lighter = true)}>Also plan {every || lifts.length > 1 ? "them" : "it"} lighter for a while…</button>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={saving} onclick={save}>{saving ? "Saving…" : "Save"}</button>
    {#if meet}
      <div class="flex flex-col gap-2 border-t border-border pt-3" transition:slide={{ duration: 160 }}>
        <p class="text-[13px] text-muted-foreground">Your meet plan ({meet.name}) keeps its dates unless you shift it.</p>
        <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => (shifting = true)}>Shift your meet plan too</button>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<LighterBlockSheet open={lighter} onOpenChange={(v) => (lighter = v)} seed={{ lifts: every ? [] : lifts, allLifts: every }} />
{#if meet}<ShiftSeasonSheet bind:open={shifting} v={meet} />{/if}
