<!-- Canvas B62: the client's next workout as their phone plans it — the program, the week's type and any
     lighter block together — and, for a lift in a lighter block, every week as they'll get it. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { slide } from "svelte/transition";
  import * as Table from "$lib/components/ui/table/index.js";
  import { Button } from "$lib/components/ui/button";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { syncApi } from "@logit/core/api/syncApi";
  import { apiClient } from "@logit/core/api/client";
  import { nextWorkout } from "@logit/core/domain/nextWorkout";
  import type { CoachProgram } from "@logit/core/domain/CoachProgram";
  import type { TrainingBlockTag } from "@logit/core/domain/trainingBlockTag";
  import type { WorkoutSession } from "@logit/core/domain/workout";

  const { clientId, relationshipId, name, program, sessions }: { clientId: string; relationshipId: string; name: string; program: CoachProgram; sessions: WorkoutSession[] } = $props();

  let tags = $state<TrainingBlockTag[]>([]);
  let showWeeks = $state(false);
  onMount(async () => {
    const { blocks } = await syncApi.pullTrainingBlocks(0, clientId).catch(() => ({ blocks: [] }));
    tags = blocks.flatMap((r) => {
      if (r.deletedAtMs || !r.dataJson) return [];
      try { return [JSON.parse(r.dataJson) as TrainingBlockTag]; } catch { return []; }
    });
  });

  const first = $derived(name.split(" ")[0]);
  const me = apiClient.getUser();
  /** Who set a lighter block: the coach changes theirs (just below); the client's own is theirs to change. */
  function owner(tagId?: string): { who: string; mine: boolean } | null {
    const t = tagId ? tags.find((x) => x.id === tagId) : undefined;
    if (!t) return null;
    if (!t.setBy) return { who: `${first} set it`, mine: false };
    return t.setBy.coachId === me?.id ? { who: "set by you", mine: true } : { who: `set by ${t.setBy.name}`, mine: false };
  }
  const next = $derived(nextWorkout(program, sessions, tags, weightUnit(), Date.now()));
  const when = $derived(next ? new Date(next.atMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "");
</script>

{#if next}
  <div class="flex flex-wrap items-start gap-4">
    <section class="flex min-w-0 flex-[1_1_420px] flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4" aria-label="{first}'s next workout">
      <div class="flex items-start justify-between gap-3">
        <div class="flex flex-col gap-0.5">
          <h2 class="text-sm font-semibold">{first}'s next workout</h2>
          <span class="text-xs text-muted-foreground">{when} · {next.day.name} · {program.name}, week {next.weekNumber} of {next.today.totalWeeks}</span>
        </div>
        {#if next.weekType}<span class="rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">{next.weekType}</span>{/if}
      </div>
      <div class="overflow-x-auto">
        <Table.Root class="w-full border-collapse text-[13px]">
          <Table.Header><Table.Row class="text-left text-xs text-muted-foreground"><Table.Head class="px-2 py-2 font-medium">Exercise</Table.Head><Table.Head class="px-2 py-2 text-right font-medium">What {first}'s phone plans</Table.Head><Table.Head class="px-2 py-2 font-medium">Why</Table.Head></Table.Row></Table.Header>
          <Table.Body>
            {#each next.rows as r (r.name)}
              <Table.Row class="border-t border-border align-top">
                <Table.Cell class="px-2 py-2.5 font-medium">{r.name}</Table.Cell>
                <Table.Cell class="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{r.plan}</Table.Cell>
                <Table.Cell class="whitespace-normal px-2 py-2.5 text-xs text-muted-foreground">
                  {@const o = owner(r.tagId)}
                  {#if r.pct}<span class="mr-1 rounded-full bg-info/12 px-1.5 py-0.5 text-[11px] font-semibold text-info">{r.pct}%</span>{/if}{r.why}{o ? ` · ${o.who}` : ""}
                  {#if o?.mine}<Button variant="outline" size="sm" class="ml-1 h-6 px-2 text-[11px]" href="#client-lighter">Change</Button>{/if}
                </Table.Cell>
              </Table.Row>
            {:else}
              <Table.Row><Table.Cell colspan={3} class="px-2 py-4 text-center text-muted-foreground">No lifts on this day.</Table.Cell></Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
      <p class="text-xs text-muted-foreground">What {first}'s phone shows for it now: your program, the week's type and any lighter block, together. It changes when {first} trains or you change the program.</p>
      <div class="flex flex-wrap gap-2">
        {#if next.weeks.length}<Button variant="outline" size="sm" aria-expanded={showWeeks} onclick={() => (showWeeks = !showWeeks)}>{showWeeks ? "Hide the weeks" : "See every week"}</Button>{/if}
        <Button variant="outline" size="sm" href="/messages?c={relationshipId}">Message {first}</Button>
      </div>
    </section>

    {#if showWeeks}
      <section class="flex min-w-0 flex-[1_1_320px] flex-col gap-2.5 rounded-[10px] border border-border bg-card px-[18px] py-4" transition:slide={{ duration: 180 }} aria-label="Every week, as {first} will get it">
        <h2 class="text-sm font-semibold">Every week, as {first} will get it</h2>
        {#each next.weeks as lift (lift.name)}
          <div class="overflow-x-auto">
            <Table.Root class="w-full border-collapse text-[13px]">
              <Table.Header><Table.Row class="text-xs text-muted-foreground"><Table.Head class="px-2 py-2 text-left font-medium">{lift.name}</Table.Head>{#each lift.cells as c (c.weekNumber)}<Table.Head class="px-2 py-2 text-right font-medium">Wk {c.weekNumber}</Table.Head>{/each}</Table.Row></Table.Header>
              <Table.Body>
                <Table.Row class="border-t border-border"><Table.Cell class="px-2 py-2 text-muted-foreground">Planned</Table.Cell>{#each lift.cells as c (c.weekNumber)}<Table.Cell class="whitespace-nowrap px-2 py-2 text-right tabular-nums">{c.planned}</Table.Cell>{/each}</Table.Row>
                <Table.Row class="border-t border-border"><Table.Cell class="px-2 py-2 text-muted-foreground">{first} gets</Table.Cell>{#each lift.cells as c (c.weekNumber)}<Table.Cell class="whitespace-nowrap px-2 py-2 text-right tabular-nums {c.gets === 'done' ? 'text-muted-foreground' : 'font-medium'}">{c.gets}{#if c.pct}<span class="ml-1 rounded-full bg-info/12 px-1.5 py-0.5 text-[11px] font-semibold text-info">{c.pct}%</span>{/if}</Table.Cell>{/each}</Table.Row>
              </Table.Body>
            </Table.Root>
          </div>
        {/each}
        <p class="text-xs text-muted-foreground">A lighter block shows on every week it touches, building back as it was set.</p>
      </section>
    {/if}
  </div>
{/if}
