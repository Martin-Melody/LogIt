<script lang="ts">
  import { weightUnitLabel } from "@logit/core/domain/units";
  import type { WeightUnit } from "@logit/core/domain/units";
  import { planning } from "$lib/stores/planning.store";
  // repRange: a planned range ("8–12"). The reps box shows the number a tick logs; the range sits here (agent round 23).
  const { weightUnit = "kg", repRange = null, assisted = false } = $props<{ weightUnit?: WeightUnit; repRange?: string | null; assisted?: boolean }>();
</script>

<div class="grid grid-cols-[2rem_minmax(0,1fr)_5.5rem_3.25rem_2.75rem] gap-1.5 px-3 pb-1 pt-2 text-xs text-muted-foreground">
  <!-- Every box already says what it is ("Set 1 weight (kg)"), so the column names are only for the eye. -->
  <span class="text-center" aria-hidden="true">#</span>
  <span aria-hidden="true">{$planning ? "Last" : "Last time"}</span>
  <span class="text-center leading-tight" aria-hidden="true">{weightUnitLabel(weightUnit)}{#if assisted}<span class="block">assistance</span>{/if}</span>
  <span class="flex flex-col items-center leading-tight"><span aria-hidden="true">Reps</span>{#if repRange}<span class="text-[11px] font-semibold text-info tabular-nums" aria-label="aim {repRange}">{repRange}</span>{/if}</span>
  <span></span>
</div>
