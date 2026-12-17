<!-- Your plans (docs/plan-editor.md; canvas "One plan editor", boards Pro-Plan, Pro-Block, Pro-Template): a lifter's
     own plans with weeks or per-set cells, edited in the same table coaches use. Started, a plan runs on the phone's
     Home like a coach's program (a coach's still leads). Saved as you go. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { BUILTIN_CARDIO } from "@logit/core/domain/cardioActivity";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Button } from "$lib/components/ui/button";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import { toast } from "$lib/components/ui/sonner";
  import PlanTabs from "$lib/features/plan/PlanTabs.svelte";
  import PlanTable from "$lib/features/plans/PlanTable.svelte";
  import PasteSheetDialog from "$lib/features/plans/PasteSheetDialog.svelte";
  import AfterLastDialog, { afterLastText } from "$lib/features/plans/AfterLastDialog.svelte";
  import StartPlanDialog from "$lib/features/plans/StartPlanDialog.svelte";
  import AddToDayDialog, { type AddPick } from "$lib/features/coaching/programs/AddToDayDialog.svelte";
  import { loadPlans, savePlan } from "$lib/features/plans/plans";
  import { loadExerciseIndex, type ExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import type { OwnPlan } from "@logit/core/data/planRepo";
  import { addCardioBlock, addDay, addStrengthBlock, createCoachProgram, updateDay, type ProgramDay } from "@logit/core/domain/CoachProgram";
  import { applyTemplate, setLength, templateOf } from "@logit/core/domain/programBuilder";
  import { typeCell } from "@logit/core/domain/planTable";
  import { addSheet } from "@logit/core/domain/planSheet";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { BUILTIN_MOBILITY_DRILLS } from "@logit/core/domain/mobilityDrill";

  let plans = $state<OwnPlan[]>([]);
  let loading = $state(true);
  let index = $state<ExerciseIndex | null>(null);
  const selectedId = $derived(page.url.searchParams.get("id"));
  const plan = $derived(plans.find((p) => p.id === selectedId) ?? null);
  const live = $derived(plans.filter((p) => !p.deletedAtMs && !p.archived));

  onMount(() => {
    void loadPlans().then((p) => (plans = p), () => toast.error("Couldn't load your plans")).finally(() => (loading = false));
    void loadExerciseIndex([]).then((i) => (index = i), () => {});
  });

  // Saved as you go: the last change after a short pause.
  let timer: ReturnType<typeof setTimeout> | null = null;
  let status = $state<"saved" | "saving" | "error">("saved");
  let afterOpen = $state(false);
  function put(next: OwnPlan, now = false) {
    plans = plans.map((p) => (p.id === next.id ? next : p));
    status = "saving";
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void savePlan(next).then((s) => { plans = plans.map((p) => (p.id === s.id ? s : p)); status = "saved"; }, () => (status = "error")), now ? 0 : 600);
  }
  /** A change to the plan; the template week's changes reach every week, as in the coach's builder. */
  function edit(fn: (p: OwnPlan, weekId: string) => OwnPlan) {
    if (!plan) return;
    const changed = fn(plan, templateOf(plan).id);
    put(applyTemplate(changed, templateOf(changed)) as OwnPlan);
  }

  async function newPlan() {
    let p = createCoachProgram("New plan");
    p = addDay(p, p.weeks[0]!.id, "Day 1");
    p = setLength(p, 4);
    const own: OwnPlan = { ...p, schedule: "in-order", startMode: "manual" };
    plans = [...plans, own];
    put(own, true);
    await goto(`/plan/plans?id=${own.id}`, { noScroll: true });
  }
  const started = (p: OwnPlan) => p.clientStartedAtMs != null;
  // The first day is picked (round 30 call A, board A4).
  let startOpen = $state(false);
  function start(p: OwnPlan, startMs: number) {
    put({ ...p, startMode: "manual", clientStartedAtMs: startMs }, true);
    toast.message(`${p.name} starts ${startMs <= Date.now() ? "today" : new Date(startMs).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })} on your phone`);
  }
  function stop(p: OwnPlan) {
    const { clientStartedAtMs: _c, ...rest } = p;
    put(rest as OwnPlan, true);
  }
  function remove(p: OwnPlan) {
    put({ ...p, deletedAtMs: Date.now() }, true);
    void goto("/plan/plans", { noScroll: true });
  }

  // Adding to a day: the add dialog the coach's builder uses.
  let addOpen = $state(false);
  let addDayId = $state<string | null>(null);
  let pasteOpen = $state(false);
  const ACTIVITIES = BUILTIN_CARDIO.map((a) => a.name);
  const searchExercises = (q: string) => (index?.search(q, 8) ?? []).map((e) => ({ name: e.name, detail: e.primaryMuscles.slice(0, 2).join(", ") || undefined }));
  const searchActivities = (q: string) => { const s = q.trim().toLowerCase(); return s ? ACTIVITIES.filter((a) => a.toLowerCase().includes(s)).map((name) => ({ name })) : []; };
  const searchDrills = (q: string) => { const s = q.trim().toLowerCase(); return s ? BUILTIN_MOBILITY_DRILLS.filter((d) => d.name.toLowerCase().includes(s)).slice(0, 8).map((d) => ({ name: d.name, detail: d.area })) : []; };
  function addPicks(picks: AddPick[]) {
    const d = addDayId;
    if (!d) return;
    edit((p, w) => {
      let next = p;
      for (const pk of picks) {
        if (pk.kind === "cardio") { next = addCardioBlock(next, w, d, pk.name); continue; }
        if (pk.kind !== "strength") continue;
        next = addStrengthBlock(next, w, d, { exerciseName: pk.name, exerciseId: index?.get(pk.name)?.id });
        const id = templateOf(next).days.find((x) => x.id === d)!.blocks.at(-1)!.id;
        const r = typeCell(next, id, 1, "3x8");
        if (r.ok) next = r.program as OwnPlan;
      }
      return next as OwnPlan;
    });
  }
  const dayName = (d: ProgramDay | undefined) => d?.name ?? "this day";
