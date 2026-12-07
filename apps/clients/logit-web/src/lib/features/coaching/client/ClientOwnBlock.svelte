<!-- A client's own block (B19), read-only: shown while no program of yours is running. Assigning one pauses
     their block; it's offered back to them when your program ends. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { loadBlocks } from "$lib/features/blocks/blocks";
  import { getWebSplitRepo } from "$lib/deps";
  import { blockToday, blockTitle, currentBlock, type BlockToday } from "@logit/core/domain/mesocycle";
  import { weekTypeLabel } from "@logit/core/domain/weekTypes";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  const { clientId, name, sessions }: { clientId: string; name: string; sessions: WorkoutSession[] } = $props();
  let t = $state<BlockToday | null>(null);
  let splitName = $state<string | undefined>(undefined);
  onMount(async () => {
    const blocks = await loadBlocks(clientId).catch(() => []);
    const cur = currentBlock(blocks, Date.now());
    if (!cur) return;
    let split: WorkoutSplit | null = null;
    if (cur.plan.kind === "split") {
      const id = cur.plan.splitId;
      split = (await getWebSplitRepo(clientId).getListSplits().catch(() => [] as WorkoutSplit[])).find((s) => s.id === id) ?? null;
      splitName = split?.name;
    }
    t = blockToday(cur, Date.now(), split, sessions);
  });
  const first = $derived(name.split(" ")[0]);
  const deloadAt = $derived(t ? t.block.weeks.findIndex((w, i) => i >= t!.number - 1 && w?.progression === "pauses" && w.kind !== "find") + 1 : 0);
  const thisWeek = $derived(sessions.filter((s) => s.startedAtMs >= Date.now() - ((new Date().getDay() + 6) % 7) * 86_400_000 - 86_400_000).length);
</script>

{#if t}
  <section class="flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4" aria-label="Their own training">
    <div class="flex items-start justify-between gap-2">
      <div class="flex flex-col"><h2 class="text-sm font-semibold">Their own training</h2><span class="text-xs text-muted-foreground">No program of yours is running</span></div>
      <span class="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">Read-only</span>
    </div>
    <div class="flex flex-col">
      <span class="text-[13px] font-semibold">{blockTitle(t.block, splitName)}{splitName ? ` on ${splitName}` : ""}</span>
      <span class="text-xs text-muted-foreground">{t.status === "paused" ? `Paused at week ${t.number} of ${t.of}` : `Week ${t.number} of ${t.of} · ${thisWeek} done this week`}{deloadAt > 0 ? ` · deload in week ${deloadAt}` : ""}</span>
    </div>
    <div class="grid gap-1.5" style="grid-template-columns: repeat({Math.min(t.of, 8)}, minmax(0, 1fr))">
      {#each t.block.weeks as w, i (i)}
        {@const n = i + 1}
        {@const done = n < t.number}
        {@const easy = w?.progression === "pauses" && w.kind !== "find"}
        <div class="flex flex-col items-center rounded-lg px-1 py-1.5 {done ? 'bg-success/12 text-success' : easy ? 'bg-warning/12 text-warning' : 'bg-muted'} {n === t.number ? 'ring-2 ring-foreground' : ''}">
          <b class="text-[12px]">W{n}{done ? " ✓" : ""}</b><span class="w-full truncate text-center text-[11px]">{weekTypeLabel(w)}</span>
        </div>
      {/each}
    </div>
    <p class="border-t border-border pt-2 text-xs text-muted-foreground">Assigning a program pauses {first}'s block at week {t.number}. It's offered back to them when your program ends.</p>
  </section>
{/if}
