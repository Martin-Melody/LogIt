<!-- Shift the season (F3, round 30 Ciara and Pat): after weeks off, back N weeks. Keep the meet date (the
     weeks come off Build first, then Strength; Peak keeps 2 and meet week stays) or move everything, meet too. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { toast } from "svelte-sonner";
  import { Minus, Plus } from "lucide-svelte";
  import { PART_LABEL, shiftSeason, type SeasonView } from "@logit/core/domain/season";
  import { shiftSeasonBy } from "./seasons";

  let { open = $bindable(false), v, weeks = 1, onshifted }: { open: boolean; v: SeasonView; weeks?: number; onshifted?: () => void } = $props();

  const now = Date.now();
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  let by = $state(1);
  let mode = $state<"keep" | "move">("keep");
  let busy = $state(false);
  $effect(() => { if (open) { by = Math.max(1, Math.min(weeks, v.week - 1)); mode = "keep"; } });

  const keep = $derived(shiftSeason(v, by, "keep", now));
  const move = $derived(shiftSeason(v, by, "move", now));
  const back = $derived(`Back to week ${v.week - by}.`);
  const isMeet = $derived(v.aim.kind === "meet" || v.aim.kind === "event");
  // What keeping the date costs, from the shifted blocks: "Build is 2 weeks shorter".
  const shorter = $derived.by(() => {
    if (!keep) return "";
    const cut = keep.flatMap((b) => {
      const was = v.parts.find((p) => p.block.id === b.id)!.weeks;
      return was > b.weeks.length ? [`${PART_LABEL[b.season!.part]} is ${was - b.weeks.length} ${was - b.weeks.length === 1 ? "week" : "weeks"} shorter`] : [];
    });
    return `${cut.join(", ")}; ${v.parts.some((p) => p.part === "peak") ? "peak and meet week stay" : "meet week stays"}.`;
  });
  $effect(() => { if (!keep && mode === "keep" && move) mode = "move"; });
  const pick = $derived(mode === "keep" ? keep : move);

  async function shift() {
    if (!pick || busy) return;
    busy = true;
    try {
      // Worked out first: the season (v) changes once it's saved.
      const said = `Back to week ${v.week - by}${mode === "move" ? `, ${isMeet ? "meet" : "season end"} on ${fmt(move![move!.length - 1]!.season!.dateMs)}` : ""}`;
      if (!(await shiftSeasonBy(v.id, by, mode))) { toast.error("Couldn't shift it that far"); return; }
      toast(said);
      open = false;
      onshifted?.();
    } finally { busy = false; }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92svh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <Dialog.Title class="text-lg font-semibold">Shift the season</Dialog.Title>
    {#if v.week <= 1}
      <p class="text-[14px]">{v.week ? "You're in the first week" : "The season hasn't started"}, so there's nothing to shift back yet. After time off, shift it here to go back to the week you're really in.</p>
    {:else}
    <div class="flex items-center justify-between">
      <span class="text-[14px] font-medium">Later by</span>
      <div class="flex items-center gap-2">
        <button type="button" class="flex size-11 items-center justify-center rounded-[10px] border border-input disabled:opacity-40" aria-label="Fewer weeks" disabled={by <= 1} onclick={() => by--}><Minus class="size-4" /></button>
        <span class="w-20 text-center text-[15px] font-semibold tabular-nums" aria-live="polite">{by} {by === 1 ? "week" : "weeks"}</span>
        <button type="button" class="flex size-11 items-center justify-center rounded-[10px] border border-input disabled:opacity-40" aria-label="More weeks" disabled={by >= v.week - 1} onclick={() => by++}><Plus class="size-4" /></button>
      </div>
    </div>
    <span class="text-[14px] font-medium">{isMeet ? "Your meet is" : "Your season ends"} on {fmt(v.dateMs)}</span>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label={isMeet ? "Meet" : "Season end"}>
      {#snippet option(id: "keep" | "move", title: string, sub: string, ok: boolean)}
        <button type="button" role="radio" aria-checked={mode === id} disabled={!ok}
          class="flex items-start gap-3 rounded-xl p-3 text-left transition-colors disabled:opacity-50 {mode === id ? 'border-2 border-primary' : 'border border-border'}" onclick={() => (mode = id)}>
          <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {mode === id ? 'border-primary' : 'border-input'}">{#if mode === id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{title}</b><span class="text-[13px] text-muted-foreground">{sub}</span></span>
        </button>
      {/snippet}
      {@render option("keep", isMeet ? "Keep the meet date" : "Keep the end date", keep ? `${back} ${shorter.replace(/^./, (c) => c.toUpperCase())}` : "No room: Peak keeps at least 2 weeks and the weeks you've done stay.", !!keep)}
      {@render option("move", isMeet ? "Move everything, meet too" : "Move everything", move ? `${back} Season ends ${fmt(move[move.length - 1]!.season!.dateMs)}.` : "", !!move)}
    </div>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={!pick || busy} onclick={shift}>Shift by {by} {by === 1 ? "week" : "weeks"}</button>
    {/if}
  </Dialog.Content>
</Dialog.Root>
