<script lang="ts">
  import { Check, X } from "lucide-svelte";
  import type { GripAction } from "$lib/features/session/blocks/types";
  import type { WeightUnit } from "@logit/core/domain/units";
  import { toDisplayWeight, fromDisplayWeight, roundDisplayWeight, trimWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { formatModeLoad } from "@logit/core/domain/bodyweight";
  import { setTypeMeta, type SetTarget } from "@logit/core/domain/workout";
  import { effortLabel } from "@logit/core/domain/effort";
  import { popIn } from "$lib/transitions";
  import { tagClass } from "$lib/components/ui/choice";
  import { planning } from "$lib/stores/planning.store";

  // One set: "# | Last | weight | reps | tick". The plan sits in the boxes as blue
  // placeholder text until the set is done or something else is typed; ticking an
  // untouched planned set logs the plan. Swipe the row left for edit and delete; edit
  // opens the set's details under it (kind, effort, rest, note). The number is the drag
  // handle for reordering. When Logit knows the real weights (a machine's settings, the plates or
  // dumbbells at your place), tapping the weight opens a picker (X2/X3); otherwise the
  // weight is typed right here.
  const {
    setNumber = 1,
    setType = "normal",
    reps = 0,
    weight = 0,
    weightUnit = "kg",
    bodyweight = false,
    assisted = false,
    rpe = null,
    targetRpe,
    prev = null,
    target = null,
    completed = false,
    disabled = false,
    gripAction,
    onRepsChange = () => {},
    onWeightChange = () => {},
    onComplete = () => {},
    onPickWeight,
    onRemove,
    optionsOpen = false,
    focusReps = false,
    focusWeight = false,
    label = null,
    lastPrefix = "",
    added = false,
    onEffort,
    effortOpen = false,
  } = $props<{
    setNumber?: number;
    setType?: string;
    reps?: number;
    weight?: number;
    weightUnit?: WeightUnit;
    /** Weights are relative to bodyweight: 0 = BW, −25 = assisted, +10 = added. */
    bodyweight?: boolean;
    /** The number is the machine's help, stored positive: shown "BW−25". */
    assisted?: boolean;
    rpe?: number | null;
    /** The coach's target effort for this set (R22): "@8" until they log their own. */
    targetRpe?: number;
    prev?: { reps: number; weight: number } | null;
    target?: SetTarget | null;
    completed?: boolean;
    disabled?: boolean;
    gripAction: GripAction;
    onRepsChange?: (reps: number) => void | Promise<void>;
    onWeightChange?: (weight: number) => void | Promise<void>;
    onComplete?: () => void | Promise<void>;
    /** Pick the weight from real settings instead of typing (X2/X3). */
    onPickWeight?: () => void;
    /** Editing a past session: the last cell takes the set out instead of ticking it. */
    onRemove?: () => void | Promise<void>;
    /** The set's options are open under the row (S-C). */
    optionsOpen?: boolean;
    /** Put the cursor in reps (a set ticked with nothing entered, or one just added). */
    focusReps?: boolean;
    /** Ticked with no weight and none planned: the weight box asks for it (decision 2). */
    focusWeight?: boolean;
    /** A letter tile instead of the set number: a superset's round, "A" and "B" (merged design). */
    label?: string | null;
    /** Before last time, e.g. the exercise's name in a round. */
    lastPrefix?: string;
    /** This week's plan added the set (B31): "Added" where last time goes. */
    added?: boolean;
    /** In a workout: opens (or closes) this done set's "Reps left?" under it (round 30, E1). */
    onEffort?: () => void;
    /** That question is open. */
    effortOpen?: boolean;
  }>();

  // A planned or last-time number sits in the box as a placeholder, which a screen reader doesn't read as a value.
  const uid = $props.id();
  const meta = $derived(setTypeMeta(setType));
  // Answered and folded: "2 left" stands where the tick was, and a tap on it changes the answer (board E1).
  const effortTag = $derived(!!onEffort && completed && rpe != null && !effortOpen);
  // Warm-ups aren't numbered (setNumber 0): read out as their type instead.
  const setName = $derived(setNumber ? `Set ${setNumber}` : meta.label);
  const shown = (kg: number) => roundDisplayWeight(toDisplayWeight(kg, weightUnit), weightUnit);

  const lastText = $derived(
    prev && prev.reps > 0 ? `${formatModeLoad(prev.weight, bodyweight ? "bodyweight" : assisted ? "assisted" : "external", weightUnit, { withUnit: false })} × ${prev.reps}` : "",
  );

  // Still only planned: nothing logged or typed yet.
  const planned = $derived(!!target && !completed && reps === 0);
  // The weight is the plan's until it's changed.
  const weightIsPlan = $derived(planned && Math.abs(weight - (target?.weight ?? 0)) < 0.001);

  const displayWeight = $derived(shown(weight));
  // Re-planned mid-workout and still to do: the old plan shows struck through under the new
  // numbers until the set is started ("Keep the plan" swaps back).
  const was = $derived.by(() => {
    const p = target?.planned;
    if (!weightIsPlan || !p || !target?.replanned) return null;
    return {
      weight: p.weight !== target.weight ? trimWeight(shown(p.weight)) : null,
      reps: p.reps !== target.reps ? String(p.reps) : null,
    };
  });
  // Bodyweight loads show "BW" in the box with the offset typed after it.

  const weightValue = $derived(
    weightIsPlan ? "" : displayWeight === 0 && (bodyweight || !completed) ? "" : trimWeight(displayWeight),
  );
  const weightPlaceholder = $derived(
    weightIsPlan
      ? displayWeight === 0 ? "" : trimWeight(displayWeight)
      : bodyweight || !$planning ? "" : prev && prev.weight !== 0 ? trimWeight(shown(prev.weight)) : "",
  );

  const bwPrefix = $derived(
    bodyweight ? (displayWeight > 0 ? "BW+" : "BW") : assisted ? (displayWeight > 0 || weightPlaceholder ? "BW−" : "BW") : "",
  );

  const repsValue = $derived(reps > 0 || completed ? String(reps) : "");
  const repsPlaceholder = $derived(
    // The plan's reps whatever the weight: a changed weight's reps were logged unasked (Martin, 2026-12-01, call 1).
    planned && target ? String(target.reps) : (meta.repsPlaceholder ?? (prev && prev.reps > 0 && $planning ? String(prev.reps) : "")),
  );

  let repsEl = $state<HTMLInputElement | null>(null);
  let weightEl = $state<HTMLInputElement | null>(null);
  $effect(() => {
    if (focusWeight && weightEl) weightEl.focus();
  });

  $effect(() => {
    if (focusReps && repsEl) {
      repsEl.focus();
      repsEl.select();
    }
  });

  function num(value: string) {
    // "82,5" from a comma keypad is 82.5.
    const n = Number(value.trim().replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }

  function selectAll(e: FocusEvent) {
    (e.currentTarget as HTMLInputElement).select();
  }

  function onWeightKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      repsEl?.focus();
      repsEl?.select();
    }
  }

  function onRepsKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      (e.currentTarget as HTMLInputElement).blur();
    }
  }

  const box =
    "h-10 w-full rounded-md border border-border bg-background px-2 text-center text-[15px] font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
  const planPh = "placeholder:font-medium placeholder:text-info";
  const plainPh = "placeholder:font-normal placeholder:text-muted-foreground";
  // Room under the number for the struck-through old plan, and a blue edge while re-planned.
  const wasBox = "pb-2 border-info/50 transition-colors";
