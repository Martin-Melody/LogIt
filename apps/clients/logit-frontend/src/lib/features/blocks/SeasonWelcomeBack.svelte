<!-- F3: back after weeks off. The season carried on (its blocks never wait, B35); offer to shift it. On Home
     and on the season page; `shifting` is bound so the season page's menu opens the same sheet. -->
<script lang="ts">
  import { slide } from "svelte/transition";
  import ShiftSeasonSheet from "./ShiftSeasonSheet.svelte";
  import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
  import { BREAK_DAYS } from "@logit/core/domain/mesocycle";
  import type { SeasonView } from "@logit/core/domain/season";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  let { v, sessions, shifting = $bindable(false) }: { v: SeasonView; sessions: WorkoutSession[]; shifting?: boolean } = $props();

  const now = Date.now();
  const WEEK = 7 * 86_400_000;
  let carryOn = $state(0);
  const last = $derived(sessions.filter((s) => s.endedAtMs).map((s) => s.startedAtMs).sort((a, b) => b - a)[0] ?? 0);
  const since = $derived(Math.max(last, v.parts[0]!.from));
  const off = $derived(v.now && v.week > 1 ? Math.floor((now - since) / WEEK) : 0);
  const CARRY = $derived(`logit:season:carry-on:${v.id}`);
  const gap = $derived(off >= 1 && now - since > BREAK_DAYS * 86_400_000 && Number(getAccountItem(CARRY) ?? 0) < last + 1 && carryOn < last + 1 ? off : 0);
  function carry() { setAccountItem(CARRY, String(last + 1)); carryOn = last + 1; }
</script>

{#if gap}
  <section class="flex flex-col gap-2.5 rounded-2xl border border-border p-3.5" transition:slide={{ duration: 160 }} data-testid="season-welcome-back">
    <div class="flex items-center gap-2"><span class="rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning">{gap} {gap === 1 ? "week" : "weeks"} off</span><b class="text-[15px] font-semibold">Welcome back</b></div>
    <p class="text-[13px] text-muted-foreground">Your season carried on without you: it thinks you're in week {v.week} of {v.of}.</p>
    <button type="button" class="h-11 rounded-[10px] bg-primary text-sm font-semibold text-primary-foreground" onclick={() => (shifting = true)}>Shift my season</button>
    <button type="button" class="h-11 rounded-[10px] border border-border text-sm font-medium" onclick={carry}>Carry on from week {v.week}</button>
  </section>
{/if}
{#if v.now && v.week > 1}<ShiftSeasonSheet bind:open={shifting} {v} weeks={Math.max(1, off)} onshifted={carry} />{/if}
