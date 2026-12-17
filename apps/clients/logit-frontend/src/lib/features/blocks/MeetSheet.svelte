<!-- Training for a meet (F2, round 30 Ciara): the meet day and the total aimed for (squat + bench + deadlift).
     It makes a season that ends on the meet, on the program running (else the split, else whatever's logged).
     Reached from Goals and from the plan, not only Progress › Blocks. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import DateField from "$lib/components/ui/date-field";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { slide } from "svelte/transition";
  import { profile } from "$lib/stores/profile.store";
  import { fromDisplayWeight, formatWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { PART_LABEL, fitSeason, seasonIds, seasonView, seasonWeeks, totalKg, weeksToMeet, type SeasonPart } from "@logit/core/domain/season";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blocks, loadBlocks } from "./blocksStore";
  import { createSeason, seasonName, seasonPlan, seasonStart } from "./seasons";
  import { bigThreeNow } from "./seasonPace";

  let { open = $bindable(false) }: { open: boolean } = $props();

  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  let dateIso = $state<string | undefined>();
  let start = $state<{ fromMs: number; after?: string } | null>(null);
  let on = $state<Awaited<ReturnType<typeof seasonPlan>> | null>(null);
  let estimate = $state<ReturnType<typeof bigThreeNow> | null>(null);
  let typed = $state({ squat: "", bench: "", deadlift: "" });
  let busy = $state(false);

  $effect(() => {
    if (!open) return;
    void loadBlocks();
    void seasonStart().then((s) => (start = s));
    void seasonPlan().then((p) => (on = p));
    void listRecentSessions(300).then((s) => (estimate = bigThreeNow(s))).catch(() => {});
  });

  const unit = $derived($profile.weightUnit);
  // A season already on: open it rather than plan a second over it.
  const running = $derived(seasonIds($blocks).map((id) => seasonView($blocks, id, now)).find((v) => v && v.parts.some((p) => p.status !== "done")) ?? null);
  const dateMs = $derived(dateIso ? Date.parse(`${dateIso}T12:00:00`) : null);
  const weeks = $derived(dateMs && start ? seasonWeeks(start.fromMs, dateMs) : null);
  const away = $derived(dateMs ? weeksToMeet(now, dateMs) : null);
  const parts = $derived(weeks ? fitSeason(weeks) : null);
  const order: SeasonPart[] = ["build", "strength", "peak", "meet"];
  const kg = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? fromDisplayWeight(n, unit) : 0; };
  const total = $derived(kg(typed.squat) && kg(typed.bench) && kg(typed.deadlift) ? { squat: kg(typed.squat), bench: kg(typed.bench), deadlift: kg(typed.deadlift) } : null);
  const shape = $derived(parts ? order.filter((p) => p !== "meet" && parts[p]).map((p) => `${parts[p]} ${parts[p] === 1 ? "week" : "weeks"} ${PART_LABEL[p].toLowerCase()}`).join(", ") : "");

  async function set() {
    if (!dateMs || busy) return;
    busy = true;
    try {
      const aim = { kind: "meet" as const, ...(total ? { total } : {}) };
      const id = await createSeason(aim, dateMs, seasonName(aim, dateMs), null, on?.plan);
      if (!id) { toast.error("The meet needs to be 3 weeks away or more"); return; }
      open = false;
      void goto(`/blocks/season/${id}`);
    } finally { busy = false; }
  }
  const input = "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-right text-[15px] font-semibold tabular-nums";
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92svh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <Dialog.Title class="text-lg font-semibold">Training for a meet</Dialog.Title>
    {#if running}
      <p class="text-[14px]">You're in a season already: {running.name}, {running.weeksToGo} {running.weeksToGo === 1 ? "week" : "weeks"} to go. End it there before planning another.</p>
      <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { open = false; void goto(`/blocks/season/${running.id}`); }}>Open the season</button>
    {:else}
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] font-medium">Meet day</span>
        <div class="flex items-center gap-3">
          <DateField bind:value={dateIso} minIso={iso((start?.fromMs ?? now) + 14 * 86_400_000)} aria-label="Meet day" class="flex-1" />
          {#if away}<span class="shrink-0 text-[13px] text-muted-foreground tabular-nums">{away} {away === 1 ? "week" : "weeks"}</span>{/if}
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] font-medium">Total you're aiming for</span>
        <div class="grid grid-cols-3 gap-2">
          {#each [["squat", "Squat"], ["bench", "Bench"], ["deadlift", "Deadlift"]] as [k, label] (k)}
            {@const est = estimate?.lifts[k as "squat"]}
            <label class="flex flex-col gap-1">
              <span class="text-[12px] text-muted-foreground">{label}</span>
              <input class={input} type="text" inputmode="decimal" placeholder={est ? String(Math.round(toDisplayWeight(est, unit))) : weightUnitLabel(unit)}
                aria-label="{label} for the meet, {weightUnitLabel(unit)}" bind:value={typed[k as "squat"]} />
            </label>
          {/each}
        </div>
        <p class="flex justify-between text-[13px]">
          <span class="text-muted-foreground">Total</span>
          <span class="tabular-nums">{#if total}<b>{formatWeight(totalKg(total), unit)}</b>{:else}<span class="text-muted-foreground">optional</span>{/if}{#if estimate?.total} <span class="text-muted-foreground">· now about {formatWeight(estimate.total, unit)}</span>{/if}</span>
        </p>
      </div>
      {#if parts && on}
        <div class="flex flex-col gap-1 rounded-xl bg-muted px-3.5 py-3" transition:slide={{ duration: 160 }}>
          <p class="text-[14px]">Your season follows {on.name ? (on.plan.kind === "program" ? `your program, ${on.name}` : on.name) : "whatever you log"}: {shape}, a light meet week.</p>
          <p class="text-[13px] text-muted-foreground">{on.plan.kind === "program" ? "Its weeks run as written; the season sets the dates. " : ""}{start?.after ? `${start.after} ends first. ` : ""}Change the blocks any time under Progress, Blocks.</p>
        </div>
      {:else if dateMs && start}
        <p class="text-[13px] text-destructive">That's under 3 weeks away: too close to plan for.</p>
      {/if}
      <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={!parts || busy} onclick={set}>Set the meet</button>
    {/if}
  </Dialog.Content>
</Dialog.Root>
