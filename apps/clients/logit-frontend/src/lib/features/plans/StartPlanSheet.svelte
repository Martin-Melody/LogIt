<!-- A plan or program's first day (round 30 call A, board A4): today, next Monday or a date picked. Week 1 runs
     seven days from it; until then Home keeps the lifter's split. -->
<script lang="ts">
  import { untrack } from "svelte";
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { DateField } from "$lib/components/ui/date-field";
  import { segment, segmentTrack } from "$lib/components/ui/choice";
  import { reveal } from "$lib/transitions";
  import { addDays, dayOfWeek, weekStartIso } from "@logit/core/domain/dateIso";
  import { fromDateInputValue } from "@logit/core/domain/CoachProgram";
  import { localDateIso } from "@logit/core/domain/nutrition";

  const { open, onOpenChange, name, weekdays = [], keepsSplit = false, onstart }: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    name: string;
    /** Week 1's training weekdays (0 = Sunday), when its days have them. */
    weekdays?: number[];
    /** The lifter has a split of their own, which Home keeps until the start. */
    keepsSplit?: boolean;
    /** Local midnight of the first day. */
    onstart: (startMs: number) => void;
  } = $props();

  const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = localDateIso();
  const monday = addDays(weekStartIso(today), 7);
  let pick = $state<"today" | "monday" | "date">("today");
  let dateIso = $state<string | undefined>(monday);
  $effect(() => {
    if (!open) return;
    // Next Monday by default when the plan's week starts on a Monday and today isn't one: week 1 lines up with the calendar.
    untrack(() => { pick = dayOfWeek(today) !== 1 && weekdays.includes(1) ? "monday" : "today"; dateIso = monday; });
  });
  const startIso = $derived(pick === "today" ? today : pick === "monday" ? monday : dateIso && dateIso >= today ? dateIso : today);
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, o);
  // Week 1 from its first training day to its last (the whole seven days when the days have no weekdays).
  const weekOne = $derived.by(() => {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(startIso, i));
    const training = weekdays.length ? dates.filter((d) => weekdays.includes(dayOfWeek(d))) : dates;
    const first = training[0] ?? dates[0]!, last = training.at(-1) ?? dates[6]!;
    return `${fmt(first)} – ${fmt(last)}`;
  });
  const ordered = $derived([...new Set(weekdays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)));
  const label = $derived(startIso === today ? "Start today" : pick === "monday" ? "Start on Monday" : `Start on ${LONG[dayOfWeek(startIso)]}`);
</script>

<Dialog.Root {open} {onOpenChange}>
  <Dialog.Content sheet class="flex flex-col gap-3.5 bg-card px-4">
    <Dialog.Title class="pr-8 text-lg font-semibold">Start {name}</Dialog.Title>
    <div class="flex flex-col gap-1.5">
      <span class="text-[13px] font-medium">First day</span>
      <div class={segmentTrack} role="radiogroup" aria-label="First day">
        <button type="button" role="radio" aria-checked={pick === "today"} class={segment(pick === "today")} onclick={() => (pick = "today")}>Today</button>
        <button type="button" role="radio" aria-checked={pick === "monday"} class={segment(pick === "monday")} onclick={() => (pick = "monday")}>{fmt(monday)}</button>
        <button type="button" role="radio" aria-checked={pick === "date"} class={segment(pick === "date")} onclick={() => (pick = "date")}>Pick a date</button>
      </div>
      {#if pick === "date"}
        <div transition:reveal><DateField bind:value={dateIso} minIso={today} aria-label="First day" class="w-[9.5rem]" /></div>
      {/if}
    </div>
    {#if ordered.length}
      <p class="text-[13px]"><span class="font-medium">Your days</span> <span class="text-muted-foreground">{ordered.map((d) => SHORT[d]).join(", ")}</span></p>
    {/if}
    <div class="flex flex-col gap-1 rounded-xl bg-muted px-3.5 py-3">
      <span class="text-[13px]">Week 1 runs {weekOne}.</span>
      {#if startIso > today && keepsSplit}<span class="text-[13px] text-muted-foreground">Until then Home keeps your current split.</span>{/if}
    </div>
    <button type="button" class="h-12 rounded-xl bg-primary text-base font-semibold text-primary-foreground"
      onclick={() => { onOpenChange(false); onstart(fromDateInputValue(startIso)!); }}>{label}</button>
  </Dialog.Content>
</Dialog.Root>
