<script lang="ts">
  import ActionSheet from "$lib/components/ActionSheet.svelte";
  import { addButton } from "$lib/components/ui/choice";
  import { ArrowDownUp } from "lucide-svelte";
  import { openAllSignal } from "$lib/features/session/openAll";
  import { foldFor } from "$lib/features/session/stage";
  import { untrack } from "svelte";
  // A workout block from a plugin (docs/plugin-workout-blocks.md, design canvas B1): drawn
  // from the plugin's declaration with the app's own parts. Without the declaration (plugin
  // removed, another phone) it's the plain view from the block's own data (B3).
  import { get } from "svelte/store";
  import { Check, ChevronDown, ChevronRight, GripVertical, Link2, MoreHorizontal, Plus, Puzzle, RotateCcw, Trash2 } from "lucide-svelte";
  import ConfirmDialog from "$lib/components/Dialogs/ConfirmDialog.svelte";
  import { profile } from "$lib/stores/profile.store";
  import { reveal } from "$lib/transitions";
  import type { BlockBaseProps } from "$lib/features/session/blocks/types";
  import { getBlockDeclaration } from "$lib/plugins/blockPluginStore";
  import {
    addEntry, fieldOptions, PLUGIN_BLOCK_PREFIX, removeEntry, setBlockFieldValue, setEntryDone, setEntryValue, updatePluginBlock,
    type BlockValue, type PluginBlockData,
  } from "@logit/core/domain/blockPlugin";
  import BlockFieldInput from "./BlockFieldInput.svelte";
  import PluginBlockView from "./PluginBlockView.svelte";
  import { formatBlockValue } from "./format";

  let { blockId, blockType, data, saving, grouped = false, round, stage, onReorder, gripAction, onGroup, onDelete, onMutate }: BlockBaseProps<PluginBlockData> = $props();

  const decl = $derived(blockType ? getBlockDeclaration(blockType.slice(PLUGIN_BLOCK_PREFIX.length)) : null);
  // A block that runs a lift (the Weight finder) is named by the lift: a Find your weights week
  // has one per exercise, and six rows all called "Weight finder" can't be told apart.
  const lift = $derived.by(() => {
    const key = data.blockShape.find(([, type]) => type === "exercise")?.[0];
    const v = key ? data.blockFields[key] : null;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  });
  const unit = $derived($profile.weightUnit);
  let collapsed = $state(
    untrack(() => stage) ? foldFor(untrack(() => stage)!, get(profile).blocksCollapsedByDefault) : get(profile).blocksCollapsedByDefault,
  );

  // Done and upcoming blocks fold, the one you're on opens (stage.ts); a tap overrides until the stage changes.
  let seenStage = untrack(() => stage);
  $effect(() => {
    const st = stage;
    untrack(() => {
      if (!st || st === seenStage) return;
      seenStage = st;
      collapsed = foldFor(st, get(profile).blocksCollapsedByDefault);
    });
  });

  // "Open every exercise" in the workout menu.
  let seenOpenAll = get(openAllSignal);
  $effect(() => {
    const n = $openAllSignal;
    untrack(() => {
      if (n === seenOpenAll) return;
      seenOpenAll = n;
      collapsed = false;
    });
  });
  let confirmRemove = $state(false);
  let menuOpen = $state(false);
  let moreOpen = $state<Record<string, boolean>>({});

  // A group's "by round" view shows only that round's entry.
  const shown = $derived(round === undefined ? data.entries : data.entries.slice(round, round + 1));
  const done = $derived(shown.filter((e) => e.done !== false));
  const open = $derived(shown.filter((e) => e.done === false));
  const columns = $derived(data.shape.filter(([, , , col]) => col));

  function change(fn: (d: PluginBlockData) => PluginBlockData) {
    if (!decl) return;
    void onMutate((s) => updatePluginBlock(s, blockId, decl, fn));
  }
  /** Earlier values of a text field in this block, for its suggestions. */
  const previous = (key: string) => [...new Set(data.entries.map((e) => e.values[key]).filter((v): v is string => typeof v === "string" && !!v))];
  const entryNo = (id: string) => data.entries.findIndex((e) => e.id === id) + 1;
</script>

