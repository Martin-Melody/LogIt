<!-- One of a client's workouts, planned next to done (round 30, board J1): what their plan asked for, what they did,
     and how it went, a row per exercise. Opened from a session row on their Training tab. -->
<script lang="ts">
  import { effortFor } from "@logit/core/domain/effort";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import PageCrumbs from "$lib/components/PageCrumbs.svelte";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import * as Table from "$lib/components/ui/table/index.js";
  import { clientName } from "$lib/features/coaching/clientName";
  import { loadCoachingOverview, type ClientSummary } from "$lib/features/coaching/coachingData";
  import { weekdayDate } from "$lib/features/coaching/format";
  import { getWebCoachProgramRepo, getWebDeps } from "$lib/deps";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight } from "@logit/core/domain/units";
  import { formatModeLoad, getLoadMode } from "@logit/core/domain/bodyweight";
  import { comparePlan, planRowWords, sessionTitle, type PlanRow } from "@logit/core/domain/sessionHistory";
  import { blockDisplayName, isContinuationSet, type SessionBlock, type StrengthBlockData, type WorkoutSession } from "@logit/core/domain/workout";
  import { getProgramProgress, type CoachProgram } from "@logit/core/domain/CoachProgram";

  const clientId = $derived(page.params.id!);
  const sessionId = $derived(page.params.sessionId!);
  let session = $state<WorkoutSession | null>(null);
  let client = $state<ClientSummary | null>(null);
  let program = $state<CoachProgram | null>(null);
  let loaded = $state(false);

  onMount(async () => {
    const [s, o, programs] = await Promise.all([
      getWebDeps(clientId).workoutRepo.getSession(sessionId).catch(() => null),
      loadCoachingOverview().catch(() => null),
      getWebCoachProgramRepo().listMyPrograms({ recipientId: clientId }).catch(() => []),
    ]);
    session = s;
    client = o?.clients.find((c) => c.id === clientId) ?? null;
    program = programs.map((m) => m.program).find((p) => p.id === s?.source?.parentId) ?? null;
    loaded = true;
  });

  const kg = (w: number) => formatWeight(w, weightUnit());
  const first = $derived((client?.name ?? clientName(clientId)).split(" ")[0]);
  const cmp = $derived(session ? comparePlan(session) : null);
  const minutes = $derived(session?.endedAtMs && session.endedAtMs > session.startedAtMs ? Math.round((session.endedAtMs - session.startedAtMs) / 60_000) : null);
  // The program week it was in: as the workout kept it, else from when the program started.
  const weekNo = $derived.by(() => {
    if (!session || !program) return null;
    if (session.source?.week) return session.source.week.number;
    const p = getProgramProgress(program, session.startedAtMs);
    return p.status === "running" ? p.weekNumber : null;
  });
  const line = $derived([
    weekNo != null && program ? `Week ${weekNo} of ${program.name}` : session?.source?.parentName,
    minutes != null ? `${minutes} min` : null,
  ].filter(Boolean).join(" · "));

  /** "4 × 5 · 80 kg", or each set when they differ. */
  function plannedText(r: PlanRow): string {
    const sets = (r.item.sets ?? []).filter((s) => s.setType !== "warmup" && !isContinuationSet(s.setType));
    if (r.item.type !== "strength") return r.item.rounds ? `${r.item.rounds} ${r.item.rounds === 1 ? "round" : "rounds"}` : "As they like";
    if (!sets.length) return "–";
    const reps = (s: (typeof sets)[number]) => (s.repsMax && s.repsMax !== s.reps ? `${s.reps}–${s.repsMax}` : `${s.reps}`);
    const same = sets.every((s) => reps(s) === reps(sets[0]!) && s.weight === sets[0]!.weight);
    if (same) return `${sets.length} × ${reps(sets[0]!)}${sets[0]!.weight > 0 ? ` · ${kg(sets[0]!.weight)}` : ""}`;
    return sets.map((s) => (s.weight > 0 ? `${formatWeight(s.weight, weightUnit(), { withUnit: false })} × ${reps(s)}` : reps(s))).join(", ");
  }
  const doneSets = (b: SessionBlock | undefined) => (b?.type === "strength" ? (b.data as StrengthBlockData).sets.filter((s) => s.setType !== "warmup" && (s.reps ?? 0) > 0) : []);
  function doneText(b: SessionBlock | undefined): string {
    if (!b) return "–";
    if (b.type !== "strength") return blockDisplayName(b);
    const sets = doneSets(b);
    const mode = getLoadMode(undefined, sets.map((s) => s.weight), blockDisplayName(b));
    return sets.map((s) => (s.weight || mode !== "external" ? `${formatModeLoad(s.weight, mode, weightUnit(), { withUnit: false })} × ${s.reps}` : `${s.reps}`)).join(", ") || "–";
  }
  /** The reps they had left on the last set, as they answered it (3+ / 2 / 1 / 0). */
  function repsLeft(b: SessionBlock | undefined): string | null {
    const rpe = doneSets(b).at(-1)?.rpe;
    if (rpe == null) return null;
    const left = effortFor(rpe)!.left;
    return `Last set: ${left} ${left === "1" ? "rep" : "reps"} left`;
  }
  const tone = (r: PlanRow) => (r.status === "under" ? "bg-warning/12 text-warning" : r.status === "skipped" ? "bg-muted text-muted-foreground" : r.status === "swapped" ? "bg-info/12 text-info" : "bg-success/12 text-success");
  const programHref = $derived(program && client ? `/clients/${clientId}/programs/${program.id}?u=${encodeURIComponent(client.username)}` : null);
