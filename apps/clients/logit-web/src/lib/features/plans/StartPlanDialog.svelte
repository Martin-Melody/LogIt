<!-- A plan's first day on the web (round 30 call A, board A4): today, next Monday or a date picked. Week 1 runs
     seven days from it; until then the phone's Home keeps the split. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import { Button } from "$lib/components/ui/button";
  import { DateField } from "$lib/components/ui/date-field";
  import { addDays, weekStartIso } from "@logit/core/domain/dateIso";
  import { fromDateInputValue, toDateInputValue } from "@logit/core/domain/CoachProgram";

  let { open = $bindable(false), name, onstart }: { open?: boolean; name: string; onstart: (startMs: number) => void } = $props();

  const today = toDateInputValue(Date.now());
  const monday = addDays(weekStartIso(today), 7);
  let pick = $state<"today" | "monday" | "date">("today");
  let dateIso = $state<string | undefined>(monday);
  const startIso = $derived(pick === "today" ? today : pick === "monday" ? monday : dateIso && dateIso >= today ? dateIso : today);
  const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const opt = "flex items-center gap-2.5 rounded-[10px] border border-border p-3 text-sm data-[on=true]:border-primary data-[on=true]:ring-1 data-[on=true]:ring-primary";
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Start {name}</Dialog.Title>
      <Dialog.Description>Its first day is week 1, day 1. Until then your phone's Home keeps your split.</Dialog.Description>
    </Dialog.Header>
    <RadioGroup.Root bind:value={pick} class="gap-2" aria-label="First day">
      <label class={opt} data-on={pick === "today"}><RadioGroup.Item value="today" />Today</label>
      <label class={opt} data-on={pick === "monday"}><RadioGroup.Item value="monday" />{fmt(monday)}</label>
      <label class={opt} data-on={pick === "date"}><RadioGroup.Item value="date" /><span class="flex flex-1 items-center justify-between gap-2">Pick a date{#if pick === "date"}<DateField bind:value={dateIso} minIso={today} aria-label="First day" class="w-[9.5rem]" />{/if}</span></label>
    </RadioGroup.Root>
    <p class="text-[13px] text-muted-foreground">Week 1 runs {fmt(startIso)} – {fmt(addDays(startIso, 6))}.</p>
    <Dialog.Footer class="gap-2">
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button onclick={() => { open = false; onstart(fromDateInputValue(startIso)!); }}>{startIso === today ? "Start today" : `Start on ${fmt(startIso)}`}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
