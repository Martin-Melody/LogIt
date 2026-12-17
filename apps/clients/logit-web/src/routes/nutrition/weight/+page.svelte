<script lang="ts">
  import { weightUnitLabel, formatRate, formatBodyweight } from "@logit/core/domain/units";
  import { DateField } from "$lib/components/ui/date-field/index.js";
  import { onMount } from "svelte";
  import * as Card from "$lib/components/ui/card";
  import * as Alert from "$lib/components/ui/alert";
  import { Button } from "$lib/components/ui/button";
  import { Spinner } from "$lib/components/ui/spinner";
  import { createWeightEntry, localDateIso, type NutritionGoal, type WeightEntry } from "@logit/core/domain/nutrition";
  import { goalWeightByIso, withGoalWeight } from "@logit/core/nutrition/goalWeight";
  import { smoothWeightSeries } from "@logit/core/nutrition/trend";
  import { getOwnNutritionDeps, getOwnProfile } from "$lib/deps";
  import WeightTrendChart from "$lib/components/nutrition/WeightTrendChart.svelte";
  import { displayToKg, kgToDisplay, fmtWeight, type WeightUnit } from "$lib/nutrition";

  const repo = getOwnNutritionDeps().nutritionRepo;

  let loading = $state(true);
  let error = $state<string | null>(null);
  let entries = $state<WeightEntry[]>([]);
  let unit = $state<WeightUnit>("kg");
  let value = $state("");
  let dateIso = $state(localDateIso());

  const live = $derived(entries.filter((e) => !e.deletedAtMs).slice().sort((a, b) => a.dateIso.localeCompare(b.dateIso)));
  const trend = $derived(smoothWeightSeries(entries));

  // Goal weight, on the weight page (round 30, call D): no sex, birth date or height needed.
  let nutGoal = $state<NutritionGoal | null>(null);
  let goalValue = $state("");
  let goalBy = $state<string | undefined>(undefined);
  let goalSaved = $state(false);
  const nowKg = $derived(trend.currentKg ?? [...live].pop()?.weightKg ?? null);
  const goalTargetKg = $derived(Number(goalValue) > 0 ? displayToKg(Number(goalValue), unit) : null);
  const goalPreview = $derived(goalTargetKg == null ? null : withGoalWeight(nutGoal, goalTargetKg, { currentKg: nowKg, byIso: goalBy, todayIso: localDateIso() }));

  async function saveGoal(clear = false) {
    try {
      const next = withGoalWeight(nutGoal, clear ? null : goalTargetKg, { currentKg: nowKg, byIso: goalBy, todayIso: localDateIso() });
      await repo.saveGoal(next);
      nutGoal = next;
      if (clear) { goalValue = ""; goalBy = undefined; }
      goalSaved = true;
      setTimeout(() => (goalSaved = false), 1500);
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to save";
    }
  }


  async function load() {
    loading = true;
    error = null;
    try {
      const [list, profile, g] = await Promise.all([repo.listWeightEntries(), getOwnProfile(), repo.getGoal().catch(() => null)]);
      unit = (profile?.weightUnit ?? "kg") as WeightUnit;
      entries = list;
      nutGoal = g;
      if (g?.targetWeightKg) {
        goalValue = kgToDisplay(g.targetWeightKg, unit).toFixed(1);
        goalBy = goalWeightByIso(g, smoothWeightSeries(list).currentKg, localDateIso()) ?? undefined;
      }
      const last = [...live].pop();
      if (last) value = kgToDisplay(last.weightKg, unit).toFixed(1);
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to load";
    } finally {
      loading = false;
    }
  }

  async function save() {
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0) return;
    const existing = entries.find((e) => e.dateIso === dateIso && !e.deletedAtMs);
    const entry: WeightEntry = existing
      ? { ...existing, weightKg: displayToKg(v, unit), updatedAtMs: Date.now() }
      : createWeightEntry(dateIso, displayToKg(v, unit));
    try {
      await repo.saveWeightEntry(entry);
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to save";
    }
  }

  async function remove(id: string) {
    try {
      await repo.deleteWeightEntry(id);
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to delete";
    }
  }

  onMount(load);
</script>

