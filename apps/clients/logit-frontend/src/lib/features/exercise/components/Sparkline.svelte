<script lang="ts">
  import type { ProgressStatus } from "@logit/core/domain/progression";

  const { values = [], width = 72, height = 22, class: klass = "", status } = $props<{
    values?: number[];
    /** The trend's verdict: the line takes its colour, so a "Plateaued" lift isn't drawn red. */
    status?: ProgressStatus;
    width?: number;
    height?: number;
    class?: string;
  }>();

  const path = $derived.by(() => {
    if (values.length < 2) return null;
    // At least 10% of the value top to bottom, centred: a 0.08 kg wobble (30.83 → 30.75) drew as a steep fall
    // and read as "getting weaker" (round 30, Dev).
    const lo = Math.min(...values), hi = Math.max(...values);
    const minSpan = Math.max(Math.abs(hi), Math.abs(lo)) * 0.1 || 1;
    const pad = Math.max(0, minSpan - (hi - lo)) / 2;
    const min = lo - pad;
    const span = hi - lo + 2 * pad || 1;
    const stepX = width / (values.length - 1);
    return values
      .map((v: number, i: number) => {
        const x = i * stepX;
        const y = height - ((v - min) / span) * (height - 2) - 1;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  });

  const up = $derived(values.length >= 2 && values[values.length - 1] >= values[0]);
</script>

{#if path}
  <svg {width} {height} viewBox="0 0 {width} {height}" class={klass} aria-hidden="true">
    <path
      d={path}
      fill="none"
      stroke="currentColor"
      class={status === "progressing" ? "text-success" : status === "regressing" ? "text-destructive" : status === "plateaued" ? "text-warning" : status ? "text-muted-foreground" : up ? "text-success" : "text-destructive"}
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
{/if}
