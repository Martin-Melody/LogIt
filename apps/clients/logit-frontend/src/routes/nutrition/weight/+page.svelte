<script lang="ts">
  import { formatBodyweight, formatRate, formatWeighIn, fromDisplayWeight } from "@logit/core/domain/units";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount, untrack } from "svelte";
  import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { toast } from "svelte-sonner";
  import { reveal } from "$lib/transitions";
  import DateField from "$lib/components/ui/date-field";
  import { addButton, segment, segmentTrack } from "$lib/components/ui/choice";
  import { localDateIso, type NutritionGoal, type WeightEntry } from "@logit/core/domain/nutrition";
  import { goalWeightByIso } from "@logit/core/nutrition/goalWeight";
  import { bodyweightGoalView } from "@logit/core/domain/goalView";
  import GoalWeightSheet from "$lib/features/bodyweight/GoalWeightSheet.svelte";
  import { addDays, daysBetween } from "@logit/core/domain/dateIso";
  import { projectGoalDate, smoothWeightSeries } from "@logit/core/nutrition/trend";
  import { trendInRange, weighInWeeks, type TrendRange } from "@logit/core/nutrition/weighIns";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { profile } from "$lib/stores/profile.store";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import WeightTrendChart from "$lib/features/nutrition/WeightTrendChart.svelte";
  import WeighInField from "$lib/features/bodyweight/WeighInField.svelte";
  import { parseWeighIn } from "$lib/features/bodyweight/weighIn";
  import { currentBodyweightKg, putWeightEntry, removeWeightEntry, saveBodyweight } from "$lib/features/bodyweight/bodyweight";
  import { latestWeight, type WeightUnit } from "$lib/features/nutrition/nutrition";

  const RANGES: TrendRange[] = ["1M", "3M", "1Y", "All"];

  let entries = $state<WeightEntry[]>([]);
  let nutGoal = $state<NutritionGoal | null>(null);
  const goalKg = $derived(nutGoal?.targetWeightKg ?? null);
  // Goal weight lives here, where the weight is (round 30, call D); it's the nutrition goal's target weight.
  let goalSheet = $state(false);
  let loading = $state(true);
  let range = $state<TrendRange>("3M");
  // The weigh-in at the top: prefilled with a guess (`prefill`), blue until it's changed.
  const form = $state({ value: "", prefill: "", dateIso: localDateIso(), pickDate: false });
  // The sheet: an existing weigh-in to change, or a new one for a day that was missed.
  let sheet = $state<{ entry: WeightEntry | null; value: string; dateIso: string } | null>(null);
  // Rows added after the first load slide in; the first load doesn't animate every row.
  let animateRows = $state(false);
  // After Log the form gives way to "Today": it keeps the form's height so nothing moves up under the thumb, and
  // taps in the first moment are ignored, so a second tap on Log's spot can't open the new row (round 30, Tess).
  let formHeight = $state(0);
  let loggedAt = -Infinity;

  const unit = $derived(($profile.weightUnit ?? "kg") as WeightUnit);
  const today = localDateIso();
  const trend = $derived(smoothWeightSeries(entries));
  const shown = $derived(trendInRange(trend, range, today));
  const weeks = $derived(weighInWeeks(entries, today));
  const todayEntry = $derived(entries.find((e) => e.dateIso === today) ?? null);
  const last = $derived(latestWeight(entries));
  const goal = $derived(projectGoalDate({ currentKg: trend.currentKg, targetKg: goalKg ?? undefined, weeklyRateKg: trend.weeklyRateKg }));
  const nowKg = $derived(currentBodyweightKg(entries));
  const goalBy = $derived(goalWeightByIso(nutGoal));
  const goalProgress = $derived(bodyweightGoalView(nutGoal, entries)?.progress ?? 0);
  // "About 0.3 kg a week to get there; you're losing 0.15."
  const goalPace = $derived.by(() => {
    const g = nutGoal;
    if (!g || g.targetWeightKg == null || nowKg == null) return "";
    const need = g.goalType !== "maintain" && g.targetRateKgPerWeek > 0 ? `About ${formatRate(g.targetRateKgPerWeek, unit)} a week to get there` : "";
    const r = trend.weeklyRateKg;
    const doing = trend.points.length < 2 ? "" : Math.abs(r) < 0.05 ? "you're holding steady" : `you're ${r < 0 ? "losing" : "gaining"} ${formatRate(r, unit)}`;
    const line = need && doing ? `${need}; ${doing}.` : need ? `${need}.` : doing ? `${doing[0]!.toUpperCase()}${doing.slice(1)}.` : "";
    return `${line}${line ? " " : ""}Nutrition targets follow this goal.`;
  });
  // Only when the trend heads for the goal, and not "about 300 weeks".
  const goalWeeks = $derived.by(() => {
    const w = goal.weeksRemaining;
    if (w == null || w <= 0 || w > 104) return "";
    const n = Math.max(1, Math.round(w));
    return ` · about ${n} ${n === 1 ? "week" : "weeks"} at this rate`;
  });

  const shortDay = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const dayMonth = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  function whenWords(iso: string): string {
    const ago = daysBetween(iso, today);
    return ago === 0 ? "today" : ago === 1 ? "yesterday" : shortDay(iso);
  }
  const numberOnly = (kg: number) => formatWeighIn(kg, unit, { withUnit: false });

  async function load() {
    const repo = getNutritionRepo();
    const [list, g] = await Promise.all([repo.listWeightEntries(), repo.getGoal()]);
    entries = list.filter((e) => !e.deletedAtMs);
    nutGoal = g;
    loading = false;
  }

  // The guess: the newest weigh-in, else the weight given at sign-up. Only refilled when the box
  // still holds the old guess, so a reload never throws away what's been typed.
  $effect(() => {
    const guess = last ? numberOnly(last.weightKg) : $profile.weight ? numberOnly(fromDisplayWeight($profile.weight, unit)) : "";
    untrack(() => {
      if (form.value === form.prefill) form.value = guess;
      form.prefill = guess;
    });
  });

  /** Bring back what was there before a change: the rows it touched as they were, minus the rows it made. */
  function undoTo(before: WeightEntry[], made: WeightEntry[]) {
    return async () => {
      for (const m of made) await removeWeightEntry(m);
      for (const b of before) {
        const { deletedAtMs: _gone, ...alive } = b;
        await putWeightEntry({ ...alive, updatedAtMs: Date.now() });
      }
      await load();
    };
  }

  async function log() {
    const v = parseWeighIn(form.value);
    if (v == null) return;
    const { entry, replaced } = await saveBodyweight(v, unit, form.dateIso);
    const on = form.dateIso === today ? "" : ` for ${shortDay(form.dateIso)}`;
    toast(`Logged ${formatWeighIn(entry.weightKg, unit)}${on}`, {
      action: { label: "Undo", onClick: () => void undoTo(replaced ? [replaced] : [], replaced ? [] : [entry])() },
    });
    loggedAt = performance.now();
    form.dateIso = today;
    form.pickDate = false;
    animateRows = true;
    await load();
  }

  function openSheet(entry: WeightEntry | null) {
    if (performance.now() - loggedAt < 600) return;
    sheet = entry
      ? { entry, value: numberOnly(entry.weightKg), dateIso: entry.dateIso }
      : { entry: null, value: form.prefill, dateIso: addDays(today, -1) };
  }

  async function saveSheet() {
    if (!sheet) return;
    const v = parseWeighIn(sheet.value);
    if (v == null) return;
    const { entry, dateIso } = sheet;
    sheet = null;
    animateRows = true;
    if (!entry) {
      // A missed day goes through the same save as the top, so a day that has one gets it replaced.
      const r = await saveBodyweight(v, unit, dateIso);
      toast(`Logged ${formatWeighIn(r.entry.weightKg, unit)} for ${shortDay(dateIso)}`, {
        action: { label: "Undo", onClick: () => void undoTo(r.replaced ? [r.replaced] : [], r.replaced ? [] : [r.entry])() },
      });
      return load();
    }
    // Moved onto a day that already has a weigh-in: this one takes its place.
    const clash = dateIso !== entry.dateIso ? (entries.find((e) => e.dateIso === dateIso) ?? null) : null;
    const kg = fromDisplayWeight(v, unit);
    if (clash) await removeWeightEntry(clash);
    await putWeightEntry({ ...entry, weightKg: kg, dateIso, updatedAtMs: Date.now() });
    toast(clash ? `Saved, in place of ${formatWeighIn(clash.weightKg, unit)} on ${shortDay(dateIso)}` : "Saved", {
      action: { label: "Undo", onClick: () => void undoTo(clash ? [entry, clash] : [entry], [])() },
    });
    await load();
  }

  async function deleteFromSheet() {
    const entry = sheet?.entry;
    if (!entry) return;
    sheet = null;
    await removeWeightEntry(entry);
    toast(`Deleted ${formatWeighIn(entry.weightKg, unit)}`, { action: { label: "Undo", onClick: () => void undoTo([entry], [])() } });
    await load();
  }

  onMount(() => void load());
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/nutrition")} />
    <h1 class="page-title">Weight</h1>
  </PageHeader>

  {#if loading}
    <p class="px-4 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else}
    {#if todayEntry && form.dateIso === today}
      <section class="flex flex-col gap-2 border-b border-border px-4 py-3.5" style:min-height={formHeight ? `${formHeight}px` : undefined} in:reveal>
        <div class="flex items-center gap-3">
          <div class="flex flex-1 flex-col gap-0.5">
            <span class="text-xs text-muted-foreground">Today</span>
            <span class="text-2xl font-bold tracking-tight tabular-nums">{formatWeighIn(todayEntry.weightKg, unit)}</span>
          </div>
          <button type="button" class="h-10 rounded-md border border-input px-4 text-sm font-medium" onclick={() => openSheet(todayEntry)}>Change</button>
        </div>
        <button type="button" class="{addButton} self-start" onclick={() => openSheet(null)}><Plus class="size-4" />Add a day you missed</button>
      </section>
    {:else}
      <section class="flex flex-col gap-3 border-b border-border p-4" bind:clientHeight={formHeight} in:reveal>
        <div class="flex min-h-10 items-center justify-between gap-3">
          <h2 class="text-[15px] font-semibold">Weigh in</h2>
          {#if form.pickDate || form.dateIso !== today}
            <DateField bind:value={form.dateIso} maxIso={today} aria-label="Weigh-in date" class="w-[9.5rem]" />
          {:else}
            <button type="button" class="flex h-10 items-center gap-1.5 rounded-full border border-input pl-3.5 pr-3 text-[13px] font-medium" aria-label="Today. Change the date" onclick={() => (form.pickDate = true)}>
              Today <ChevronDown class="size-4" />
            </button>
          {/if}
        </div>
        <WeighInField bind:value={form.value} {unit} planned={form.value !== "" && form.value === form.prefill} onenter={() => void log()} />
        {#if form.value !== "" && form.value === form.prefill}
          <p class="text-xs text-muted-foreground">{last ? `Your last weigh-in, ${whenWords(last.dateIso)}.` : "The weight you gave when you signed up."}</p>
        {/if}
        <button type="button" class="h-11 rounded-md bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={parseWeighIn(form.value) == null} onclick={() => void log()}>
          {parseWeighIn(form.value) == null ? "Log" : `Log ${formatWeighIn(fromDisplayWeight(parseWeighIn(form.value)!, unit), unit)}`}
        </button>
      </section>
    {/if}

    <section class="flex flex-col gap-2.5 border-b border-border px-4 pb-3 pt-4">
      <span class="text-xs text-muted-foreground">Trend</span>
      {#if trend.points.length >= 2 && trend.currentKg != null}
        <div class="flex items-center gap-2.5">
          <span class="text-2xl font-bold tracking-tight tabular-nums">{formatBodyweight(trend.currentKg, unit)}</span>
          <span class="rounded-md bg-muted px-[7px] py-[3px] text-[11px] font-semibold tabular-nums">
            {Math.abs(trend.weeklyRateKg) >= 0.05 ? `${formatRate(trend.weeklyRateKg, unit, { signed: true })} a week` : "Steady"}
          </span>
        </div>
        {#if goalKg != null}
          <span class="text-[13px] text-muted-foreground">Goal {formatBodyweight(goalKg, unit)}{goalWeeks}</span>
        {/if}
        <div class={segmentTrack} role="group" aria-label="How far back">
          {#each RANGES as r (r)}
            <button type="button" class={segment(range === r)} aria-pressed={range === r} onclick={() => (range = r)}>{r}</button>
          {/each}
        </div>
        <WeightTrendChart trend={shown} {unit} targetKg={goalKg} axes />
        <div class="flex gap-4 text-[11px] text-muted-foreground" aria-hidden="true">
          <span class="flex items-center gap-1.5"><span class="size-1.5 rounded-full bg-muted-foreground"></span>Each weigh-in</span>
          <span class="flex items-center gap-1.5"><span class="h-0.5 w-3.5 rounded-full bg-primary"></span>Trend</span>
          {#if goalKg != null}<span class="flex items-center gap-1.5"><span class="w-3.5 border-t border-dashed border-muted-foreground"></span>Goal</span>{/if}
        </div>
      {:else}
        <p class="text-sm">Weigh in on a few mornings and your trend line shows up here.</p>
        <p class="text-[13px] text-muted-foreground">Daily numbers can swing by {unit === "lbs" ? "2 lb" : "a kilo"} with water and food. The trend smooths that out, so it's the number to watch.</p>
      {/if}
    </section>

    <section class="flex flex-col gap-2.5 border-b border-border px-4 py-4" aria-labelledby="goal-weight-h">
      <div class="flex min-h-9 items-center justify-between gap-3">
        <h2 id="goal-weight-h" class="text-[15px] font-semibold">Goal weight</h2>
        {#if goalKg != null}<button type="button" class="h-9 rounded-md border border-input px-3.5 text-sm font-medium" onclick={() => (goalSheet = true)}>Change</button>{/if}
      </div>
      {#if goalKg != null}
        <div class="flex items-baseline justify-between gap-3 text-sm tabular-nums" in:reveal>
          <span><span class="font-semibold">{formatBodyweight(goalKg, unit)}</span>{#if goalBy}{" "}<span class="text-muted-foreground">by {dayMonth(goalBy)}</span>{/if}</span>
          {#if nowKg != null}<span>{Math.abs(nowKg - goalKg) < 0.05 ? "There" : `${formatBodyweight(Math.abs(nowKg - goalKg), unit)} to go`}</span>{/if}
        </div>
        <span class="block h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Toward your goal weight" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goalProgress * 100)}>
          <span class="block h-full rounded-full bg-success motion-safe:transition-[width] motion-safe:duration-500" style="width: {Math.round(goalProgress * 100)}%"></span>
        </span>
        <p class="text-xs text-muted-foreground">{goalPace}</p>
      {:else}
        <p class="text-[13px] text-muted-foreground">Optional. Pick a weight to aim for and see how far you are from it. Nutrition targets follow it.</p>
        <button type="button" class="{addButton} self-start" onclick={() => (goalSheet = true)}><Plus class="size-4" />Set a goal weight</button>
      {/if}
    </section>

    {#each weeks as w (w.startIso)}
      <section aria-label={w.which === "this" ? "This week" : w.which === "last" ? "Last week" : `${dayMonth(w.startIso)} to ${dayMonth(w.endIso)}`}>
        <div class="flex items-baseline justify-between px-4 pb-1.5 pt-5">
          <h3 class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {w.which === "this" ? "This week" : w.which === "last" ? "Last week" : `${dayMonth(w.startIso)} – ${dayMonth(w.endIso)}`}
          </h3>
          <span class="text-xs text-muted-foreground tabular-nums">
            avg {formatBodyweight(w.avgKg, unit)}{w.changeKg != null ? ` · ${formatRate(w.changeKg, unit, { signed: true })}` : ""}
          </span>
        </div>
        {#each w.entries as e (e.id)}
          <button
            type="button"
            class="flex min-h-[52px] w-full items-center gap-3 border-t border-border pl-4 pr-3 text-left"
            onclick={() => openSheet(e)}
            in:reveal={{ duration: animateRows ? 160 : 0 }}
          >
            <span class="w-24 text-[13px] text-muted-foreground">{shortDay(e.dateIso)}</span>
            <span class="flex-1 text-[15px] font-semibold tabular-nums">{formatWeighIn(e.weightKg, unit)}</span>
            <ChevronRight class="size-[18px] text-muted-foreground" />
          </button>
        {/each}
      </section>
    {/each}
  {/if}
</div>

{#if sheet}
  <BottomSheet label={sheet.entry ? `Weigh-in, ${shortDay(sheet.entry.dateIso)}` : "Add a day you missed"} onclose={() => (sheet = null)}>
    <div class="flex flex-col gap-3.5 px-4 pb-3">
      <div class="flex flex-col gap-0.5">
        <h2 class="text-[15px] font-semibold">{sheet.entry ? shortDay(sheet.entry.dateIso) : "Add a day you missed"}</h2>
        <span class="text-xs text-muted-foreground">Weigh-in</span>
      </div>
      <WeighInField bind:value={sheet.value} {unit} onenter={() => void saveSheet()} />
      <div class="flex min-h-11 items-center justify-between gap-3">
        <span class="text-sm">Date</span>
        <DateField bind:value={sheet.dateIso} maxIso={today} aria-label="Date" class="w-[9.5rem]" />
      </div>
      {#if sheet.dateIso !== sheet.entry?.dateIso && entries.some((e) => e.dateIso === sheet?.dateIso && e.id !== sheet?.entry?.id)}
        <p class="text-xs text-muted-foreground">{shortDay(sheet.dateIso)} already has a weigh-in. This one takes its place.</p>
      {/if}
      <button type="button" class="h-11 rounded-md bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={parseWeighIn(sheet.value) == null || !sheet.dateIso} onclick={() => void saveSheet()}>Save</button>
      {#if sheet.entry}
        <button type="button" class="flex h-11 items-center justify-center gap-2 rounded-md border border-input text-sm font-medium text-destructive" onclick={() => void deleteFromSheet()}>
          <Trash2 class="size-4" />Delete weigh-in
        </button>
      {/if}
    </div>
  </BottomSheet>
{/if}

{#if goalSheet}
  <GoalWeightSheet goal={nutGoal} currentKg={nowKg} {unit} onclose={() => (goalSheet = false)}
    onsaved={(g) => { nutGoal = g; goalSheet = false; toast(g.targetWeightKg != null ? `Goal weight ${formatBodyweight(g.targetWeightKg, unit)}` : "Goal weight removed"); }} />
{/if}
