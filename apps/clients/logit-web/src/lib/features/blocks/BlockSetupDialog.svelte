<!-- Block setup on the web (B39): the same choices as the phone's sheet, wider. Starts a block on a split, or
     changes the one running (done weeks stay as they were). "Plan the next block" opens the draft (B61). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu";
  import { Button } from "$lib/components/ui/button";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { toast } from "$lib/components/ui/sonner";
  import { saveBlock } from "./blocks";
  import {
    BLOCK_TEMPLATES, blockTitle, mondayOf, newMesocycle, nextMonday, replanWeeks, setBlockWeek, type BlockDeload, type Mesocycle,
  } from "@logit/core/domain/mesocycle";
  import { addWeeks, weekIndex } from "@logit/core/domain/time";
  import { WEEK_TYPES, weekTypeLabel, type WeekKind, type WeekType } from "@logit/core/domain/weekTypes";

  let { open = $bindable(false), plan, planName, block = null, onsaved, onnext }: {
    open: boolean;
    plan: Mesocycle["plan"];
    planName?: string;
    block?: Mesocycle | null;
    onsaved?: (b: Mesocycle) => void;
    /** Plan the next block (B61). */
    onnext?: () => void;
  } = $props();

  const now = Date.now();
  let draft = $state<Mesocycle | null>(null);
  let startsNext = $state(true);
  let saving = $state(false);

  $effect(() => {
    if (!open) return;
    draft = block ? structuredClone($state.snapshot(block) as Mesocycle) : newMesocycle({ plan, nowMs: Date.now() });
    startsNext = true;
  });

  const running = $derived(!!block?.startedAtMs && block.startedAtMs <= now);
  const startMs = $derived(running ? block!.startedAtMs! : block?.plannedStartMs ?? (startsNext ? nextMonday(now) : mondayOf(now)));
  const doneWeeks = $derived(running ? Math.max(0, weekIndex(block!.startedAtMs!, mondayOf(now))) : 0);
  const deload = $derived<BlockDeload>(draft?.planner.prefs?.deload ?? "planned");
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const kinds: Exclude<WeekKind, "own">[] = ["normal", "intro", "heavy", "test", "deload", "find"];
  const typeOf = (k: Exclude<WeekKind, "own">): WeekType | null => { if (k === "normal") return null; const { label: _l, text: _t, ...t } = WEEK_TYPES[k]; return t; };
  const seg = (on: boolean) => `flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium ${on ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`;

  async function save() {
    if (!draft || saving) return;
    saving = true;
    try {
      const b = await saveBlock({ ...draft, ...(draft.startedAtMs || !block?.plannedStartMs ? { startedAtMs: startMs } : {}) });
      toast.success(block ? "Saved. Your phone has it next time it syncs." : `${blockTitle(b, planName)} starts ${fmt(startMs)}`);
      onsaved?.(b);
      open = false;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the block");
    } finally {
      saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-[720px]">
    {#if draft}
      <Dialog.Header>
        <Dialog.Title>{block ? blockTitle(block, planName) : planName ? `Run ${planName} as a block` : "Start a block"}</Dialog.Title>
        <Dialog.Description>{planName ?? "No split"}{running ? ` · week ${doneWeeks + 1} of ${draft.weeks.length} · done weeks stay as they were` : " · your split stays as it is; the block adds weeks around it"}</Dialog.Description>
      </Dialog.Header>
      <div class="grid gap-5 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">How the weeks are planned</span>
          <OptionSelect options={BLOCK_TEMPLATES.map((t) => ({ value: t.id, label: `Weeks: ${t.label}` }))} value={draft.planner.id}
            onValueChange={(v) => (draft = replanWeeks({ ...draft!, planner: { ...draft!.planner, id: v }, pinnedWeeks: (draft!.pinnedWeeks ?? []).filter((w) => w <= doneWeeks) }, draft!.weeks.length, deload))} />
          <span class="text-[12px] text-muted-foreground">{BLOCK_TEMPLATES.find((t) => t.id === draft!.planner.id)?.text}</span>
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Weeks</span>
          <div class="flex items-center gap-3">
            <div class="flex h-10 items-center rounded-lg border border-input">
              <button type="button" class="h-full w-10 disabled:opacity-40" aria-label="One week fewer" disabled={draft.weeks.length <= Math.max(1, doneWeeks + 1)} onclick={() => (draft = replanWeeks(draft!, draft!.weeks.length - 1, deload))}>−</button>
              <b class="w-8 text-center tabular-nums">{draft.weeks.length}</b>
              <button type="button" class="h-full w-10 disabled:opacity-40" aria-label="One week more" disabled={draft.weeks.length >= 16} onclick={() => (draft = replanWeeks(draft!, draft!.weeks.length + 1, deload))}>+</button>
            </div>
            <span class="text-[13px] text-muted-foreground">Ends {fmt(addWeeks(startMs, draft.weeks.length) - 1)}</span>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Each week · click to change</span>
        <div class="grid gap-1.5" style="grid-template-columns: repeat({Math.min(draft.weeks.length, 8)}, minmax(0, 1fr))">
          {#each draft.weeks as w, i (i)}
            {@const n = i + 1}
            {@const done = n <= doneWeeks}
            {@const easy = w?.progression === "pauses" && w.kind !== "find"}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger disabled={done} class="flex min-h-12 flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center {done ? 'border-transparent bg-success/12 text-success' : easy ? 'border-transparent bg-warning/12 text-warning' : 'border-border bg-muted/40'} {n === doneWeeks + 1 && running ? 'ring-2 ring-foreground' : ''}">
                <b class="text-[12px]">W{n}{done ? " ✓" : ""}</b><span class="w-full truncate text-[11px]">{weekTypeLabel(w)}{(draft.pinnedWeeks ?? []).includes(n) ? " · you set it" : ""}</span>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content>
                {#each kinds.filter((k) => k !== "find" || n === 1) as k (k)}
                  <DropdownMenu.Item onSelect={() => (draft = setBlockWeek(draft!, n, typeOf(k), Date.now()))}>{WEEK_TYPES[k].label}<span class="ml-auto pl-4 text-[11px] text-muted-foreground">{WEEK_TYPES[k].text}</span></DropdownMenu.Item>
                {/each}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          {/each}
        </div>
      </div>

      <div class="grid gap-5 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Deload</span>
          <div class="flex gap-0.5 rounded-lg bg-muted p-[3px]" role="radiogroup" aria-label="Deload">
            {#each [["planned", "Planned"], ["when-needed", "When I need it"], ["off", "Off"]] as [v, l] (v)}
              <button type="button" role="radio" aria-checked={deload === v} class={seg(deload === v)} onclick={() => (draft = replanWeeks(draft!, draft!.weeks.length, v as BlockDeload))}>{l}</button>
            {/each}
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">When it ends</span>
          <div class="flex gap-0.5 rounded-lg bg-muted p-[3px]" role="radiogroup" aria-label="When it ends">
            <button type="button" role="radio" aria-checked={draft.endsWith === "ask"} class={seg(draft.endsWith === "ask")} onclick={() => (draft = { ...draft!, endsWith: "ask" })}>Ask me</button>
            <button type="button" role="radio" aria-checked={draft.endsWith === "repeat"} class={seg(draft.endsWith === "repeat")} onclick={() => (draft = { ...draft!, endsWith: "repeat" })}>Run it again</button>
          </div>
        </div>
      </div>

      {#if !block}
        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Starts</span>
          <div class="flex gap-0.5 rounded-lg bg-muted p-[3px] sm:max-w-md" role="radiogroup" aria-label="Starts">
            <button type="button" role="radio" aria-checked={!startsNext} class={seg(!startsNext)} onclick={() => (startsNext = false)}>This week · {fmt(mondayOf(now))}</button>
            <button type="button" role="radio" aria-checked={startsNext} class={seg(startsNext)} onclick={() => (startsNext = true)}>Next week · {fmt(nextMonday(now))}</button>
          </div>
        </div>
      {/if}

      <Dialog.Footer class="sm:justify-between">
        {#if block && onnext}<Button variant="outline" onclick={() => { open = false; onnext!(); }}>Plan the next block ›</Button>{:else}<span></span>{/if}
        <div class="flex gap-2">
          <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
          <Button disabled={saving} onclick={save}>{saving ? "Saving…" : block ? "Save" : "Start the block"}</Button>
        </div>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
