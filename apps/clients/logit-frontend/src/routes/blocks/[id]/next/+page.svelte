<!-- Next block's sets (B43): per muscle, from what worked, each inside your limits; where the sets go; use them
     (and, once, "do this automatically from now on"). -->
<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { toast } from "svelte-sonner";
  import { blockTitle, endBlock, nextMonday } from "@logit/core/domain/mesocycle";
  import { placeSetChanges } from "@logit/core/domain/blockReview";
  import { loadReview, nextRound, type BlockReview } from "$lib/features/blocks/review";
  import { saveBlock } from "$lib/features/blocks/blocksStore";
  import { getSetsSettings, setSetsSettings } from "$lib/features/blocks/trainingPrefs";

  let r = $state<BlockReview | null>(null);
  let loading = $state(true);
  let auto = $state(getSetsSettings().mode === "auto");
  const settings = getSetsSettings();
  onMount(async () => { r = await loadReview(page.params.id!); loading = false; });
  const label = (m: string) => m[0]!.toUpperCase() + m.slice(1);
  function bump(i: number, d: number) {
    if (!r) return;
    const row = r.next[i]!;
    const to = Math.max(Math.max(1, row.from - settings.maxChange), Math.min(row.from + settings.maxChange, row.to + d));
    r.next[i] = { ...row, to };
  }
  const where = $derived.by(() => {
    if (!r?.split) return "";
    const changes = placeSetChanges(r.split, r.next.filter((n) => n.to !== n.from).map((n) => ({ muscle: n.muscle, delta: n.to - n.from })), r.musclesOf);
    return Object.entries(changes).map(([k, d]) => {
      const [dayId, blockId] = k.split("|");
      const day = r!.split!.days.find((x) => x.id === dayId);
      const b = day?.blocks.find((x) => x.id === blockId);
      return b && b.type === "strength" ? `${d > 0 ? "+" : "−"}${Math.abs(d)} ${b.exerciseName} (${day?.name ?? "a day"})` : "";
    }).filter(Boolean).join(" · ");
  });
  async function use(withSets: boolean) {
    if (!r) return;
    if (auto !== (getSetsSettings().mode === "auto")) setSetsSettings({ mode: auto ? "auto" : "ask", chosen: true });
    const now = Date.now();
    if (r.block.endedAtMs == null) await saveBlock(endBlock(r.block, now));
    const next = nextRound(r, now, withSets);
    await saveBlock(next);
    toast.success(`Round ${next.round} starts ${new Date(nextMonday(now)).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}${withSets ? ", with these sets" : ""}`);
    void goto("/");
  }
</script>

<div class="flex min-h-dvh flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back(`/blocks/${page.params.id}/worked`)} />
    <div class="flex min-w-0 flex-col"><h1 class="page-title truncate">{r ? blockTitle(r.block, r.split?.name) : "Next block's sets"}</h1></div>
  </PageHeader>
  {#if loading}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if !r}
    <p class="px-4 py-6 text-sm text-muted-foreground">This block isn't here any more.</p>
  {:else}
    <div class="flex flex-col gap-4 px-4 pt-3">
      <div class="flex flex-col gap-0.5"><h2 class="text-xl font-bold">Next block's sets</h2><p class="text-[13px] text-muted-foreground">Sets a week per muscle, from what worked in your last blocks. Each stays inside your limits.</p></div>
      <div class="flex flex-col">
        {#each r.next as n, i (n.muscle)}
          <div class="flex items-center gap-3 border-t border-border py-2.5">
            <span class="flex min-w-0 flex-1 flex-col"><b class="text-[15px] font-semibold">{label(n.muscle)}</b><span class="text-[13px] text-muted-foreground">{n.why}</span></span>
            {#if n.to !== n.from}<span class="text-[13px] text-muted-foreground line-through">{n.from}</span>{/if}
            <div class="flex h-10 items-center rounded-lg border border-input">
              <button type="button" class="h-full w-9 text-lg" aria-label="Fewer {n.muscle} sets" onclick={() => bump(i, -1)}>−</button>
              <b class="w-7 text-center tabular-nums">{n.to}</b>
              <button type="button" class="h-full w-9 text-lg" aria-label="More {n.muscle} sets" onclick={() => bump(i, 1)}>+</button>
            </div>
          </div>
        {/each}
      </div>
      {#if where}<div class="flex flex-col gap-0.5 rounded-xl bg-muted/60 p-3"><span class="text-[13px] font-semibold">Where the sets go</span><span class="text-[13px]">{where}</span></div>{/if}
      <label class="flex min-h-12 items-center gap-3 border-t border-border pt-2">
        <span class="flex flex-1 flex-col"><span class="text-[15px] font-medium">Do this automatically from now on</span><span class="text-[13px] text-muted-foreground">Next blocks get their sets without asking; you see why and can undo</span></span>
        <Switch checked={auto} label="Do this automatically from now on" onchange={(v) => (auto = v)} />
      </label>
      <p class="text-[13px] text-muted-foreground">At most {settings.maxChange} sets a week up or down per muscle between blocks; change that in Settings › Sets.</p>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => void use(true)}>Use these sets</button>
        <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => void use(false)}>Keep last block's</button>
      </div>
    </div>
  {/if}
</div>
