<!-- How to write a cell (canvas row ST, board "How to write a cell"): the short forms a cell takes and the words it
     shows. Opened from the table's ? and from a cell's error. Sections for cardio, mobility and groups join as
     those cells are built (docs/plan-editor.md round 2). -->
<script lang="ts">
  import * as Sheet from "$lib/components/ui/sheet";
  import { Input } from "$lib/components/ui/input";
  import { cellWords, readCell } from "@logit/core/domain/planCell";
  import { cardioWords, drillWords, readCardioCell, readDrillCell } from "@logit/core/domain/planCardio";
  import { formatWeight } from "@logit/core/domain/units";
  import { weightUnit } from "$lib/weightUnit.svelte";

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let q = $state("");

  // [kind, what to type (one or more), a note on which sets it applies to]
  const SECTIONS: { title: string; kind?: "cardio" | "drill"; rows: [string, string[], string?][] }[] = [
    { title: "Sets and reps", rows: [
      ["Straight sets", ["3x8"]],
      ["Rep range", ["3x8-12"]],
      ["As many as they can", ["3x5+"], "the last set"],
      ["Different sets", ["5@65%, 5+@85%"]],
      ["Each side", ["3x10/side"]],
      ["Holds, carries", ["3x0:45", "3x40m"]],
    ] },
    { title: "How heavy", rows: [
      ["Weight", ["3x8 @80"]],
      ["% of their max", ["3x5 @75%"]],
      ["Effort", ["3x8 @rpe8", "3x8 @2rir"]],
      ["Back-off sets", ["1x3 @rpe8, 4x5 @-10%"], "lighter than the first set"],
      ["Bodyweight", ["3x10 @BW", "3x8 @BW+10"]],
    ] },
    { title: "Harder sets", rows: [
      ["To failure", ["3x8-12F"], "every set"],
      ["Rest-pause", ["4x12 RP", "8+4+2"], "the last set"],
      ["Drop set", ["3x10 +2 drops", "3x10 +2 drops @-25%"], "the last set; 20% lighter each unless you say"],
      ["Myo-reps", ["15 myo 4x5"]],
      ["Cluster sets", ["5x(2+2+2) @85%"]],
    ] },
    { title: "Cardio", kind: "cardio", rows: [
      ["Distance, time", ["5km", "30:00"]],
      ["Intervals", ["8x500m /3:30"], "rest after each"],
      ["Different pieces", ["3000m, 2500m, 2000m /5:00"]],
      ["How hard", ["5km @2:05/500m", "30:00 @zone2", "10km @hr140-150", "20min easy"]],
    ] },
    { title: "Mobility", kind: "drill", rows: [
      ["Reps or holds", ["2x10/side", "0:30-2:00/side"]],
      ["The whole drill", ["5min"]],
    ] },
    { title: "Weeks", rows: [["Not this week", ["—"]]] },
  ];
  const shows = (t: string, kind?: "cardio" | "drill") => {
    if (t === "—") return "Not this week";
    if (kind === "cardio") { const c = readCardioCell(t); return c.ok ? cardioWords(c.cell).join(", ") : ""; }
    if (kind === "drill") { const c = readDrillCell(t); return c.ok ? drillWords(c.cell) : ""; }
    const r = readCell(t);
    return r.ok ? cellWords(r.sets, (w) => formatWeight(w, weightUnit())).join(", ") : "";
  };
  const shown = $derived(SECTIONS.map((s) => ({ ...s, rows: s.rows.filter(([k, t, n]) => !q.trim() || `${k} ${t.join(" ")} ${n ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())) })).filter((s) => s.rows.length));
</script>

<Sheet.Root bind:open>
  <Sheet.Content side="right" class="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
    <Sheet.Header>
      <Sheet.Title>How to write a cell</Sheet.Title>
      <Sheet.Description>Type the short form, the way you'd write it in a sheet. The cell shows it in words, and that's what your client reads.</Sheet.Description>
    </Sheet.Header>
    <div class="flex flex-col gap-3 px-4 pb-6">
      <Input bind:value={q} placeholder="Search: drop, cluster, pace, side…" aria-label="Search" />
      <table class="w-full border-collapse text-[13px]">
        <thead><tr class="text-left text-xs text-muted-foreground"><th class="w-36 py-2 font-medium">Kind</th><th class="w-48 py-2 font-medium">Type</th><th class="py-2 font-medium">The cell shows</th></tr></thead>
        <tbody>
          {#each shown as s (s.title)}
            <tr><td colspan="3" class="pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{s.title}</td></tr>
            {#each s.rows as [kind, typed, note] (kind)}
              <tr class="border-t border-border align-top">
                <td class="py-2 pr-2">{kind}</td>
                <td class="py-2 pr-2"><span class="flex flex-wrap gap-1">{#each typed as t (t)}<code class="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[12px] font-semibold whitespace-nowrap">{t}</code>{/each}</span></td>
                <td class="py-2"><span class="font-semibold tabular-nums">{typed.map((t) => shows(t, s.kind)).join(" · ")}</span>{#if note}<span class="ml-1 text-muted-foreground">· {note}</span>{/if}</td>
              </tr>
            {/each}
          {/each}
        </tbody>
      </table>
      <p class="text-xs text-muted-foreground">Rest, tempo and warm-ups aren't typed in cells: rest has its own column, and tempo and warm-ups are in Per set.</p>
    </div>
  </Sheet.Content>
</Sheet.Root>
