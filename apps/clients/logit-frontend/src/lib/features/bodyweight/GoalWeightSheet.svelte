<!-- Goal weight (round 30, call D): set where the weight is, from the weight page, a new Bodyweight goal or the
     goal's page. Only the weight and, if they like, a date: no sex, birth date or height (calorie maths only). -->
<script lang="ts">
  import { formatBodyweight, formatRate, formatWeighIn, fromDisplayWeight, type WeightUnit } from "@logit/core/domain/units";
  import { localDateIso, type NutritionGoal } from "@logit/core/domain/nutrition";
  import { addDays } from "@logit/core/domain/dateIso";
  import { goalWeightByIso, withGoalWeight } from "@logit/core/nutrition/goalWeight";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import DateField from "$lib/components/ui/date-field";
  import { Button } from "$lib/components/ui/button";
  import WeighInField from "./WeighInField.svelte";
  import { parseWeighIn } from "./weighIn";
  import { saveGoalWeight } from "./bodyweight";

  const { goal, currentKg, unit, onclose, onsaved }: {
    goal: NutritionGoal | null;
    currentKg: number | null;
    unit: WeightUnit;
    onclose: () => void;
    onsaved: (goal: NutritionGoal) => void;
  } = $props();

  const today = localDateIso();
  const had = goal?.targetWeightKg ?? null;
  let value = $state(had != null ? formatWeighIn(had, unit, { withUnit: false }) : "");
  let byIso = $state<string | undefined>(goalWeightByIso(goal, currentKg, today) ?? undefined);
  let saving = $state(false);

  const targetKg = $derived.by(() => { const v = parseWeighIn(value); return v == null ? null : fromDisplayWeight(v, unit); });
  const preview = $derived(targetKg == null ? null : withGoalWeight(goal, targetKg, { currentKg, byIso, todayIso: today }));
  const paceLine = $derived.by(() => {
    if (!preview || currentKg == null) return "";
    if (preview.goalType === "maintain") return "That's about where you are now.";
    return `About ${formatRate(preview.targetRateKgPerWeek, unit)} a week${byIso ? "" : ", the usual pace"}. Nutrition targets follow this goal.`;
  });

  async function save(clear = false) {
    if (saving || (!clear && targetKg == null)) return;
    saving = true;
    try {
      onsaved(await saveGoalWeight(clear ? null : targetKg, { currentKg, byIso }));
    } finally {
      saving = false;
    }
  }
</script>

<BottomSheet label="Goal weight" {onclose}>
  <div class="flex flex-col gap-3.5 px-4 pb-3">
    <div class="flex flex-col gap-0.5">
      <h2 class="text-[15px] font-semibold">Goal weight</h2>
      {#if currentKg != null}<span class="text-xs text-muted-foreground">You're about {formatBodyweight(currentKg, unit)} now.</span>{/if}
    </div>
    <WeighInField bind:value {unit} onenter={() => void save()} />
    <div class="flex min-h-11 items-center justify-between gap-3">
      <span class="text-sm">By <span class="text-muted-foreground">(optional)</span></span>
      <DateField bind:value={byIso} minIso={addDays(today, 7)} aria-label="Reach it by" class="w-[9.5rem]" />
    </div>
    {#if paceLine}<p class="text-xs text-muted-foreground">{paceLine}</p>{/if}
    <Button class="h-11" disabled={targetKg == null || saving} onclick={() => void save()}>Save goal weight</Button>
    {#if had != null}
      <Button variant="outline" class="h-11 text-destructive" disabled={saving} onclick={() => void save(true)}>Remove goal weight</Button>
    {/if}
  </div>
</BottomSheet>
