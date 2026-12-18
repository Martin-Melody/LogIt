<script lang="ts">
  import { blockLine } from "@logit/core/domain/CoachProgram";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { Dumbbell, Activity } from "lucide-svelte";

  import { Button } from "$lib/components/ui/button";

  import type { ProgramDay, ProgramStrength } from "@logit/core/domain/CoachProgram";
  import { getBuiltinProgram, isBuiltinProgramId } from "@logit/core/domain/builtinPrograms";
  import { getCoachProgramRepo } from "$lib/data/repoProvider";
  import { currentSession } from "$lib/stores/currentSession.store";
  import { get } from "svelte/store";
  import { toast } from "svelte-sonner";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { keepProgramAsPlan } from "$lib/features/coaching/keepProgram";
  import BlockWeekTiles from "$lib/features/blocks/BlockWeekTiles.svelte";
  import { saveBlock } from "$lib/features/blocks/blocksStore";
  import { mondayOf, newMesocycle, templateWeeks } from "@logit/core/domain/mesocycle";

  const props = $props<{ params: { id: string } }>();
  const programId = $derived(props.params.id);
  const program = $derived(getBuiltinProgram(programId));

  const ui = $state({ starting: false, error: null as string | null });
  let openDayId = $state<string | null>(null);
  let isActive = $state(false);

  $effect(() => {
    void getCoachProgramRepo()
      .getActiveProgramId()
      .then((id) => { isActive = id === programId; });
  });

  function sortByOrder<T extends { orderIndex: number }>(a: T[]): T[] {
    return [...a].sort((x, y) => x.orderIndex - y.orderIndex);
  }

  function setSummary(block: ProgramStrength): string {
    const first = block.sets[0];
    if (!first) return "";
    const reps =
      first.reps != null
        ? String(first.reps)
        : first.repsMin != null
          ? `${first.repsMin}-${first.repsMax ?? ""}`
          : "—";
    return `${block.sets.length} × ${reps}`;
  }

  async function startDay(day: ProgramDay) {
    if (ui.starting) return;
    ui.starting = true;
    ui.error = null;
    try {
      // Matches Quick Start: an in-progress workout takes precedence over starting a new one.
      if ($currentSession !== null) {
        await goto("/session/current");
        return;
      }
      if (isBuiltinProgramId(programId)) {
        await getCoachProgramRepo().setActiveProgramId(programId);
        isActive = true;
      }
      await currentSession.startFromProgramDay(day, program ? { id: program.id, name: program.name } : undefined);
      await goto("/session/current");
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Failed to start workout";
    } finally {
      ui.starting = false;
    }
  }

  // B13: a built-in program run as a block: copied into your splits (so you can change it), weeks around it.
  async function startAsBlock() {
    if (!program || ui.starting) return;
    ui.starting = true;
    try {
      const name = await keepProgramAsPlan(program, 1);
      const split = get(activeSplit);
      if (!split) throw new Error("Couldn't copy the program into your splits");
      await saveBlock(newMesocycle({ plan: { kind: "split", splitId: split.id }, nowMs: Date.now(), startAtMs: mondayOf(Date.now()) }));
      toast.success(`${name} is your plan, as a 5-week block`, { description: KEPT_NOTE });
      await goto(`/splits/${split.id}`);
    } catch (e) {
      ui.error = e instanceof Error ? e.message : "Couldn't start it as a block";
    } finally {
      ui.starting = false;
    }
  }

  const KEPT_NOTE = "Your previous plan is kept in Splits. Your history is untouched.";
  async function justFollow() {
    if (!program) return;
    await getCoachProgramRepo().setActiveProgramId(programId);
    isActive = true;
    toast.success(`Following ${program.name}`, { description: KEPT_NOTE });
  }

  async function stopFollowing() {
    await getCoachProgramRepo().setActiveProgramId(null);
    isActive = false;
  }
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/programs/browse")} />
    <div class="min-w-0 flex-1">
      <p class="text-base font-semibold truncate">{program?.name ?? "Program"}</p>
      <p class="text-xs text-muted-foreground">Guided program · pick any day to start</p>
    </div>
    {#if isActive}
      <Button size="sm" variant="ghost" class="shrink-0 text-xs text-muted-foreground" onclick={() => void stopFollowing()}>
        Stop following
      </Button>
    {/if}
  </PageHeader>

  {#if ui.error}
    <p class="px-3 py-2 text-sm text-destructive">{ui.error}</p>
  {/if}

  {#if !program}
    <p class="px-3 py-4 text-sm text-muted-foreground">Program not found.</p>
  {:else}
    {#if program.description}
      <p class="px-3 py-2 text-sm text-muted-foreground border-b border-border">{program.description}</p>
    {/if}

    {#if !isActive}
      <section class="mx-3 my-3 flex flex-col gap-3 rounded-xl border border-border bg-card p-3" aria-label="Run it as a block">
        <div class="flex flex-col gap-0.5"><b class="text-[15px] font-semibold">Run it as a block</b><span class="text-[13px] text-muted-foreground">5 weeks: 4 to build, then a deload. It's copied into your splits, so you can change it.</span></div>
        <BlockWeekTiles weeks={templateWeeks("build-deload", 5)} />
        <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={ui.starting} onclick={() => void startAsBlock()}>Start as a block</button>
        <button type="button" class="h-12 rounded-xl border border-border text-sm font-medium" onclick={() => void justFollow()}>Just follow it</button>
      </section>
    {/if}
    <ul class="divide-y divide-border">
      {#each sortByOrder(program.weeks[0]?.days ?? []) as day, i (day.id)}
        <li class="px-3 py-2.5">
          <button
            type="button"
            class="w-full flex items-center gap-3 text-left"
            onclick={() => (openDayId = openDayId === day.id ? null : day.id)}
          >
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium">{day.name ?? `Day ${i + 1}`}</p>
            </div>
            <span class="text-muted-foreground text-sm shrink-0">{openDayId === day.id ? "▾" : "▸"}</span>
          </button>

          {#if openDayId === day.id}
            <div class="mt-2 flex flex-col gap-1">
              {#each sortByOrder(day.blocks) as block (block.id)}
                <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {#if block.type === "strength"}
                    <Dumbbell class="h-3 w-3 shrink-0" />
                    <span class="truncate">{block.exerciseName}{block.sets.length ? ` · ${setSummary(block)}` : ""}</span>
                  {:else}
                    <Activity class="h-3 w-3 shrink-0" />
                    <span class="truncate">{blockLine(block)}</span>
                  {/if}
                </p>
              {/each}
            </div>
            <Button
              size="sm"
              variant="outline"
              class="mt-2"
              disabled={ui.starting || day.blocks.length === 0}
              onclick={() => void startDay(day)}
            >
              Start this day
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
