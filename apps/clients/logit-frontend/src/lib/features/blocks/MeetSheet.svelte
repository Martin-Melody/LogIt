<!-- Training for a meet (F2, round 30 Ciara): the meet day and the total aimed for (squat + bench + deadlift).
     It makes a season that ends on the meet, on the program running (else the split, else whatever's logged).
     Reached from Goals and from the plan, not only Progress › Blocks. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import DateField from "$lib/components/ui/date-field";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { slide } from "svelte/transition";
    import { PART_LABEL, fitSeason, seasonIds, seasonView, seasonWeeks, weeksToMeet, type MeetTotal, type SeasonPart } from "@logit/core/domain/season";
  import { listRecentSessions } from "$lib/usecases/listRecentSessions";
  import { blocks, loadBlocks } from "./blocksStore";
  import { createSeason, seasonName, seasonPlan, seasonStart } from "./seasons";
  import { bigThreeNow } from "@logit/core/domain/season";
  import { listStartingLifts } from "$lib/features/onboarding/startingLifts";
  import MeetTotalFields from "./MeetTotalFields.svelte";

  let { open = $bindable(false) }: { open: boolean } = $props();

  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  let dateIso = $state<string | undefined>();
  let start = $state<{ fromMs: number; after?: string } | null>(null);
  let on = $state<Awaited<ReturnType<typeof seasonPlan>> | null>(null);
  let estimate = $state<ReturnType<typeof bigThreeNow> | null>(null);
  let total = $state<MeetTotal | null>(null);
  let busy = $state(false);

  $effect(() => {
    if (!open) return;
    void loadBlocks();
    void seasonStart().then((s) => (start = s));
    void seasonPlan().then((p) => (on = p));
    void Promise.all([listRecentSessions(300), listStartingLifts()]).then(([s, typed]) => (estimate = bigThreeNow(s, typed))).catch(() => {});
  });

  // A season already on: open it rather than plan a second over it.
  const running = $derived(seasonIds($blocks).map((id) => seasonView($blocks, id, now)).find((v) => v && v.parts.some((p) => p.status !== "done")) ?? null);
  const dateMs = $derived(dateIso ? Date.parse(`${dateIso}T12:00:00`) : null);
  const weeks = $derived(dateMs && start ? seasonWeeks(start.fromMs, dateMs) : null);
  const away = $derived(dateMs ? weeksToMeet(now, dateMs) : null);
  const parts = $derived(weeks ? fitSeason(weeks) : null);
  const order: SeasonPart[] = ["build", "strength", "peak", "meet"];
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
      <MeetTotalFields bind:total {estimate} />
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