</script>

<svelte:head><title>Your plans · LogIt</title></svelte:head>

<div class="flex flex-col gap-5">
  <div class="flex flex-wrap items-center gap-3">
    <h1 class="text-[26px] font-bold tracking-tight">Plan</h1>
    <PlanTabs current="plans" />
    <span class="flex-1"></span>
    <Button onclick={() => void newPlan()}>+ New plan</Button>
  </div>

  {#if loading}
    <Skeleton class="h-64 w-full rounded-[10px]" />
  {:else}
    <div class="flex flex-wrap items-start gap-4">
      <nav aria-label="Your plans" class="flex w-full flex-col gap-1 rounded-[10px] border border-border bg-card p-1.5 sm:w-60">
        {#each live as p (p.id)}
          <a href="/plan/plans?id={p.id}" aria-current={p.id === selectedId ? "page" : undefined} class="flex flex-col rounded-lg px-3 py-2 {p.id === selectedId ? 'bg-muted ring-1 ring-border' : 'hover:bg-muted/50'}">
            <span class="flex items-center gap-2 text-sm font-semibold">{p.name}{#if started(p)}<span class="rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success">Running</span>{/if}</span>
            <span class="text-xs text-muted-foreground">{p.weeks.length} {p.weeks.length === 1 ? "week" : "weeks"} · {templateOf(p).days.length} {templateOf(p).days.length === 1 ? "day" : "days"}</span>
          </a>
        {:else}
          <p class="px-3 py-3 text-[13px] text-muted-foreground">No plans yet. Start one, or make a ready-made program yours from <a href="/plan/programs" class="text-primary hover:underline">Programs</a>.</p>
        {/each}
      </nav>

      <section class="flex min-w-0 flex-[999_1_640px] flex-col gap-4 rounded-[10px] border border-border bg-card px-[22px] py-5">
        {#if plan}
          <div class="flex flex-wrap items-center gap-3">
            <input class="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-[17px] font-semibold" aria-label="Plan name" value={plan.name} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) put({ ...plan!, name: v }); }} />
            <span class="text-xs text-muted-foreground" role="status">{status === "saving" ? "Saving…" : status === "error" ? "Couldn't save" : "Saved"}</span>
            <Button variant="outline" size="sm" onclick={() => (pasteOpen = true)}>Paste from a sheet</Button>
            {#if started(plan)}<Button variant="outline" size="sm" onclick={() => stop(plan!)}>Stop</Button>{:else}<Button size="sm" onclick={() => (startOpen = true)}>Start</Button>{/if}
            <Button variant="ghost" size="sm" class="text-destructive" onclick={() => remove(plan!)}>Delete</Button>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-[13px]">
            <span class="text-muted-foreground">Days</span>
            <ToggleGroup.Root type="single" variant="outline" spacing={2} value={plan.schedule ?? "weekdays"} aria-label="Days"
              onValueChange={(v) => { if (v === "weekdays" || v === "in-order") put({ ...plan!, schedule: v }); }}>
              {#each [["weekdays", "On weekdays"], ["in-order", "In order"]] as [v, l] (v)}
                <ToggleGroup.Item value={v} class="h-7 rounded-full px-3 text-[13px] data-[state=on]:border-primary! data-[state=on]:bg-primary! data-[state=on]:text-primary-foreground!">{l}</ToggleGroup.Item>
              {/each}
            </ToggleGroup.Root>
            <span class="ml-2 text-muted-foreground">After week {plan.weeks.length}</span>
            <Button variant="outline" size="sm" onclick={() => (afterOpen = true)}>{afterLastText(plan).replace("they stop", "I stop")}</Button>
            <span class="ml-2 text-muted-foreground">{started(plan) ? (plan.clientStartedAtMs! > Date.now() ? "Starts on your phone " : "Running on your phone since ") + new Date(plan.clientStartedAtMs!).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "Start it and your phone's Home runs it"}</span>
          </div>
          <PlanTable program={plan} mode="own" edit={(fn) => edit((p) => fn(p) as OwnPlan)}
            onadd={(id) => { addDayId = id; addOpen = true; }}
            onaddday={() => edit((p, w) => addDay(p, w, `Day ${templateOf(p).days.length + 1}`) as OwnPlan)}
            onweekday={(id, wd) => edit((p, w) => updateDay(p, w, id, { weekday: wd ?? undefined }) as OwnPlan)}
            onrename={(id, name) => edit((p, w) => updateDay(p, w, id, { name: name || undefined }) as OwnPlan)} />
        {:else}
          <p class="py-10 text-center text-[13px] text-muted-foreground">Pick a plan, or start a new one.</p>
        {/if}
      </section>
    </div>
  {/if}
</div>

<AddToDayDialog bind:open={addOpen} dayName={dayName(plan ? templateOf(plan).days.find((d) => d.id === addDayId) : undefined)} {searchExercises} {searchActivities} {searchDrills} onadd={addPicks} range={null} onplugin={() => {}} />
{#if plan}<StartPlanDialog bind:open={startOpen} name={plan.name} onstart={(ms) => start(plan!, ms)} />{/if}
{#if plan}<AfterLastDialog bind:open={afterOpen} program={plan} who="I" onsave={(next) => put({ ...plan!, repeats: next.repeats, afterLast: next.afterLast })} />{/if}
<PasteSheetDialog bind:open={pasteOpen} search={(q) => (index?.search(q, 6) ?? []).map((e) => ({ name: e.name, ...(e.id ? { id: e.id } : {}) }))}
  onadd={(sheet, match) => { if (plan) put(addSheet(plan, sheet, match, weightUnit()) as OwnPlan); }} />
