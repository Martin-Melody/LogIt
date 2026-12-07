<!-- Per set (canvas "One plan editor", board Web-Cell): one week's sets of one exercise, a row each, for what
     the cell's text can't say: set types, RPE, rest and tempo per set. The cell updates when it's saved. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import OptionSelect from "$lib/components/option-select.svelte";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import { SET_TYPE_META, type SetType } from "@logit/core/domain/workout";
  import { loadText, parseLoadText, parseRepsText, parseRestText, repsText, restText, type ProgramSet } from "@logit/core/domain/CoachProgram";
  import { createId } from "@logit/core/domain/ids";

  let { open = $bindable(false), title, sets: initial, onsave }: {
    open?: boolean;
    /** "Overhead Press · week 1". */
    title: string;
    sets: ProgramSet[];
    onsave: (sets: ProgramSet[]) => void;
  } = $props();

  let rows = $state<ProgramSet[]>([]);
  let error = $state<string | null>(null);
  $effect(() => { if (open) { rows = initial.map((s) => ({ ...s })); error = null; } });

  // The short form beside each type teaches the cell syntax (canvas row ST, board Per set).
  const SHORT: Record<string, string> = { amrap: "+", failure: "F", dropset: "+2 drops", "rest-pause": "RP", "myo-reps": "myo" };
  const types = SET_TYPE_META.filter((m) => m.type !== "warmup").map((m) => ({ value: m.type, label: m.label, ...(SHORT[m.type] ? { hint: SHORT[m.type] } : {}) }));
  const input = "h-9 w-full rounded-lg border border-input bg-background px-2 text-[13px] font-semibold tabular-nums";

  function patch(i: number, p: Partial<ProgramSet> | null, what: string) {
    if (!p) { error = `Set ${i + 1}: can't read the ${what}`; return; }
    error = null;
    rows = rows.map((s, k) => (k === i ? { ...s, ...p } : s));
  }
  function addSet() {
    const last = rows.at(-1);
    rows = [...rows, { ...(last ?? { setType: "normal" as SetType, reps: 8 }), id: createId("pset"), orderIndex: rows.length }];
  }
  function save() {
    if (!rows.length) { error = "Keep at least one set. For not this week, type — in the cell."; return; }
    onsave(rows.map((s, i) => ({ ...s, orderIndex: i })));
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-3xl">
    <Dialog.Header>
      <Dialog.Title>{title}, per set</Dialog.Title>
      <Dialog.Description>For what the cell can't say: a set's type, RPE, rest or tempo.</Dialog.Description>
    </Dialog.Header>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[620px] border-collapse text-[13px]">
        <thead>
          <tr class="text-left text-xs text-muted-foreground">
            <th class="w-10 px-1.5 py-1.5 font-medium">Set</th><th class="w-36 px-1.5 py-1.5 font-medium">Type</th><th class="px-1.5 py-1.5 font-medium">Reps</th><th class="px-1.5 py-1.5 font-medium">Load</th><th class="w-16 px-1.5 py-1.5 font-medium">RPE</th><th class="w-20 px-1.5 py-1.5 font-medium">Rest</th><th class="w-24 px-1.5 py-1.5 font-medium">Tempo</th><th class="w-10"></th>
          </tr>
        </thead>
        <tbody>
          {#each rows as s, i (s.id)}
            <tr>
              <td class="px-1.5 py-1 text-muted-foreground tabular-nums">{i + 1}</td>
              <td class="px-1.5 py-1"><OptionSelect size="sm" aria-label="Set {i + 1} type" value={s.setType} options={types} onValueChange={(v) => patch(i, { setType: v as SetType }, "type")} /></td>
              <td class="px-1.5 py-1"><input class={input} aria-label="Set {i + 1} reps" value={repsText(s)} onchange={(e) => patch(i, parseRepsText(e.currentTarget.value, s.setType), "reps")} /></td>
              <td class="px-1.5 py-1"><input class={input} aria-label="Set {i + 1} load" value={loadText(s)} placeholder="–" onchange={(e) => patch(i, parseLoadText(e.currentTarget.value), "load")} /></td>
              <td class="px-1.5 py-1"><input class={input} aria-label="Set {i + 1} RPE" inputmode="decimal" value={s.rpe ?? ""} onchange={(e) => { const t = e.currentTarget.value.trim().replace(",", "."); const n = Number(t); patch(i, t === "" ? { rpe: undefined } : n >= 1 && n <= 10 ? { rpe: n } : null, "RPE (1 to 10)"); }} /></td>
              <td class="px-1.5 py-1"><input class={input} aria-label="Set {i + 1} rest" value={restText(s.restSec)} placeholder="–" onchange={(e) => { const r = parseRestText(e.currentTarget.value); patch(i, r === null ? null : { restSec: r }, "rest"); }} /></td>
              <td class="px-1.5 py-1"><input class={input} aria-label="Set {i + 1} tempo" value={s.tempo ?? ""} placeholder="3-1-1-0" onchange={(e) => patch(i, { tempo: e.currentTarget.value.trim() || undefined }, "tempo")} /></td>
              <td class="px-1 py-1"><Button variant="ghost" size="icon" class="size-8" aria-label="Remove set {i + 1}" onclick={() => (rows = rows.filter((_, k) => k !== i))}><Trash2 class="size-4" /></Button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if error}<p class="text-[13px] text-destructive" role="alert">{error}</p>{/if}
    <Dialog.Footer class="gap-2 sm:justify-between">
      <Button variant="outline" class="border-dashed" onclick={addSet}>+ Add a set</Button>
      <span class="flex gap-2"><Button variant="outline" onclick={() => (open = false)}>Cancel</Button><Button onclick={save}>Save</Button></span>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