</script>

<div
  class="grid grid-cols-[2rem_minmax(0,1fr)_5.5rem_3.25rem_2.75rem] items-center gap-1.5 px-3 py-0.5 transition-colors {completed
    ? 'bg-muted/40'
    : ''}"
>
  <!-- Set number: hold and drag to reorder. Details open from the swipe's edit button. -->
  <button
    type="button"
    class="flex h-11 flex-col items-center justify-center gap-0.5 rounded-md cursor-grab active:cursor-grabbing transition-colors duration-150 {optionsOpen ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}"
    style="touch-action: none"
    use:gripAction
    onclick={() => { if (completed) onEffort?.(); }}
    aria-label="{setName}, drag to reorder"
    tabindex="-1"
    data-testid="set-number"
    {disabled}
  >
    {#if label}
      <span class="flex size-6 items-center justify-center rounded-md bg-muted text-xs font-semibold text-foreground">{label}</span>
    {:else if meta.short}
      <span
        class="text-[11px] font-bold leading-none px-1 py-0.5 rounded-md border tabular-nums {meta.badgeClass}"
        title={meta.label}
      >
        {meta.short}
      </span>
    {:else}
      <span class="text-xs tabular-nums">{setNumber}</span>
    {/if}
    {#if rpe != null && !onEffort}
      <span class="whitespace-nowrap text-[9px] leading-none tabular-nums {optionsOpen ? '' : 'text-muted-foreground'}" title="RPE {rpe}" in:popIn>{effortLabel(rpe)}</span>
    {:else if targetRpe}
      <span class="whitespace-nowrap text-[10px] font-semibold leading-none tabular-nums text-info" title="Planned RPE {targetRpe}">@{targetRpe}</span>
    {/if}
  </button>

  <!-- Last time, for this set -->
  <span
    class="h-10 min-w-0 truncate text-left text-[13px] leading-10 tabular-nums text-muted-foreground"
    aria-label={`${setName}${added ? ", added this week" : ""}, ${lastText ? `last time ${lastText}` : "nothing last time"}`}
    role="img"
    data-testid="set-last"
  >
    {#if added}<span class="mr-1 rounded bg-muted px-1 py-0.5 text-[11px] font-semibold text-foreground">Added</span>{/if}{#if lastPrefix}<span class="text-foreground/80">{lastPrefix}</span>{#if lastText} · {/if}{/if}{lastText}
  </span>

  <!-- Weight -->
  {#if onPickWeight}
  <div class="relative">
    <button
      type="button"
      class="{box} {was?.weight ? wasBox : ''} {weightValue === '' ? (weightIsPlan ? 'font-medium text-info' : 'font-normal text-muted-foreground') : ''}"
      onclick={onPickWeight}
      {disabled}
      aria-label="{setName} weight: {weightValue || weightPlaceholder || 'not set'} {weightUnitLabel(weightUnit)}. Change"
      data-testid="set-weight"
    >
      {weightValue || weightPlaceholder || "–"}
    </button>
    {#if was?.weight}
      <span class="pointer-events-none absolute inset-x-0 bottom-0.5 text-center text-[9px] leading-none text-muted-foreground line-through tabular-nums" transition:popIn aria-hidden="true">{was.weight}</span>
    {/if}
  </div>
  {:else}
  <div class="relative">
    {#if bwPrefix}
      <span
        class="pointer-events-none absolute inset-y-0 flex items-center text-[13px] font-semibold
          left-2.5
          {weightIsPlan ? 'text-info' : 'text-muted-foreground'}"
        aria-hidden="true"
      >
        {bwPrefix}
      </span>
    {/if}
    <!-- Text + decimal keypad, so "82,5" is 82.5 (a number box dropped the comma: 825). Bodyweight
         sets keep the number box: their minus (assisted) isn't on every decimal keypad. -->
    <input
      class="{box} {was?.weight ? wasBox : ''} {weightIsPlan ? planPh : plainPh} {bwPrefix ? (bwPrefix !== 'BW' ? 'pl-[2.6rem] pr-1 text-left' : 'pl-[2.05rem] pr-1 text-left') : ''}"
      type={bodyweight ? "number" : "text"}
      inputmode={bodyweight ? undefined : "decimal"}
      step={weightUnit === "lbs" ? "1" : "0.5"}
      aria-label="{setName} weight ({bodyweight ? `${weightUnitLabel(weightUnit)} on top of bodyweight` : assisted ? `${weightUnitLabel(weightUnit)} assistance` : weightUnitLabel(weightUnit)})"
      placeholder={weightPlaceholder}
      aria-describedby={weightPlaceholder && !weightValue ? `${uid}-w` : undefined}
      value={weightValue}
      {disabled}
      onfocus={selectAll}
      onkeydown={onWeightKeydown}
      oninput={(e) => {
        // Only digits and one separator: a stray "−" from the keypad showed "4-12", which saved as 0 (round 30, Jess).
        const el = e.currentTarget as HTMLInputElement;
        if (bodyweight) return;
        const clean = el.value.replace(/[^0-9.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
        if (clean !== el.value) el.value = clean;
      }}
      onchange={(e) => void onWeightChange(fromDisplayWeight(num((e.currentTarget as HTMLInputElement).value), weightUnit))}
      data-testid="set-weight"
      bind:this={weightEl}
    />
    {#if weightPlaceholder && !weightValue}<span id="{uid}-w" class="sr-only">{weightIsPlan ? "planned" : "last time"} {weightPlaceholder}</span>{/if}
    {#if was?.weight}
      <span class="pointer-events-none absolute inset-x-0 bottom-0.5 text-center text-[9px] leading-none text-muted-foreground line-through tabular-nums" transition:popIn aria-hidden="true">{was.weight}</span>
    {/if}
  </div>
  {/if}

  <!-- Reps -->
  <div class="relative">
  <input
    bind:this={repsEl}
    class="{box} {was?.reps ? wasBox : ''} {planned ? planPh : plainPh} {repsPlaceholder.length > 3 ? 'placeholder:text-[13px] placeholder:tracking-tight' : ''}"
    type="number"
    min="0"
    inputmode="numeric"
    aria-label="{setName} reps"
    placeholder={repsPlaceholder}
    aria-describedby={repsPlaceholder && !repsValue ? `${uid}-r` : undefined}
    value={repsValue}
    {disabled}
    onfocus={selectAll}
    onkeydown={onRepsKeydown}
    onchange={(e) => void onRepsChange(Math.max(0, num((e.currentTarget as HTMLInputElement).value)))}
    data-testid="set-reps"
  />
  {#if repsPlaceholder && !repsValue}<span id="{uid}-r" class="sr-only">{planned ? "planned" : "suggested"} {repsPlaceholder}</span>{/if}
  {#if was?.reps}
    <span class="pointer-events-none absolute inset-x-0 bottom-0.5 text-center text-[9px] leading-none text-muted-foreground line-through tabular-nums" transition:popIn aria-hidden="true">{was.reps}</span>
  {/if}
  </div>

  {#if onRemove}
  <button
    type="button"
    class="flex h-11 w-11 items-center justify-center justify-self-center text-muted-foreground hover:text-destructive"
    onclick={() => void onRemove()}
    {disabled}
    aria-label="Remove set {setNumber}"
  >
    <X class="h-4 w-4" />
  </button>
  {:else if effortTag}
  <button
    type="button"
    class="flex h-11 w-11 items-center justify-center justify-self-center"
    onclick={() => onEffort?.()}
    aria-label="{setName}: {effortLabel(rpe)}. Change"
    data-testid="effort-tag"
    in:popIn
  >
    <span class={tagClass("neutral")}>{effortLabel(rpe)}</span>
  </button>
  {:else}
  <button
    type="button"
    data-guide="session-set-complete"
    class="flex h-11 w-11 items-center justify-center justify-self-center"
    onclick={() => void onComplete()}
    {disabled}
    aria-label={completed ? "Mark incomplete" : "Mark complete"}
  >
    <span
      class="flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors
        {completed
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-muted-foreground hover:border-primary'}"
    >
      {#if completed}<Check class="h-3 w-3" />{/if}
    </span>
  </button>
  {/if}
</div>
