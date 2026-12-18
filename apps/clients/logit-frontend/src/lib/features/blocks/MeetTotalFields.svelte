<!-- The meet total's three fields (squat, bench, deadlift) with the sum and "now about": shared by the meet sheet
     and the season page's Set your total. `total` is null until all three are typed. -->
<script lang="ts">
  import { profile } from "$lib/stores/profile.store";
  import { fromDisplayWeight, formatWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { totalKg, type MeetTotal } from "@logit/core/domain/season";
  import type { bigThreeNow } from "@logit/core/domain/season";

  let { total = $bindable(null), estimate = null, initial = null, optional = true }: { total: MeetTotal | null; estimate?: ReturnType<typeof bigThreeNow> | null; initial?: MeetTotal | null; optional?: boolean } = $props();

  const unit = $derived($profile.weightUnit);
  const show = (kg?: number) => (kg ? String(Math.round(toDisplayWeight(kg, unit) * 10) / 10) : "");
  let typed = $state({ squat: show(initial?.squat), bench: show(initial?.bench), deadlift: show(initial?.deadlift) });
  const kg = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? fromDisplayWeight(n, unit) : 0; };
  $effect(() => { total = kg(typed.squat) && kg(typed.bench) && kg(typed.deadlift) ? { squat: kg(typed.squat), bench: kg(typed.bench), deadlift: kg(typed.deadlift) } : null; });
  const input = "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums";
</script>

<div class="flex flex-col gap-1.5">
  <span class="text-[13px] font-medium">Total you're aiming for</span>
  <div class="grid grid-cols-3 gap-2">
    {#each [["squat", "Squat"], ["bench", "Bench"], ["deadlift", "Deadlift"]] as [k, label] (k)}
      {@const est = estimate?.lifts[k as "squat"]}
      <label class="flex flex-col gap-1">
        <span class="text-[12px] text-muted-foreground">{label}</span>
        <input class={input} type="text" inputmode="decimal" placeholder={weightUnitLabel(unit)}
          aria-label="{label} for the meet, {weightUnitLabel(unit)}" bind:value={typed[k as "squat"]} />
        {#if est}<span class="text-right text-[11px] text-muted-foreground tabular-nums">now about {Math.round(toDisplayWeight(est, unit))}</span>{/if}
      </label>
    {/each}
  </div>
  <p class="flex justify-between text-[13px]">
    <span class="text-muted-foreground">Total</span>
    <span class="tabular-nums">{#if total}<b>{formatWeight(totalKg(total), unit)}</b>{:else if optional}<span class="text-muted-foreground">optional</span>{/if}{#if estimate?.total} <span class="text-muted-foreground">· now about {formatWeight(estimate.total, unit)}</span>{/if}</span>
  </p>
</div>