<div class={stage === "current" ? "" : "border-t border-border bg-muted/20"}>
  <div class="flex items-center pl-1 pr-1">
    <button type="button" class="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing"
      style="touch-action: none" use:gripAction aria-label={grouped ? "Drag to reorder within the group" : "Drag to reorder"} tabindex="-1" disabled={saving}>
      <GripVertical class="h-4 w-4" />
    </button>
    <button type="button" class="flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
      onclick={() => (collapsed = !collapsed)} disabled={saving} aria-label={collapsed ? "Expand" : "Collapse"}>
      {#if collapsed}<ChevronRight class="h-4 w-4" />{:else}<ChevronDown class="h-4 w-4" />{/if}
    </button>
    <span class="flex min-w-0 flex-1 items-center gap-2 pl-1 pr-2">
      <Puzzle class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span class="min-w-0 truncate"><span class="font-semibold {stage === 'current' ? 'text-[17px]' : 'text-[15px]'}">{lift ?? decl?.name ?? data.name}</span>{#if lift}<span class="text-[13px] text-muted-foreground"> · {decl?.name ?? data.name}</span>{/if}</span>
    </span>
    <span class="flex shrink-0 items-center gap-1 pr-1 text-xs tabular-nums {data.entries.length && done.length === data.entries.length ? 'text-success' : 'text-muted-foreground'}">
      {#if data.entries.length && done.length === data.entries.length}<Check class="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />{/if}{done.length} of {data.entries.length}
    </span>
    <button type="button" class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50"
      disabled={saving} aria-label="More actions for {data.name}" onclick={() => (menuOpen = true)}>
      <MoreHorizontal class="h-5 w-5" />
    </button>
    <ActionSheet open={menuOpen} onOpenChange={(v) => (menuOpen = v)} title={decl?.name ?? data.name} subtitle="Plugin block" items={[
      ...(onGroup ? [{ icon: Link2, label: "Superset or circuit with…", onSelect: () => onGroup() }] : []),
      ...(onReorder ? [{ icon: ArrowDownUp, label: "Change the order", onSelect: onReorder }] : []),
      { icon: Trash2, label: "Remove from this workout", destructive: true, onSelect: () => (confirmRemove = true) },
    ]} />
    <ConfirmDialog title="Remove {data.name}?" description="Removes this block and everything logged in it." confirmLabel="Remove"
      {saving} onConfirm={onDelete} open={confirmRemove} onOpenChange={(v: boolean) => (confirmRemove = v)} />
  </div>

  {#if !collapsed}
    <div transition:reveal>
      {#if !decl}
        <PluginBlockView {data} missingPlugin />
      {:else}
        {#if decl.blockFields.length}
          <div class="flex flex-col gap-2.5 px-3.5 pb-2">
            {#each decl.blockFields as f (f.key)}
              <BlockFieldInput field={f} value={data.blockFields[f.key]} options={fieldOptions(decl, f)} {unit} disabled={saving}
                onchange={(v: BlockValue) => change(setBlockFieldValue(f.key, v))} />
            {/each}
          </div>
        {/if}

        {#each done as e (e.id)}
          <div class="flex min-h-11 items-center gap-2 border-t border-border/60 px-3.5 text-sm tabular-nums">
            <span class="w-16 shrink-0 text-muted-foreground">{decl.entry.one} {entryNo(e.id)}</span>
            <span class="min-w-0 flex-1 truncate">{columns.map(([k, t, label]) => [formatBlockValue(t, e.values[k], unit), t === "counter" || t === "number" || t === "scale" ? `${label} ` : ""]).filter(([v]) => v !== "–").map(([v, l]) => l + v).join(" · ")}</span>
            <button type="button" class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground" aria-label="Edit {decl.entry.one.toLowerCase()} {entryNo(e.id)}"
              disabled={saving} onclick={() => change(setEntryDone(e.id, false))}><RotateCcw class="h-4 w-4" /></button>
          </div>
        {/each}

        {#each open as e (e.id)}
          {@const required = decl.fields.filter((f) => !f.optional)}
          {@const optional = decl.fields.filter((f) => f.optional)}
          <div class="flex flex-col gap-2.5 border-t border-border/60 px-3.5 py-3" transition:reveal>
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold">{decl.entry.one} {entryNo(e.id)}</span>
              <button type="button" class="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground" aria-label="Remove {decl.entry.one.toLowerCase()} {entryNo(e.id)}"
                disabled={saving} onclick={() => change(removeEntry(e.id))}><Trash2 class="h-4 w-4" /></button>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              {#each required as f (f.key)}
                <div class={f.type === "counter" || f.type === "number" || f.type === "weight" || f.type === "duration" || f.type === "distance" ? "" : "col-span-2"}>
                  <BlockFieldInput field={f} value={e.values[f.key]} options={fieldOptions(decl, f)} suggestions={previous(f.key)} {unit} disabled={saving}
                    onchange={(v: BlockValue) => change(setEntryValue(e.id, f.key, v))} />
                </div>
              {/each}
            </div>
            {#if optional.length}
              {#if moreOpen[e.id]}
                <div class="flex flex-col gap-2.5" transition:reveal>
                  {#each optional as f (f.key)}
                    <BlockFieldInput field={f} value={e.values[f.key]} options={fieldOptions(decl, f)} suggestions={previous(f.key)} {unit} disabled={saving}
                      onchange={(v: BlockValue) => change(setEntryValue(e.id, f.key, v))} />
                  {/each}
                </div>
              {:else}
                <button type="button" class="min-h-10 self-start rounded-lg border border-border bg-background px-3 text-[13px] font-medium"
                  onclick={() => (moreOpen = { ...moreOpen, [e.id]: true })}>More: {optional.map((f) => f.label.toLowerCase()).join(", ")}</button>
              {/if}
            {/if}
            <button type="button" class="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
              disabled={saving} onclick={() => change(setEntryDone(e.id, true))}><Check class="h-4 w-4" /> Done</button>
          </div>
        {/each}

        <div class="flex flex-wrap gap-2 border-t border-border/60 px-3 pt-2 pb-3">
          <button type="button" class={addButton} disabled={saving} onclick={() => change(addEntry(decl))}>
            <Plus class="h-3.5 w-3.5" /> Add {decl.entry.one.toLowerCase()}
          </button>
        </div>
        <p class="px-3.5 pb-2 text-[13px] text-muted-foreground">{data.summary}</p>
      {/if}
    </div>
  {/if}
</div>
