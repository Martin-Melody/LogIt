<script lang="ts">
  import type { WeightTrend } from "@logit/core/nutrition/trend";
  import { localDateIso } from "@logit/core/domain/nutrition";
  import { kgToDisplay, type WeightUnit } from "./nutrition";

  let {
    trend,
    unit,
    targetKg = null,
    axes = false,
  }: { trend: WeightTrend; unit: WeightUnit; targetKg?: number | null; axes?: boolean } = $props();

  // With axes (the Weight page): values down the right, first and last day along the bottom.
  const W = $derived(axes ? 358 : 320);
  const H = $derived(axes ? 160 : 120);
  const PAD = 4;
  const RIGHT = $derived(axes ? 36 : PAD);
  const BOTTOM = $derived(axes ? 20 : PAD);

  const dayLabel = (iso: string) =>
    iso === localDateIso() ? "Today" : new Date(`${iso}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

  const model = $derived.by(() => {
    const pts = trend.points;
    if (pts.length < 2) return null;

    const values: number[] = [];
    for (const p of pts) {
      values.push(kgToDisplay(p.smoothedKg, unit));
      if (p.actualKg != null) values.push(kgToDisplay(p.actualKg, unit));
    }
    if (targetKg != null) values.push(kgToDisplay(targetKg, unit));

    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    const x = (i: number) => PAD + (i / (pts.length - 1)) * (W - PAD - RIGHT);
    const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD - BOTTOM);

    const line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(kgToDisplay(p.smoothedKg, unit)).toFixed(1)}`)
      .join(" ");

    const dots = pts
      .map((p, i) => (p.actualKg != null ? { cx: x(i), cy: y(kgToDisplay(p.actualKg, unit)) } : null))
      .filter((d): d is { cx: number; cy: number } => d !== null);

    const targetY = targetKg != null ? y(kgToDisplay(targetKg, unit)) : null;

    // About three round values inside the range (1, 2, 5, 10… apart).
    const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => span / s <= 3) ?? 100;
    const ticks: { y: number; label: string }[] = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
      // Skip a value that would sit on top of the "Goal" label.
      if (targetY == null || Math.abs(y(v) - targetY) > 12) ticks.push({ y: y(v), label: String(Math.round(v * 10) / 10) });
    }

    const last = pts.length - 1;
    return { line, dots, targetY, ticks, end: { x: x(last), y: y(kgToDisplay(pts[last].smoothedKg, unit)) }, from: dayLabel(pts[0].dateIso), to: dayLabel(pts[last].dateIso) };
  });
</script>

{#if model}
  <svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="Bodyweight trend from {model.from} to {model.to}">
    {#if axes}
      {#each model.ticks as t (t.label)}
        <line x1={PAD} x2={W - RIGHT} y1={t.y} y2={t.y} class="stroke-border" stroke-width="1" />
        <text x={W - RIGHT + 8} y={t.y + 4} class="fill-muted-foreground text-[11px] tabular-nums">{t.label}</text>
      {/each}
      <text x={PAD} y={H - 4} class="fill-muted-foreground text-[11px]">{model.from}</text>
      <text x={W - RIGHT} y={H - 4} text-anchor="end" class="fill-muted-foreground text-[11px]">{model.to}</text>
    {/if}
    {#if model.targetY != null}
      <line
        x1={PAD}
        x2={W - RIGHT}
        y1={model.targetY}
        y2={model.targetY}
        class="stroke-muted-foreground/60"
        stroke-dasharray="3 3"
        stroke-width="1"
      />
      {#if axes}<text x={W - RIGHT + 8} y={model.targetY + 4} class="fill-muted-foreground text-[11px]">Goal</text>{/if}
    {/if}
    {#each model.dots as d}
      <circle cx={d.cx} cy={d.cy} r={axes ? 2 : 1.6} class="fill-muted-foreground/50" />
    {/each}
    <path d={model.line} fill="none" class="stroke-primary" stroke-width={axes ? 2 : 1.75} stroke-linejoin="round" stroke-linecap="round" />
    {#if axes}<circle cx={model.end.x} cy={model.end.y} r="3.5" class="fill-primary" />{/if}
  </svg>
{:else}
  <p class="text-xs text-muted-foreground py-4 text-center">Log a few days to see your trend.</p>
{/if}
