<!-- A day on Home's week strip, tapped (mock-up A2, approved 2026-12-01): four agent testers tapped
     a day and nothing happened. A planned day shows its workout and can be done today instead; a done
     day opens what was done; a rest day says so. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { fade } from "svelte/transition";
  import { sheetUp } from "$lib/transitions";
  import { backDismiss, sheetDrag } from "$lib/components/sheet/sheet";
  import { openOverlay, closeOverlay } from "$lib/stores/overlay.store";
  import type { WeekSlot } from "@logit/core/domain/weekPlan";
  import type { SplitDay } from "@logit/core/domain/WorkoutSplit";
  import type { StrengthBlockData } from "@logit/core/domain/workout";
  import { get } from "svelte/store";
  import { profile } from "$lib/stores/profile.store";
  import { planSplitDay } from "$lib/usecases/startSessionFromSplitDay";
  import { formatPrescription } from "$lib/features/session/planFormat";

  const { slot, day, dayName, sessionId, isToday, onStart, onClose }: {
    slot: WeekSlot | null;
    /** The plan's day on that date (planned or today), if any. */
    day: SplitDay | null;
    dayName: string | null;
    /** The workout done that day, for a done day. */
    sessionId: string | null;
    isToday: boolean;
    onStart: (day: SplitDay) => void;
    onClose: () => void;
  } = $props();

  $effect(() => {
    if (!slot) return;
    openOverlay();
    return () => closeOverlay();
  });

  const when = $derived(
    slot ? new Date(`${slot.dateIso}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }) : "",
  );
  const stateWord = $derived(slot?.state === "done" ? "done" : slot?.state === "rest" ? "rest" : isToday ? "today" : "planned");
  const SHOWN = 5;
  // The same plan line as the Today card ("3 sets × 3–6 reps", or the weights once known), worked out
  // when the sheet opens; the stored sets meanwhile.
  let planned = $state<Record<string, string>>({});
  $effect(() => {
    const d = day;
    planned = {};
    if (!d || !slot || slot.state === "done" || slot.state === "rest") return;
    const unit = get(profile).weightUnit;
    void planSplitDay(d).then((plan) => {
      if (day !== d) return;
      const out: Record<string, string> = {};
      for (const b of plan.session.blocks) {
        const s = plan.suggestions[b.id];
        if (b.type === "strength" && s?.sets.length) out[(b.data as StrengthBlockData).exerciseName] = formatPrescription(s.sets, unit, !!s.bodyweightLoad);
      }
      planned = out;
    }).catch(() => {});
  });
  const rows = $derived(
    (day?.blocks ?? [])
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((b) => {
        const d = b as { exerciseName?: string; activityName?: string; drillName?: string; targets?: { sets?: number; reps?: number } };
        const t = d.targets;
        const name = d.exerciseName ?? d.activityName ?? d.drillName ?? "Exercise";
        return { name, plan: planned[name] ?? (t?.sets && t?.reps ? `${t.sets} × ${t.reps}` : t?.sets ? `${t.sets} sets` : "") };
      }),
  );
</script>

{#if slot}
  <button type="button" class="fixed inset-0 z-40 bg-black/40" onclick={onClose} aria-label="Close" transition:fade={{ duration: 150 }}></button>
  <div
    class="fixed bottom-0 left-0 right-0 z-50 mx-auto flex max-h-[88dvh] max-w-[500px] flex-col gap-3.5 rounded-t-2xl border-t border-border bg-card px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5"
    role="dialog"
    aria-modal="true"
    aria-label={when}
    use:sheetDrag={{ onDismiss: onClose }}
    use:backDismiss={onClose}
    transition:sheetUp
  >
    <div class="flex flex-col gap-0.5">
      <span class="text-xs text-muted-foreground">{when} · {stateWord}</span>
      <h2 class="text-xl font-bold tracking-tight">{slot.state === "rest" ? "Rest day" : (dayName ?? "Workout")}</h2>
    </div>

    {#if slot.state === "rest"}
      <p class="text-sm text-muted-foreground">Nothing planned. Rest is part of the plan.</p>
    {:else if slot.state === "done"}
      <p class="text-sm text-muted-foreground">Done that day.</p>
      {#if sessionId}
        <button type="button" class="h-11 rounded-lg border border-border text-sm font-medium" onclick={() => { onClose(); void goto(`/sessions/${sessionId}`); }}>Open the workout</button>
      {/if}
    {:else}
      {#if rows.length}
        <ul class="flex flex-col border-t border-border text-sm">
          {#each rows.slice(0, SHOWN) as r, i (i)}
            <li class="flex min-h-9 items-center justify-between gap-3 border-b border-border">
              <span class="min-w-0 truncate">{r.name}</span>
              {#if r.plan}<span class="shrink-0 font-semibold tabular-nums text-info">{r.plan}</span>{/if}
            </li>
          {/each}
          {#if rows.length > SHOWN}
            <li class="flex min-h-9 items-center justify-between gap-3 border-b border-border text-muted-foreground">
              <span>and {rows.length - SHOWN} more</span>
              <span class="truncate">{rows.slice(SHOWN).map((r) => r.name).join(", ")}</span>
            </li>
          {/if}
        </ul>
      {/if}
      {#if day}
        <button type="button" class="h-11 rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { onClose(); onStart(day); }}>
          {isToday ? `Start ${dayName ?? "it"}` : "Do it today instead"}
        </button>
      {/if}
    {/if}
  </div>
{/if}
