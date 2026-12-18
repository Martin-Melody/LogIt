<!-- A weigh-in: − box +. The number is blue while it's a guess you haven't changed (`planned`),
     the same as a planned weight in a workout. Steps of 0.1; typing takes up to two decimals. -->
<script lang="ts">
  import { Minus, Plus } from "lucide-svelte";
  import { weightUnitLabel, type WeightUnit } from "@logit/core/domain/units";
  import { parseWeighIn } from "./weighIn";

  let {
    value = $bindable(""),
    unit,
    planned = false,
    onenter,
  }: { value?: string; unit: WeightUnit; planned?: boolean; onenter?: () => void } = $props();

  function step(by: number) {
    const now = parseWeighIn(value) ?? 0;
    const two = Math.max(0, now + by).toFixed(2);
    value = two.endsWith("0") ? two.slice(0, -1) : two;
  }
</script>

<div class="flex items-stretch gap-2">
  <button type="button" class="flex h-16 w-14 shrink-0 items-center justify-center rounded-[10px] bg-muted active:bg-accent" aria-label="Down 0.1 {weightUnitLabel(unit)}" onclick={() => step(-0.1)}>
    <Minus class="size-5" />
  </button>
  <label class="flex h-16 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
    <input
      class="w-[5.5ch] min-w-0 bg-transparent text-right text-[32px] font-bold tabular-nums tracking-tight outline-none placeholder:text-muted-foreground/50 {planned ? 'text-info' : 'text-foreground'}"
      inputmode="decimal"
      enterkeyhint="done"
      placeholder="0.0"
      aria-label="Weight in {weightUnitLabel(unit)}"
      bind:value
      onfocus={(e) => {
        // A guess is replaced by typing, not edited: the caret landed mid-number and "198.4" became "197.88." (round 30, Marcus).
        const el = e.currentTarget;
        if (planned) requestAnimationFrame(() => el.select());
      }}
      onkeydown={(e) => { if (e.key === "Enter") onenter?.(); }}
    />
    <span class="text-[15px] text-muted-foreground">{weightUnitLabel(unit)}</span>
  </label>
  <button type="button" class="flex h-16 w-14 shrink-0 items-center justify-center rounded-[10px] bg-muted active:bg-accent" aria-label="Up 0.1 {weightUnitLabel(unit)}" onclick={() => step(0.1)}>
    <Plus class="size-5" />
  </button>
</div>
