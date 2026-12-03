<!-- A recipe's ingredients when logging it, all ticked: untick what you left out this time (mock-up
     "Leave an ingredient out", approved 3 Dec). The serving's numbers are worked out by the caller. -->
<script lang="ts">
  import { Checkbox } from "$lib/components/ui/checkbox/index.js";
  import { fmtNum } from "./meals";
  import type { Recipe } from "@logit/core/domain/nutrition";

  const { recipe, leftOut, onchange }: {
    recipe: Recipe;
    /** Ids of the ingredients left out. */
    leftOut: string[];
    onchange: (ids: string[]) => void;
  } = $props();

  // Per serving, as the recipe card shows them.
  const per = $derived(Math.max(1, recipe.servings));
  function toggle(id: string, on: boolean) {
    onchange(on ? leftOut.filter((x) => x !== id) : [...leftOut, id]);
  }
</script>

<div class="flex flex-col" role="group" aria-label="Ingredients in this serving">
  <div class="mb-1 flex items-baseline justify-between">
    <span class="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">In this serving</span>
    {#if leftOut.length}<span class="text-xs text-muted-foreground">{leftOut.length} left out</span>{/if}
  </div>
  {#each recipe.ingredients as ing (ing.id)}
    {@const on = !leftOut.includes(ing.id)}
    <label class="flex min-h-12 cursor-pointer items-center gap-3 border-t border-border">
      <Checkbox checked={on} onCheckedChange={(v) => toggle(ing.id, v === true)} aria-label={ing.name} />
      <span class="flex min-w-0 flex-1 flex-col transition-opacity" class:opacity-50={!on}>
        <span class="truncate text-[15px]" class:line-through={!on}>{ing.name}</span>
        <span class="truncate text-xs text-muted-foreground">{per === 1 ? (ing.servingLabel ?? `${fmtNum(ing.grams)} g`) : `${fmtNum(ing.grams / per)} g`}</span>
      </span>
      <span class="text-sm tabular-nums text-muted-foreground transition-opacity" class:opacity-50={!on}>{fmtNum(ing.computed.kcal / per)}</span>
    </label>
  {/each}
</div>
