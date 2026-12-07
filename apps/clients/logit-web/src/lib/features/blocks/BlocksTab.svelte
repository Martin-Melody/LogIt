<!-- Progress › Blocks on the web (B51): your main lifts' estimated max across every block, sets a week per muscle
     against its main lift's change block by block, where each muscle works best (3+ blocks), the best block per
     training week, and CSV. A block's column opens its review (B52). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { getWebDeps } from "$lib/deps";
  import { loadSplits } from "$lib/features/plan/splits";
  import { loadExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { loadBlocks } from "./blocks";
  import { compareBlocks } from "@logit/core/domain/blockCompare";
  import { blockTitle, type Mesocycle } from "@logit/core/domain/mesocycle";
  import type { MuscleGroup } from "@logit/core/domain/exercise";
  import type { WorkoutSession } from "@logit/core/domain/workout";
  import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

  let loading = $state(true);
  let blocks = $state<Mesocycle[]>([]);
  let sessions = $state<WorkoutSession[]>([]);
  let splits = $state<WorkoutSplit[]>([]);
  let musclesOf = $state<(n: string) => MuscleGroup[] | undefined>(() => undefined);
  let shownLifts = $state<Set<string> | null>(null);
  let howMany = $state("all");

  onMount(async () => {
    const [b, s, sp] = await Promise.all([loadBlocks().catch(() => []), getWebDeps().workoutRepo.listAllSessions().catch(() => []), loadSplits().catch(() => [])]);
    blocks = b; sessions = s.filter((x) => x.endedAtMs != null); splits = sp;
    const index = await loadExerciseIndex(s);
    musclesOf = (n: string) => index.get(n)?.primaryMuscles;
    loading = false;
  });

  const splitName = (b: Mesocycle) => (b.plan.kind === "split" ? splits.find((x) => x.id === (b.plan as { splitId: string }).splitId)?.name : undefined);
  const label = (b: Mesocycle) => blockTitle(b, splitName(b)).replace(/ block(,|$)/, "$1");
  const picked = $derived(howMany === "all" ? blocks : [...blocks].filter((b) => b.startedAtMs).sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0)).slice(0, Number(howMany)));
  const cmp = $derived(loading ? null : compareBlocks(picked, sessions, musclesOf, Date.now(), label));
  const lifts = $derived(cmp ? cmp.lifts.filter((l) => !shownLifts || shownLifts.has(l.name)) : []);
  const unit = $derived(weightUnit());
  const kg = (n: number | null) => (n == null ? "–" : n > 0 ? `+${formatWeight(n, unit, { withUnit: false })}` : n < 0 ? `−${formatWeight(-n, unit, { withUnit: false })}` : "same");
  const cap = (m: string) => m[0]!.toUpperCase() + m.slice(1);

  // The chart: one line per lift through each block's end estimate.
  const W = 960, H = 170, PAD = 12;
  const chart = $derived.by(() => {
    if (!cmp || cmp.columns.length === 0 || lifts.length === 0) return null;
    const vals = lifts.flatMap((l) => l.byBlock.filter((v): v is number => v != null));
    if (!vals.length) return null;
    const lo = Math.min(...vals) - 5, hi = Math.max(...vals) + 5, n = cmp.columns.length;
    const x = (i: number) => (W / n) * (i + 0.5), y = (v: number) => H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD);
    return { n, lines: lifts.map((l, k) => ({ name: l.name, dash: ["", "8 6", "2 5"][k % 3], last: [...l.byBlock].reverse().find((v) => v != null) ?? null,
      points: l.byBlock.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(" "), lastY: (() => { const v = [...l.byBlock].reverse().find((z) => z != null); return v == null ? 0 : y(v); })() })) };
  });

  export function exportCsv() {
    if (!cmp) return;
    const head = ["Muscle", "Lift", ...cmp.columns.map((c) => `${c.name}${c.running ? " (running)" : ""} sets`), ...cmp.columns.map((c) => `${c.name} change kg`), "Works best around"];
    const rows = cmp.muscles.map((m) => [m.muscle, m.lift ?? "", ...m.cells.map((c) => (c ? String(c.sets) : "")), ...m.cells.map((c) => (c?.changeKg != null ? String(c.changeKg) : "")), m.bestAround]);
    const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "logit-blocks.csv";
    a.click();
  }
</script>