<div class="flex flex-col gap-4 max-w-2xl">
  <div>
    <a href="/nutrition" class="text-xs text-muted-foreground hover:text-foreground">&larr; Nutrition</a>
    <h1 class="mt-1 text-[26px] font-bold tracking-tight">Weight</h1>
  </div>

  {#if error}
    <Alert.Root variant="destructive" class="mb-1"><Alert.Description>{error}</Alert.Description></Alert.Root>
  {/if}

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-muted-foreground"><Spinner class="size-4" /> Loading…</div>
  {:else}
    <Card.Root>
      <Card.Content class="pt-4 flex items-end gap-2">
        <label class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">Weight ({weightUnitLabel(unit)})</span>
          <input class="h-8 w-28 rounded border border-border bg-background px-2 text-sm" inputmode="decimal" bind:value={value} />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs text-muted-foreground">Date</span>
          <DateField aria-label="Date" maxIso={localDateIso()} class="h-8" bind:value={dateIso} />
        </label>
        <Button size="sm" class="h-8" onclick={save}>Log</Button>
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header class="pb-2 flex-row items-center justify-between">
        <Card.Title class="text-sm">Trend</Card.Title>
        <span class="text-xs tabular-nums">
          {fmtWeight(trend.currentKg, unit)}
          {#if Math.abs(trend.weeklyRateKg) >= 0.05}
            <span class="text-muted-foreground">
              · {formatRate(trend.weeklyRateKg, unit, { signed: true })}/wk
            </span>
          {/if}
        </span>
      </Card.Header>
      <Card.Content class="pt-0">
        <WeightTrendChart trend={trend} unit={unit} targetKg={nutGoal?.targetWeightKg ?? null} />
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header class="pb-2"><Card.Title class="text-sm">Goal weight</Card.Title></Card.Header>
      <Card.Content class="pt-0 flex flex-col gap-2">
        <div class="flex flex-wrap items-end gap-2">
          <label class="flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">Goal ({weightUnitLabel(unit)})</span>
            <input class="h-8 w-28 rounded border border-border bg-background px-2 text-sm" inputmode="decimal" bind:value={goalValue} />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">By (optional)</span>
            <DateField aria-label="Reach it by" minIso={localDateIso()} class="h-8" bind:value={goalBy} />
          </label>
          <Button size="sm" class="h-8" disabled={goalTargetKg == null} onclick={() => saveGoal()}>{goalSaved ? "Saved" : "Save"}</Button>
          {#if nutGoal?.targetWeightKg}<Button size="sm" variant="outline" class="h-8" onclick={() => saveGoal(true)}>Remove</Button>{/if}
        </div>
        <p class="text-xs text-muted-foreground">
          {#if goalPreview && nowKg != null}
            {Math.abs(nowKg - goalPreview.targetWeightKg!) < 0.05 ? "You're there." : `${formatBodyweight(Math.abs(nowKg - goalPreview.targetWeightKg!), unit)} to go`}{goalPreview.targetRateKgPerWeek > 0 ? `, about ${formatRate(goalPreview.targetRateKgPerWeek, unit)} a week` : ""}{#if Math.abs(trend.weeklyRateKg) >= 0.05}; you're {trend.weeklyRateKg < 0 ? "losing" : "gaining"} {formatRate(trend.weeklyRateKg, unit)}{/if}. Nutrition targets follow this goal.
          {:else}
            Optional. A weight to aim for; nutrition targets follow it.
          {/if}
        </p>
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header class="pb-2"><Card.Title class="text-sm">History</Card.Title></Card.Header>
      <Card.Content class="pt-0">
        {#if live.length === 0}
          <p class="text-sm text-muted-foreground">No entries yet.</p>
        {:else}
          <ul class="flex flex-col divide-y divide-border text-sm">
            {#each [...live].reverse() as e (e.id)}
              <li class="flex items-center gap-2 py-1.5">
                <span class="text-muted-foreground text-xs w-24 tabular-nums">{e.dateIso}</span>
                <span class="flex-1 tabular-nums">{formatBodyweight(e.weightKg, unit)}</span>
                <button type="button" class="text-xs text-destructive" onclick={() => remove(e.id)}>Delete</button>
              </li>
            {/each}
          </ul>
        {/if}
      </Card.Content>
    </Card.Root>
  {/if}
</div>
