<!-- One cell of a plan on the phone (canvas "One plan editor", board Phone-Cell): a week's sets, typed the way the
     web table takes them, with a key row for the characters a phone keyboard hides, what it reads as, and each
     set's type and numbers. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import * as Select from "$lib/components/ui/select";
  import { readCell, cellText, cellWords, type CellSet } from "@logit/core/domain/planCell";
  import { cardioWords, drillWords, readCardioCell, readDrillCell } from "@logit/core/domain/planCardio";
  import { formatWeight, fromDisplayWeight } from "@logit/core/domain/units";
  import { profile } from "$lib/stores/profile.store";
  import { SET_TYPE_META, type SetType } from "@logit/core/domain/workout";

  const { open, onOpenChange, title, subtitle, text, onsave, onfill, kind = "strength" }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    /** "Overhead Press · week 1" */
    title: string;
    subtitle?: string;
    text: string;
    /** The typed text; returns an error to show, or null when it's saved. */
    onsave: (text: string) => string | null;
    onfill?: () => void;
    /** Round 2 (canvas row TF): a cardio row takes pieces ("8x500m /3:30 @2:00/500m"), a drill reps or holds. */
    kind?: "strength" | "cardio" | "drill";
  } = $props();

  let draft = $state("");
  let error = $state<string | null>(null);
  let input = $state<HTMLInputElement | null>(null);
  $effect(() => { if (open) { draft = text; error = null; } });
  const strengthRead = $derived(kind === "strength" ? readCell(draft) : null);
  const otherRead = $derived(kind === "cardio" ? readCardioCell(draft) : kind === "drill" ? readDrillCell(draft) : null);
  const read = $derived(strengthRead ?? otherRead!);
  const sets = $derived(strengthRead?.ok ? strengthRead.sets : []);
  const KEYS = $derived(kind === "cardio"
    ? [["×", "x"], ["m", "m"], ["km", "km"], [":", ":"], ["/", " /"], ["@", "@"], [",", ", "]] as const
    : kind === "drill"
      ? [["×", "x"], [":", ":"], ["–", "-"], ["/side", "/side"], ["min", "min"]] as const
      : [["×", "x"], ["+", "+"], ["@", "@"], ["%", "%"], [",", ", "], ["kg", "kg"], ["RPE", "RPE"]] as const);
  // The kinds of set (canvas row ST, board Phone · a cell with the new kinds): each adds its short form.
  const KINDS = $derived(kind === "cardio"
    ? [["Pace", " @2:00/500m"], ["Zone", " @zone2"], ["Heart rate", " @hr140-150"], ["RPE", " @rpe7"], ["Easy", " easy"]] as const
    : kind === "drill" ? [] as const
      : [["Rest-pause", " RP"], ["Drops", " +2 drops"], ["Myo", " myo 4x5"], ["To failure", " F"], ["Each side", "/side"], ["In reserve", " @2rir"]] as const);
  function addKind(ins: string) {
    draft = draft.trimEnd() + ins;
    queueMicrotask(() => { input?.focus(); input?.setSelectionRange(draft.length, draft.length); });
  }
  /** The draft (typed in their unit) in words. */
  const words = $derived(strengthRead?.ok && strengthRead.sets.length ? cellWords(strengthRead.sets, (w) => formatWeight(fromDisplayWeight(w, $profile.weightUnit), $profile.weightUnit)).join(", ")
    : otherRead?.ok ? ("pieces" in otherRead.cell ? (otherRead.cell.pieces.length ? cardioWords(otherRead.cell).join(" · ") : "") : otherRead.cell.sets ? drillWords(otherRead.cell) : "") : "");
  function key(insert: string) {
    const el = input;
    if (!el) { draft += insert; return; }
    const a = el.selectionStart ?? draft.length, b = el.selectionEnd ?? draft.length;
    draft = draft.slice(0, a) + insert + draft.slice(b);
    queueMicrotask(() => { el.focus(); el.setSelectionRange(a + insert.length, a + insert.length); });
  }
  /** A set's type changed in the list: the text is rewritten from the sets. */
  function setType(i: number, t: SetType) {
    if (!read.ok) return;
    if (!strengthRead?.ok) return;
    const next: CellSet[] = strengthRead.sets.map((s, k) => (k === i ? { ...s, setType: t } : s));
    draft = cellText(next);
  }
  function done() {
    const e = onsave(draft);
    if (e) error = e; else onOpenChange(false);
  }
  const typeLabel = (t: string) => SET_TYPE_META.find((m) => m.type === t)?.label ?? t;
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5">
      <Dialog.Title class="text-lg font-semibold">{title}</Dialog.Title>
      {#if subtitle}<span class="text-[13px] text-muted-foreground">{subtitle}</span>{/if}
    </div>
    <label class="flex flex-col gap-1 text-xs text-muted-foreground">Sets
      <input bind:this={input} bind:value={draft} oninput={() => (error = null)} onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } }}
        autocapitalize="off" autocomplete="off" spellcheck="false" aria-invalid={!!error || !read.ok}
        class="h-12 rounded-lg border bg-background px-3 text-[17px] font-semibold tabular-nums text-foreground outline-none {error || !read.ok ? 'border-destructive' : 'border-info ring-[3px] ring-info/20'}" />
    </label>
    <div class="flex gap-1.5" role="group" aria-label="Insert">
      {#each KEYS as [label, ins] (label)}
        <button type="button" class="h-11 min-w-11 flex-1 rounded-lg border border-border bg-background text-[15px] font-semibold" aria-label={label === "×" ? "Times" : label === "+" ? "Plus, as many as you can" : label === "," ? "Comma, next set" : label} onclick={() => key(ins)}>{label}</button>
      {/each}
    </div>
    {#if KINDS.length}
    <div class="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" role="group" aria-label={kind === "cardio" ? "How hard" : "Kinds of set"}>
      {#each KINDS as [label, ins] (label)}
        <button type="button" class="h-9 shrink-0 rounded-full border border-border bg-background px-3 text-[13px] font-medium whitespace-nowrap" onclick={() => addKind(ins)}>{label}</button>
      {/each}
    </div>
    {/if}
    {#if error || !read.ok}
      <p class="text-[13px] text-destructive" role="alert">{error ?? (read.ok ? "" : read.error)}</p>
    {:else}
      <div>
        <p class="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground">{kind !== "strength" ? (words ? "READS AS" : "NOT THIS WEEK") : sets.length ? `READS AS ${sets.length} ${sets.length === 1 ? "SET" : "SETS"}` : "NOT THIS WEEK"}</p>
        {#if words}<p class="mb-1.5 text-sm font-medium">{words}</p>{/if}
        {#each sets as s, i (i)}
          <div class="flex items-center gap-2 border-t border-border py-1.5 text-sm tabular-nums">
            <span class="w-10 text-muted-foreground">Set {i + 1}</span>
            <Select.Root type="single" value={s.setType} onValueChange={(v) => setType(i, v as SetType)}>
              <Select.Trigger class="h-9 w-36 text-[13px]" aria-label="Set {i + 1} type">{typeLabel(s.setType)}</Select.Trigger>
              <Select.Content>
                {#each SET_TYPE_META.filter((m) => m.type !== "warmup") as m (m.type)}<Select.Item value={m.type} label={typeLabel(m.type)} />{/each}
              </Select.Content>
            </Select.Root>
            <span class="flex-1 text-right font-semibold">{cellText([{ ...s, setType: s.setType === "amrap" ? "amrap" : "normal" }])}</span>
          </div>
        {/each}
      </div>
    {/if}
    <div class="flex gap-2 pt-1">
      {#if onfill}<button type="button" class="h-11 flex-1 rounded-lg border border-border text-sm font-medium" onclick={() => { onOpenChange(false); onfill!(); }}>Fill the weeks…</button>{/if}
      <button type="button" class="h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={done}>Done</button>
    </div>
  </Dialog.Content>
</Dialog.Root>
