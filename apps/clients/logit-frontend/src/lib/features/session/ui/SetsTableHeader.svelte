<script lang="ts">
  import { weightUnitLabel } from "@logit/core/domain/units";
  import type { WeightUnit } from "@logit/core/domain/units";
  // repRange: a planned range ("8–12"). The reps box shows the number a tick logs; the range sits here (agent round 23).
  const { weightUnit = "kg", repRange = null, assisted = false } = $props<{ weightUnit?: WeightUnit; repRange?: string | null; assisted?: boolean }>();
</script>

<div class="grid grid-cols-[2rem_minmax(0,1fr)_5.5rem_3.25rem_2.75rem] gap-1.5 px-3 pb-1 pt-2 text-xs text-muted-foreground">
  <span class="text-center">#</span>
  <span>Last</span>
  <span class="text-center leading-tight">{weightUnitLabel(weightUnit)}{#if assisted}<span class="block">assistance</span>{/if}</span>
  <span class="flex flex-col items-center leading-tight">Reps{#if repRange}<span class="text-[11px] font-semibold text-info tabular-nums" aria-label="aim {repRange}">{repRange}</span>{/if}</span>
  <span></span>
</div>
