<!-- A block's weeks as tiles (B3, B4, B6, B13, B25): each week's type, done ones ticked, this week outlined.
     Tapping a tile picks it when `onpick` is set. -->
<script lang="ts">
  import { weekTypeLabel, type WeekType } from "@logit/core/domain/weekTypes";

  const { weeks, current = null, done = 0, notes = [], onpick }: {
    weeks: (WeekType | null)[];
    /** This week (1-based), outlined. */
    current?: number | null;
    /** Weeks done, ticked. */
    done?: number;
    /** A second line per week instead of its type ("3 of 4"). */
    notes?: (string | undefined)[];
    onpick?: (week: number) => void;
  } = $props();

  const cols = $derived(Math.min(weeks.length, 6));
</script>

<div class="grid gap-1.5" style="grid-template-columns: repeat({cols}, minmax(0, 1fr))" role={onpick ? "group" : undefined} aria-label="Weeks">
  {#each weeks as w, i (i)}
    {@const n = i + 1}
    {@const easy = w?.progression === "pauses" && w.kind !== "find"}
    {@const isDone = n <= done}
    <svelte:element
      this={onpick ? "button" : "div"}
      type={onpick ? "button" : undefined}
      class="flex min-h-12 flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center transition-colors
        {isDone ? 'bg-success/12 text-success' : easy ? 'bg-warning/12 text-warning' : 'bg-muted text-foreground'}
        {n === current ? 'ring-2 ring-foreground ring-inset' : ''} {onpick ? 'active:scale-[0.97]' : ''}"
      onclick={onpick ? () => onpick(n) : undefined}
      aria-label={onpick ? `Week ${n}: ${weekTypeLabel(w)}` : undefined}
    >
      <b class="text-[13px] font-semibold">W{n}{isDone ? " ✓" : ""}</b>
      <span class="w-full truncate text-[11px] {isDone || easy ? '' : 'text-muted-foreground'}">{notes[i] ?? weekTypeLabel(w)}</span>
    </svelte:element>
  {/each}
</div>
