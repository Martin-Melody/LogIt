<script lang="ts">
  import { formatBodyweight, weightUnitLabel } from "@logit/core/domain/units";
  import { syncOwnProfile } from "$lib/features/profileWidgets/publicProfileSync";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { onMount } from "svelte";
  import { Trash2 } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { toast } from "svelte-sonner";
  import DateField from "$lib/components/ui/date-field";
  import {
    createWeightEntry,
    localDateIso,
    type WeightEntry,
  } from "@logit/core/domain/nutrition";
  import { smoothWeightSeries } from "@logit/core/nutrition/trend";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { pushWeightEntry } from "$lib/sync/syncService";
  import { profile } from "$lib/stores/profile.store";
  import WeightTrendChart from "$lib/features/nutrition/WeightTrendChart.svelte";
  import {
    displayToKg,
    kgToDisplay,
    fmtWeight,
    latestWeight,
    type WeightUnit,
  } from "$lib/features/nutrition/nutrition";

  const ui = $state({ loading: true, value: "", dateIso: localDateIso() });
  let entries = $state<WeightEntry[]>([]);

  const unit = $derived(($profile.weightUnit ?? "kg") as WeightUnit);
  const trend = $derived(smoothWeightSeries(entries));

  async function load() {
    entries = await getNutritionRepo().listWeightEntries();
    const last = latestWeight(entries);
    if (last) ui.value = kgToDisplay(last.weightKg, unit).toFixed(1);
    ui.loading = false;
  }

  async function save() {
    const v = Number(ui.value);
    if (!Number.isFinite(v) || v <= 0) return;
    const repo = getNutritionRepo();
    const existingForDate = entries.find((e) => e.dateIso === ui.dateIso && !e.deletedAtMs);
    const entry: WeightEntry = existingForDate
      ? { ...existingForDate, weightKg: displayToKg(v, unit), updatedAtMs: Date.now() }
      : createWeightEntry(ui.dateIso, displayToKg(v, unit));
    await repo.saveWeightEntry(entry);
    pushWeightEntry(entry);
    await syncGoalWeightSnapshot();
    await load();
    void syncOwnProfile(); // the weight cards others see
    toast(`Logged ${formatBodyweight(entry.weightKg, unit)}`);
  }

  async function remove(id: string) {
    const repo = getNutritionRepo();
    await repo.deleteWeightEntry(id);
    const gone = await repo.getWeightEntry(id);
    if (!gone) {
      const tombstoned = entries.find((e) => e.id === id);
      if (tombstoned) pushWeightEntry({ ...tombstoned, deletedAtMs: Date.now(), updatedAtMs: Date.now() });
    }
    await load();
  }

  /** Keep the profile weight roughly in step so other screens show something sane. */
  async function syncGoalWeightSnapshot() {
    if ($profile.weightUnit === unit) {
      const latest = latestWeight(await getNutritionRepo().listWeightEntries());
      if (latest) {
        profile.save({ weight: Math.round(kgToDisplay(latest.weightKg, unit) * 10) / 10 });
      }
    }
  }

  onMount(() => void load());
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/nutrition")} />
    <h1 class="page-title">Weight</h1>
  </PageHeader>

  <!-- Log on its own row: beside the date it was off the side of a phone screen (agent round 23, T2). -->
  <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-b border-border px-3 py-3">
    <label class="flex min-w-0 flex-col gap-1">
      <span class="text-[11px] text-muted-foreground">Weight ({weightUnitLabel(unit)})</span>
      <input class="bg-muted rounded-md px-2 h-10 text-sm outline-none focus:ring-1 focus:ring-ring" inputmode="decimal" enterkeyhint="done" bind:value={ui.value}
        onkeydown={(e) => { if (e.key === "Enter") void save(); }} />
    </label>
    <div class="flex flex-col gap-1">
      <span class="text-[11px] text-muted-foreground">Date</span>
      <DateField bind:value={ui.dateIso} maxIso={localDateIso()} aria-label="Entry date" class="w-[9.5rem]" />
    </div>
    <Button class="col-span-2" onclick={() => void save()}>Log</Button>
  </div>

  <div class="px-3 py-3 border-b border-border">
    <div class="flex items-center justify-between mb-1 text-xs">
      <span class="text-muted-foreground">Trend</span>
      <span class="tabular-nums">
        {fmtWeight(trend.currentKg, unit)}
        {#if Math.abs(trend.weeklyRateKg) >= 0.05}
          <span class="text-muted-foreground">
            · {trend.weeklyRateKg > 0 ? "+" : ""}{(unit === "lbs" ? trend.weeklyRateKg * 2.2046 : trend.weeklyRateKg).toFixed(2)}/wk
          </span>
        {/if}
      </span>
    </div>
    <WeightTrendChart trend={trend} unit={unit} />
  </div>

  {#if ui.loading}
    <p class="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else}
    <ul class="divide-y divide-border">
      {#each entries.filter((e) => !e.deletedAtMs).slice().reverse() as e (e.id)}
        <li class="flex min-h-11 items-center gap-2 pl-3 pr-1 text-sm">
          <!-- The day as people write it, not 2026-12-15 (agent round 23, M4). -->
          <span class="text-muted-foreground text-xs w-24">{new Date(`${e.dateIso}T12:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span>
          <span class="flex-1 tabular-nums">{formatBodyweight(e.weightKg, unit)}</span>
          <button type="button" class="h-11 w-11 flex items-center justify-center text-muted-foreground hover:text-destructive" onclick={() => void remove(e.id)} aria-label="Delete the weigh-in on {new Date(`${e.dateIso}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}">
            <Trash2 class="h-4 w-4" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
