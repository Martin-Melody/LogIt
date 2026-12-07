<!-- Paste from a spreadsheet (canvas "One plan editor", board Web-Paste): what was pasted, what LogIt read, each
     exercise matched to the library (change any), then the days are added to the plan. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { readSheet, type Sheet, type SheetMatch } from "@logit/core/domain/planSheet";

  let { open = $bindable(false), search, onadd }: {
    open?: boolean;
    /** The library search the add dialog uses: best first. */
    search: (q: string) => { name: string; id?: string }[];
    onadd: (sheet: Sheet, match: (wrote: string) => SheetMatch) => void;
  } = $props();

  let text = $state("");
  let picked = $state<Record<string, string>>({});
  $effect(() => { if (open) { text = ""; picked = {}; } });
  const sheet = $derived(text.trim() ? readSheet(text) : null);
  const written = $derived(sheet ? [...new Set(sheet.days.flatMap((d) => d.rows.map((r) => r.wrote)))] : []);
  const hits = $derived(new Map(written.map((w) => [w, search(w).slice(0, 6)])));
  const KEEP = "__keep__";
  const choice = (w: string) => picked[w] ?? (hits.get(w)?.[0]?.name ?? KEEP);
  const status = (w: string) => {
    const c = choice(w);
    if (c === KEEP) return { label: "Check", warn: true };
    return { label: c.toLowerCase() === w.trim().toLowerCase() ? "Match" : "Closest", warn: false };
  };
  const unmatched = $derived(written.filter((w) => choice(w) === KEEP).length);
  const rows = $derived(sheet ? sheet.days.reduce((n, d) => n + d.rows.length, 0) : 0);

  function add() {
    if (!sheet) return;
    onadd(sheet, (w) => {
      const c = choice(w);
      if (c === KEEP) return { name: w.trim() };
      const h = hits.get(w)?.find((x) => x.name === c);
      return { name: c, ...(h?.id ? { id: h.id } : {}) };
    });
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-5xl">
    <Dialog.Header>
      <Dialog.Title>Paste from a spreadsheet</Dialog.Title>
      <Dialog.Description>One exercise per row, one week per column, written the way you'd type a cell. A row with only a name is a day.</Dialog.Description>
    </Dialog.Header>
    <div class="flex flex-wrap gap-5">
      <label class="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5 text-xs text-muted-foreground">What you pasted
        <textarea bind:value={text} rows="12" placeholder={"Day 1\tWk1\tWk2\nBack squat\t4x8 @70%\t4x8 @72.5%\nRDL\t3x10\t3x10"}
          class="min-h-[240px] w-full rounded-lg border border-input bg-background p-2.5 font-mono text-xs text-foreground"></textarea>
      </label>
      <div class="min-w-0 flex-[1.4_1_440px]">
        <div class="mb-1.5 text-xs text-muted-foreground">What LogIt read{sheet ? ` · ${sheet.weeks} ${sheet.weeks === 1 ? "week" : "weeks"}, ${rows} ${rows === 1 ? "exercise" : "exercises"}` : ""}</div>
        {#if sheet}
          <div class="max-h-[340px] overflow-auto rounded-lg border border-border">
            <table class="w-full border-collapse text-[13px]">
              <thead><tr class="text-left text-xs text-muted-foreground"><th class="px-2 py-1.5 font-medium">You wrote</th><th class="px-2 py-1.5 font-medium">Exercise</th><th class="px-2 py-1.5 font-medium">Week 1</th><th class="px-2 py-1.5"></th></tr></thead>
              <tbody>
                {#each sheet.days as d (d.name)}
                  <tr><td colspan="4" class="bg-muted/40 px-2 py-1 text-xs font-semibold">{d.name}</td></tr>
                  {#each d.rows as r, i (i)}
                    {@const st = status(r.wrote)}
                    <tr class="border-t border-border">
                      <td class="px-2 py-1.5 text-muted-foreground">{r.wrote}</td>
                      <td class="px-2 py-1"><OptionSelect size="sm" class="w-52" aria-label="Exercise for {r.wrote}" value={choice(r.wrote)}
                        options={[...(hits.get(r.wrote) ?? []).map((h) => ({ value: h.name, label: h.name })), { value: KEEP, label: `Keep "${r.wrote}" as written` }]}
                        onValueChange={(v) => (picked = { ...picked, [r.wrote]: v })} /></td>
                      <td class="px-2 py-1.5 font-semibold tabular-nums">{r.cells[0] || "—"}{#if r.errors.some(Boolean)}<span class="block text-xs font-normal text-destructive">{r.errors.find(Boolean)}</span>{/if}</td>
                      <td class="px-2 py-1.5"><span class="rounded-md px-1.5 py-0.5 text-[11px] font-semibold {st.warn ? 'bg-highlight-fill/25 text-highlight' : 'bg-muted text-muted-foreground'}">{st.label}</span></td>
                    </tr>
                  {/each}
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="rounded-lg border border-dashed border-border p-6 text-center text-[13px] text-muted-foreground">Copy the rows in Google Sheets, Excel or Numbers and paste them on the left.</p>
        {/if}
      </div>
    </div>
    <Dialog.Footer class="items-center gap-2 sm:justify-between">
      <span class="text-[13px] text-muted-foreground">
        {#if sheet?.errors}{sheet.errors} {sheet.errors === 1 ? "cell" : "cells"} LogIt can't read; they come in as 3x8 for you to fix.{:else if unmatched}{unmatched} not in the library: they come in as written.{/if}
      </span>
      <span class="flex gap-2"><Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button disabled={!sheet || !rows} onclick={add}>Add {rows} {rows === 1 ? "exercise" : "exercises"}{sheet ? `, ${sheet.weeks} ${sheet.weeks === 1 ? "week" : "weeks"}` : ""}</Button></span>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
