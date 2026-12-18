<!-- Settings › Training (B57): what you told LogIt when you started (goal, days, time, equipment); change it any
     time. Changing your sets keeps workouts inside this time (B43, B45, B56). -->
<script lang="ts">
  import SettingsPage from "$lib/features/settings/SettingsPage.svelte";
  import SettingsSection, { settingRow } from "$lib/features/settings/SettingsSection.svelte";
  import { chip } from "$lib/components/ui/choice";
  import { getTraining, setTraining } from "$lib/features/blocks/trainingPrefs";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { toast } from "$lib/components/ui/sonner/index";
  import { planning, setPlanning } from "$lib/stores/planning.store";
  import type { DaysPerWeek, PlanEquipment, TrainingGoal } from "@logit/core/domain/starterPlan";

  let t = $state(getTraining());
  const GOALS: [TrainingGoal, string][] = [["strength", "Strength"], ["muscle", "Muscle"], ["both", "Both"], ["fit", "Fitness"], ["leaner", "Leaner"]];
  const DAYS: DaysPerWeek[] = [2, 3, 4, 5];
  async function togglePlanning() {
    const on = !$planning;
    try {
      await setPlanning(on);
      toast(on ? "Plan my weights is on. LogIt plans from the workouts you've logged." : "Plan my weights is off. LogIt only records what you do.");
    } catch {
      toast.error("Couldn't change it. Try again.");
    }
  }
  const EQUIP: [PlanEquipment, string][] = [["gym", "Full gym"], ["home", "Home"], ["dumbbells", "Dumbbells only"]];
</script>

<SettingsPage title="Training">
  <SettingsSection id="plan-weights" title="Weights">
    <label class="{settingRow} cursor-pointer">
      <span class="flex flex-1 flex-col gap-0.5">
        <span class="text-[15px] font-medium">Plan my weights</span>
        <span class="text-[13px] text-muted-foreground">{$planning ? "On: LogIt suggests what to lift next." : "Off: LogIt only records what you do."}</span>
      </span>
      <Switch checked={$planning} label="Plan my weights" onchange={() => void togglePlanning()} />
    </label>
    {#if !$planning}
      <p class="px-3 py-2.5 text-[13px] leading-snug text-muted-foreground">Turn it on and LogIt suggests what to lift next from the workouts you've already logged. You can turn it off again; nothing you logged changes.</p>
    {/if}
    <a href="/splits" class="{settingRow} text-[15px] font-medium">Follow a plan<span class="flex-1 text-right text-[13px] font-normal text-muted-foreground">Pick a ready-made plan or build your own</span></a>
    <a href={$activeSplit ? `/splits/${$activeSplit.id}` : "/splits"} class="{settingRow} text-[15px] font-medium">Training days<span class="flex-1 text-right text-[13px] font-normal text-muted-foreground">{$activeSplit ? `Pick the weekdays in ${$activeSplit.name}` : "Not set"}</span></a>
  </SettingsSection>
  <p class="px-1 text-[13px] text-muted-foreground">What you told us when you started; change it any time.</p>
  <SettingsSection id="goal" title="Goal">
    <div class="flex flex-wrap gap-2 p-3" role="radiogroup" aria-label="Goal">
      {#each GOALS as [id, label] (id)}<button type="button" role="radio" aria-checked={t.goal === id} class={chip(t.goal === id)} onclick={() => (t = setTraining({ goal: id }))}>{label}</button>{/each}
    </div>
  </SettingsSection>
  <SettingsSection id="days" title="Days a week">
    <div class="flex flex-wrap gap-2 p-3" role="radiogroup" aria-label="Days a week">
      {#each DAYS as d (d)}<button type="button" role="radio" aria-checked={t.days === d} class={chip(t.days === d, "w-12")} onclick={() => (t = setTraining({ days: d }))}>{d}</button>{/each}
    </div>
  </SettingsSection>
  <SettingsSection id="time" title="Time for a workout">
    <div class={settingRow}>
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">About</span><span class="text-[13px] text-muted-foreground">Warm-up to last set</span></span>
      <div class="flex h-10 items-center rounded-lg border border-input">
        <button type="button" class="h-full w-10 text-lg disabled:opacity-40" aria-label="Less time" disabled={t.minutes <= 20} onclick={() => (t = setTraining({ minutes: t.minutes - 5 }))}>−</button>
        <b class="w-16 text-center tabular-nums">{t.minutes} min</b>
        <button type="button" class="h-full w-10 text-lg disabled:opacity-40" aria-label="More time" disabled={t.minutes >= 150} onclick={() => (t = setTraining({ minutes: t.minutes + 5 }))}>+</button>
      </div>
    </div>
  </SettingsSection>
  <SettingsSection id="equipment" title="Equipment" note="Changing your sets keeps workouts inside this time. The week planner never adds a day you don't train.">
    <div class="flex flex-wrap gap-2 p-3" role="radiogroup" aria-label="Equipment">
      {#each EQUIP as [id, label] (id)}<button type="button" role="radio" aria-checked={t.equipment === id} class={chip(t.equipment === id)} onclick={() => (t = setTraining({ equipment: id }))}>{label}</button>{/each}
    </div>
  </SettingsSection>
</SettingsPage>