{#if loading}
  <Skeleton class="h-96" />
{:else if !cmp || cmp.columns.length === 0}
  <p class="rounded-[10px] border border-border bg-card p-6 text-sm text-muted-foreground">No blocks yet. Run your split as a block in <a href="/plan" class="font-medium text-foreground">Plan</a>, and each one shows here with how it went.</p>
{:else}
  <div class="flex flex-wrap items-center gap-2">
    <span class="text-[13px] text-muted-foreground">Lifts</span>
    {#each cmp.lifts as l (l.name)}
      {@const on = !shownLifts || shownLifts.has(l.name)}
      <button type="button" aria-pressed={on} class="h-8 rounded-full border px-3 text-[13px] {on ? 'border-transparent bg-primary text-primary-foreground' : 'border-border'}"
        onclick={() => { const s = new Set(shownLifts ?? cmp!.lifts.map((x) => x.name)); if (s.has(l.name)) s.delete(l.name); else s.add(l.name); shownLifts = s; }}>{l.name}</button>
    {/each}
    <div class="ml-auto w-40"><OptionSelect size="sm" bind:value={howMany} aria-label="Blocks" options={[{ value: "all", label: `Blocks: all ${blocks.filter((b) => b.startedAtMs).length}` }, { value: "3", label: "Last 3 blocks" }, { value: "2", label: "Last 2 blocks" }]} /></div>
  </div>

  <section class="flex flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2"><h2 class="text-sm font-semibold">Estimated max across your blocks</h2><span class="text-xs text-muted-foreground">Estimated 1-rep max · deload weeks left out · click a block for its review</span></div>
    {#if chart}
      <div class="relative">
        <div class="grid text-[11px] text-muted-foreground" style="grid-template-columns: repeat({chart.n}, minmax(0, 1fr))">
          {#each cmp.columns as c (c.block.id)}<button type="button" class="truncate px-1 text-left hover:text-foreground" onclick={() => goto(`/progress/blocks/${c.block.id}`)}>{c.name}{c.running ? " · running" : ""}</button>{/each}
        </div>
        <svg viewBox="0 0 {W} {H}" class="h-44 w-full" role="img" aria-label="Estimated max of {lifts.map((l) => l.name).join(', ')} across blocks">
          {#each cmp.columns as c, i (c.block.id)}<rect x={(W / chart.n) * i} y="0" width={W / chart.n} height={H} class={i % 2 ? "fill-muted/40" : "fill-muted/15"}></rect>{/each}
          {#each chart.lines as l (l.name)}
            <polyline points={l.points} fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray={l.dash} class="text-foreground/80"></polyline>
            {#if l.last != null}<text x={W - 4} y={l.lastY - 6} text-anchor="end" class="fill-muted-foreground text-[11px]">{l.name} {formatWeight(l.last, unit, { withUnit: false })}</text>{/if}
          {/each}
        </svg>
      </div>
    {:else}
      <p class="text-[13px] text-muted-foreground">Two weeks into a block and its lifts show here.</p>
    {/if}
  </section>

  <section class="flex flex-col gap-2 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2"><h2 class="text-sm font-semibold">Sets against progress, every block</h2><span class="text-xs text-muted-foreground">Sets a week · change in the main lift</span></div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[640px] text-[13px]">
        <thead><tr class="text-left text-xs text-muted-foreground"><th class="py-2 font-medium">Muscle</th>{#each cmp.columns as c (c.block.id)}<th class="py-2 text-right font-medium"><button type="button" class="hover:text-foreground" onclick={() => goto(`/progress/blocks/${c.block.id}`)}>{c.name}{c.running ? " (running)" : ""}</button></th>{/each}<th class="py-2 pl-3 font-medium">Works best around</th></tr></thead>
        <tbody>
          {#each cmp.muscles as m (m.muscle)}
            <tr class="border-t border-border">
              <td class="py-2.5">{cap(m.muscle)} <span class="text-muted-foreground">{m.lift?.toLowerCase() ?? ""}</span></td>
              {#each m.cells as c, i (i)}<td class="py-2.5 text-right tabular-nums {cmp.columns[i]?.running ? 'font-semibold' : ''}">{c ? `${c.sets} · ${kg(c.changeKg)}` : "–"}</td>{/each}
              <td class="py-2.5 pl-3"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {m.bestAround.startsWith('No') || m.bestAround.startsWith('Needs') ? 'border border-border text-muted-foreground' : 'bg-muted'}">{m.bestAround}</span></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-xs text-muted-foreground">{#if cmp.bestPerWeek}<b class="font-semibold text-foreground">Best block per week, all lifts: {cmp.bestPerWeek.name}{cmp.columns.some((c) => c.running) ? " (the running block isn't counted until it ends)" : ""}.</b> That's the kilos its main lifts gained together, {kg(cmp.bestPerWeek.kgPerWeek)} a training week; one lift can still have done better in another block. {/if}"Works best around" needs 3+ blocks for that muscle and says so when it can't tell. Next block's sets are planned from it, and stay inside it.</p>
  </section>
{/if}
