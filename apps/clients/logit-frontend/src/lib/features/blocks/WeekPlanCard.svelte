<!-- Sets this week during a block: the week planner's changes with Undo and Turn off (B30), or a stalled lift
     and the offer to move a set to one that's working (B44). -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { blockNow, refreshBlockNow } from "./blocksStore";
  import { ensureWeekPlan, findStalledLift, keepLift, moveStalledSet, undoWeekPlan } from "./weekPlan";
  import { setSetsSettings } from "./trainingPrefs";

  let plan = $state<Awaited<ReturnType<typeof ensureWeekPlan>>>(null);
  let stalled = $state<Awaited<ReturnType<typeof findStalledLift>>>(null);
  const t = $derived($blockNow);

  $effect(() => {
    void refreshBlockNow().then(async (now) => {
      if (!now) return;
      plan = await ensureWeekPlan(now).catch(() => null);
      stalled = await findStalledLift(now).catch(() => null);
    });
  });

  const sign = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
  async function undo() { if (t) { await undoWeekPlan(t.block, t.number); plan = null; toast("This week's changes are undone"); await refreshBlockNow(); } }
  function turnOff() { setSetsSettings({ weekPlan: false }); if (t) void undo(); toast("Keep each muscle inside its aim is off. Settings › Sets turns it back on."); }
  async function move() {
    if (!t || !stalled) return;
    await moveStalledSet(t.block, t.number, stalled.stuck.key, stalled.moving.key);
    toast(`1 set moved to ${stalled.moving.name} for the rest of the block`); stalled = null; await refreshBlockNow();
  }
  async function keep() { if (t && stalled) { await keepLift(t.block, stalled.stuck.key); stalled = null; await refreshBlockNow(); } }
</script>

{#if t && stalled}
  <section class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4" aria-label="{stalled.stuck.name} isn't moving">
    <div class="flex flex-col"><b class="text-[17px] font-semibold">{stalled.stuck.name} isn't moving</b><span class="text-[13px] text-muted-foreground">{stalled.muscle[0]!.toUpperCase() + stalled.muscle.slice(1)} · week {t.number} of {t.of}</span></div>
    <table class="text-[13px]">
      <thead><tr class="text-left text-muted-foreground"><th class="py-1 font-normal">Lift</th><th class="py-1 text-right font-normal">Sets a week</th><th class="py-1 text-right font-normal">Lately</th></tr></thead>
      <tbody>
        <tr class="border-t border-border"><td class="py-2">{stalled.stuck.name}</td><td class="py-2 text-right tabular-nums">{stalled.stuck.sets}</td><td class="py-2 text-right"><span class="rounded-md border border-border px-1.5 text-[11px]">Same</span></td></tr>
        <tr class="border-t border-border"><td class="py-2">{stalled.moving.name}</td><td class="py-2 text-right tabular-nums">{stalled.moving.sets}</td><td class="py-2 text-right"><span class="rounded-md bg-muted px-1.5 text-[11px] font-semibold">{stalled.moving.detail}</span></td></tr>
      </tbody>
    </table>
    <p class="text-[13px]">{stalled.muscle[0]!.toUpperCase() + stalled.muscle.slice(1)} get the same sets either way. Moving one set to the lift that's working keeps the week the same length.</p>
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={move}>Move 1 set to {stalled.moving.name}</button>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="h-11 rounded-xl border border-border text-sm font-medium" onclick={() => goto(`/splits/${stalled!.splitId}`)}>Swap {stalled.stuck.name}…</button>
      <button type="button" class="h-11 rounded-xl border border-border text-sm font-medium" onclick={keep}>Keep as it is</button>
    </div>
    <p class="text-xs text-muted-foreground">Asked once per lift per block, never in an easier week. Keep as it is stops asking until the next block.</p>
  </section>
{/if}

{#if t && plan}
  <section class="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4" aria-label="Your week plan">
    <div class="flex items-start gap-2">
      <div class="flex flex-1 flex-col"><b class="text-[17px] font-semibold">Your week plan</b><span class="text-[13px] text-muted-foreground">Week {t.number} · this week only, on top of the block's sets{plan.by ? ` · by ${plan.by}` : ""}</span></div>
      <button type="button" class="h-11 rounded-xl border border-border px-3 text-[13px] font-medium" onclick={undo}>Undo this week</button>
      <button type="button" class="h-11 rounded-xl border border-border px-3 text-[13px] font-medium" onclick={turnOff}>Turn off</button>
    </div>
    {#each plan.changes as c (c.muscle)}
      <div class="flex items-start gap-2 border-t border-border pt-2">
        <span class="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{sign(c.delta)} set{Math.abs(c.delta) === 1 ? "" : "s"}</span>
        <span class="flex flex-col"><span class="text-[15px]">{c.why}</span><span class="text-[13px] text-muted-foreground">{c.at.map((a) => `${sign(Math.sign(c.delta))} ${a.exercise} (${a.day})`).join(", ")}</span></span>
      </div>
    {/each}
    <p class="text-xs text-muted-foreground">The plan only moves sets inside the days you already train. It never adds a day.</p>
  </section>
{/if}