</script>

<div class="flex flex-col gap-4">
  <PageCrumbs crumbs={[{ label: "Clients", href: "/clients" }, { label: client?.name ?? clientName(clientId), href: `/clients/${clientId}`, clientId }, { label: "Training", href: `/clients/${clientId}?tab=training` }, { label: session ? sessionTitle(session) : "Workout" }]} />
  {#if !loaded}
    <Skeleton class="h-10 w-80" /><Skeleton class="h-64" />
  {:else if !session}
    <p class="text-[13px] text-muted-foreground">This workout isn't there any more, or {first} stopped sharing their workouts.</p>
  {:else}
    <div class="flex flex-col gap-1">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-xl font-bold">{sessionTitle(session)} <span class="text-lg font-medium text-muted-foreground">{weekdayDate(session.startedAtMs)}</span></h1>
        <div class="flex gap-2">
          {#if client}<Button variant="outline" href="/messages?c={client.relationshipId}&draft={encodeURIComponent(`About ${sessionTitle(session)} on ${weekdayDate(session.startedAtMs)}: `)}">Comment</Button>{/if}
          {#if programHref}<Button variant="outline" href={programHref}>Edit next week</Button>{/if}
        </div>
      </div>
      {#if line}<p class="text-[13px] text-muted-foreground">{line}</p>{/if}
    </div>

    <section class="overflow-hidden rounded-[10px] border border-border bg-card">
      <div class="overflow-x-auto">
        <Table.Root class="w-full min-w-[640px] text-[13px]">
          <Table.Header>
            <Table.Row class="text-left text-xs text-muted-foreground">
              <Table.Head class="w-[26%] px-4 py-2.5 font-medium">Exercise</Table.Head>
              <Table.Head class="w-[28%] px-4 py-2.5 font-medium">Planned</Table.Head>
              <Table.Head class="w-[28%] px-4 py-2.5 font-medium">Done</Table.Head>
              <Table.Head class="px-4 py-2.5 font-medium">How it went</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#if cmp}
              {#each cmp.rows as r, i (i)}
                <Table.Row class="border-t border-border align-top">
                  <Table.Cell class="px-4 py-3"><b class="font-semibold">{r.item.name}</b>{#if r.doneName}<span class="block text-xs text-muted-foreground">did {r.doneName} instead</span>{/if}</Table.Cell>
                  <Table.Cell class="px-4 py-3 font-medium tabular-nums">{plannedText(r)}</Table.Cell>
                  <Table.Cell class="px-4 py-3 tabular-nums">{r.status === "skipped" ? "Skipped" : doneText(r.block)}</Table.Cell>
                  <Table.Cell class="px-4 py-3">
                    <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold {tone(r)}">{planRowWords(r, kg)}</span>
                    {#if repsLeft(r.block)}<span class="mt-1 block text-xs text-muted-foreground">{repsLeft(r.block)}</span>{/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
              {#each cmp.added as b (b.id)}
                <Table.Row class="border-t border-border align-top">
                  <Table.Cell class="px-4 py-3"><b class="font-semibold">{blockDisplayName(b)}</b></Table.Cell>
                  <Table.Cell class="px-4 py-3 text-muted-foreground">Not on the plan</Table.Cell>
                  <Table.Cell class="px-4 py-3 tabular-nums">{doneText(b)}</Table.Cell>
                  <Table.Cell class="px-4 py-3"><span class="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">Added</span></Table.Cell>
                </Table.Row>
              {/each}
            {:else}
              <!-- A workout without a plan (their own, or from before plans were kept): what they did. -->
              {#each session.blocks as b (b.id)}
                <Table.Row class="border-t border-border align-top">
                  <Table.Cell class="px-4 py-3"><b class="font-semibold">{blockDisplayName(b)}</b></Table.Cell>
                  <Table.Cell class="px-4 py-3 text-muted-foreground">No plan</Table.Cell>
                  <Table.Cell class="px-4 py-3 tabular-nums">{doneText(b)}</Table.Cell>
                  <Table.Cell class="px-4 py-3 text-xs text-muted-foreground">{repsLeft(b) ?? ""}</Table.Cell>
                </Table.Row>
              {/each}
            {/if}
          </Table.Body>
        </Table.Root>
      </div>
    </section>
    {#if session.note}
      <section class="flex flex-col gap-1 rounded-[10px] border border-border bg-card px-4 py-3 text-[13px]">
        <h2 class="text-xs font-semibold text-muted-foreground">{first}'s note</h2>
        <p>"{session.note}"</p>
      </section>
    {/if}
  {/if}
</div>
