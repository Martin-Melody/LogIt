<!-- Training for a meet on the web (round 30, F2; the phone's MeetSheet): the meet day and the total aimed for
     (squat + bench + deadlift). It makes a season that ends on the meet, on the program running (else the active
     split, else whatever's logged), with core planSeason, then opens the season page. Reached from Plan and
     from Habits & goals. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { DateField } from "$lib/components/ui/date-field";
  import { toast } from "$lib/components/ui/sonner";
  import { reveal } from "$lib/transitions";
  import { getOwnProfile, getWebDeps } from "$lib/deps";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { loadSplits } from "$lib/features/plan/splits";
  import { loadPlans } from "$lib/features/plans/plans";
  import { loadBlocks, saveBlock } from "./blocks";
  import { coachProgramApi } from "@logit/core/api/coachProgramApi";
  import { parseProgram, type CoachProgram } from "@logit/core/domain/CoachProgram";
  import { programToday } from "@logit/core/domain/programToday";
  import { createId } from "@logit/core/domain/ids";
  import { liftTrend } from "@logit/core/domain/goals";
  import { estimatesFrom } from "@logit/core/domain/programPlan";
  import { blockToday, currentBlock, mondayOf, nextMonday, type Mesocycle } from "@logit/core/domain/mesocycle";
  import { fromDisplayWeight, formatWeight, toDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { PART_LABEL, bigThreeNames, fitSeason, planSeason, seasonIds, seasonView, seasonWeeks, totalKg, weeksToMeet, type MeetTotal, type SeasonPart } from "@logit/core/domain/season";

  let { open = $bindable(false) }: { open?: boolean } = $props();

  const WEEK = 7 * 86_400_000;
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const LIFTS = [["squat", "Squat"], ["bench", "Bench"], ["deadlift", "Deadlift"]] as const;

  let dateIso = $state<string | undefined>();
  let typed = $state({ squat: "", bench: "", deadlift: "" });
  let busy = $state(false);
  /** What the season would sit on, loaded when the dialog opens. */
  let ready = $state<{
    blocks: Mesocycle[];
    start: { fromMs: number; after?: string };
    on: { plan: Mesocycle["plan"]; name?: string };
    estimate: Partial<MeetTotal>;
  } | null>(null);

  $effect(() => {
    if (!open) return;
    ready = null;
    void (async () => {
      const [blocks, all, splits, profile, assigned, own] = await Promise.all([
        loadBlocks().catch(() => [] as Mesocycle[]),
        getWebDeps().workoutRepo.listAllSessions().catch(() => []),
        loadSplits().catch(() => []),
        getOwnProfile().catch(() => null),
        coachProgramApi.pullAssigned(0).catch(() => []),
        loadPlans().catch(() => []),
      ]);
      const sessions = all.filter((s) => s.endedAtMs != null);

      // Where it starts, as on the phone: after the block running now, else this Monday (next, once the week has begun).
      const cur = currentBlock(blocks, now);
      const curSplit = cur?.plan.kind === "split" ? splits.find((s) => s.id === (cur.plan as { splitId: string }).splitId) ?? null : null;
      const t = cur ? blockToday(cur, now, curSplit, sessions) : null;
      const start = t && !t.block.season && t.status === "running"
        ? { fromMs: mondayOf(now) + (t.of - t.number + 1) * WEEK, after: t.block.name ?? "your block" }
        : { fromMs: mondayOf(now) === mondayOf(now - 86_400_000) ? nextMonday(now) : mondayOf(now) };

      // What it follows: the program running (a coach's first, then your own plan), else the active split.
      const coach = assigned.flatMap((r): CoachProgram[] => {
        if (r.deletedAtMs || !r.dataJson) return [];
        try { return [{ ...parseProgram(r.dataJson), ...(r.startedAtMs ? { clientStartedAtMs: r.startedAtMs } : {}) }]; } catch { return []; }
      });
      const program = [...coach, ...own].filter((p) => !p.archived).find((p) => programToday(p, sessions, now));
      const split = splits.find((s) => s.id === profile?.activeSplitId && !s.archived);
      const on: { plan: Mesocycle["plan"]; name?: string } = program ? { plan: { kind: "program", programId: program.id }, name: program.name }
        : split ? { plan: { kind: "split", splitId: split.id }, name: split.name } : { plan: { kind: "none" } };

      // Squat, bench and deadlift's estimated max now, each when there is one.
      const names = bigThreeNames(estimatesFrom(sessions, now).keys());
      const estimate: Partial<MeetTotal> = {};
      for (const [k] of LIFTS) {
        const kg = names[k] ? liftTrend(sessions, names[k], now)?.nowKg : undefined;
        if (kg) estimate[k] = Math.round(kg * 2) / 2;
      }
      ready = { blocks, start, on, estimate };
    })();
  });

  const unit = $derived(weightUnit());
  // A season already on: open it rather than plan a second over it.
  const running = $derived(ready ? seasonIds(ready.blocks).map((id) => seasonView(ready!.blocks, id, now)).find((v) => v && v.parts.some((p) => p.status !== "done")) ?? null : null);
  const dateMs = $derived(dateIso ? Date.parse(`${dateIso}T12:00:00`) : null);
  const weeks = $derived(dateMs && ready ? seasonWeeks(ready.start.fromMs, dateMs) : null);
  const parts = $derived(weeks ? fitSeason(weeks) : null);
  const kg = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? fromDisplayWeight(n, unit) : 0; };
  const total = $derived(kg(typed.squat) && kg(typed.bench) && kg(typed.deadlift) ? { squat: kg(typed.squat), bench: kg(typed.bench), deadlift: kg(typed.deadlift) } : null);
  const nowTotal = $derived(ready?.estimate.squat && ready.estimate.bench && ready.estimate.deadlift ? totalKg(ready.estimate as MeetTotal) : null);
  const shape = $derived(parts ? (["build", "strength", "peak"] as SeasonPart[]).filter((p) => parts[p]).map((p) => `${parts[p]} ${parts[p] === 1 ? "week" : "weeks"} ${PART_LABEL[p].toLowerCase()}`).join(", ") : "");

  async function set() {
    if (!dateMs || !ready || busy) return;
    busy = true;
    try {
      const id = createId("season");
      const name = `Meet on ${new Date(dateMs).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
      const planned = planSeason({ plan: ready.on.plan, dateMs, fromMs: ready.start.fromMs, nowMs: now, aim: { kind: "meet", ...(total ? { total } : {}) }, name, id });
      if (!planned) { toast.error("The meet needs to be 3 weeks away or more"); return; }
      // The block running now ends first, and doesn't start another round on top of the season.
      const cur = currentBlock(ready.blocks, now);
      if (cur && !cur.season && cur.endsWith === "repeat") await saveBlock({ ...cur, endsWith: "ask" });
      for (const b of planned) await saveBlock(b);
      open = false;
      void goto(`/plan/season/${id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't set the meet");
    } finally { busy = false; }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90svh] overflow-y-auto sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Training for a meet</Dialog.Title>
      <Dialog.Description>Set the day and LogIt plans a season back from it: build, strength, a peak and a light meet week.</Dialog.Description>
    </Dialog.Header>
    {#if !ready}
      <p class="text-[13px] text-muted-foreground" role="status">Loading your plan…</p>
    {:else if running}
      <p class="text-sm">You're in a season already: {running.name}, {running.weeksToGo} {running.weeksToGo === 1 ? "week" : "weeks"} to go. End it there before planning another.</p>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button onclick={() => { open = false; void goto(`/plan/season/${running.id}`); }}>Open the season</Button>
      </Dialog.Footer>
    {:else}
      <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium">Meet day</span>
          <div class="flex items-center gap-3">
            <DateField bind:value={dateIso} minIso={iso(ready.start.fromMs + 14 * 86_400_000)} aria-label="Meet day" />
            {#if dateMs}{@const away = weeksToMeet(Date.now(), dateMs)}<span class="shrink-0 whitespace-nowrap text-[13px] text-muted-foreground tabular-nums">{away} {away === 1 ? "week" : "weeks"}</span>{/if}
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium">Total you're aiming for <span class="font-normal text-muted-foreground">optional</span></span>
          <div class="grid grid-cols-3 gap-2">
            {#each LIFTS as [k, label] (k)}
              {@const est = ready.estimate[k]}
              <div class="flex flex-col gap-1">
                <Label for="meet-{k}" class="text-xs font-normal text-muted-foreground">{label}, {weightUnitLabel(unit)}</Label>
                <Input id="meet-{k}" class="text-right tabular-nums" inputmode="decimal" placeholder={est ? String(Math.round(toDisplayWeight(est, unit))) : ""} bind:value={typed[k]} />
              </div>
            {/each}
          </div>
          <p class="flex justify-between text-[13px]">
            <span class="text-muted-foreground">Total</span>
            <span class="tabular-nums">{#if total}<b>{formatWeight(totalKg(total), unit)}</b>{:else}<span class="text-muted-foreground">all three lifts, or leave it</span>{/if}{#if nowTotal} <span class="text-muted-foreground">· now about {formatWeight(nowTotal, unit)}</span>{/if}</span>
          </p>
        </div>
        {#if parts}
          <div class="flex flex-col gap-1 rounded-[10px] bg-muted px-3.5 py-3" transition:reveal>
            <p class="text-sm">Your season follows {ready.on.name ? (ready.on.plan.kind === "program" ? `your program, ${ready.on.name}` : ready.on.name) : "whatever you log"}: {shape}, a light meet week.</p>
            <p class="text-[13px] text-muted-foreground">{ready.on.plan.kind === "program" ? "Its weeks run as written; the season sets the dates. " : ""}{ready.start.after ? `${ready.start.after} ends first. ` : ""}Drag the blocks on the season page to change them.</p>
          </div>
        {:else if dateMs}
          <p class="text-[13px] text-destructive" role="alert">That's under 3 weeks away: too close to plan for.</p>
        {/if}
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button disabled={!parts || busy} onclick={() => void set()}>{busy ? "Setting…" : "Set the meet"}</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
