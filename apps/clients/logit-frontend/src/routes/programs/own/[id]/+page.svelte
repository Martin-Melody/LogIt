<!-- One of your plans on the phone (canvas "One plan editor", boards Phone-Program, Phone-Day, Pro-PhoneWeeks): days in
     order or by weekday, the weeks as chips with + Week, and each day's exercises with that week's cell. Tap one
     to type it (CellSheet) or fill its weeks (FillSheet). Saved as you go and synced; Start runs it on Home. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import ExerciseSearchInput from "$lib/components/ExerciseSearchInput.svelte";
  import CellSheet from "$lib/features/plans/CellSheet.svelte";
  import FillSheet from "$lib/features/plans/FillSheet.svelte";
  import SuggestionSheet from "$lib/features/plans/SuggestionSheet.svelte";
  import { planApi, type PlanSuggestion } from "@logit/core/api/planApi";
  import { apiClient } from "@logit/core/api/client";
  import { deleteOwnPlan, getOwnPlan, saveOwnPlan } from "$lib/features/plans/ownPlans";
  import { getExerciseRepo } from "$lib/data/repoProvider";
  import type { OwnPlan } from "@logit/core/data/planRepo";
  import { addDay, addStrengthBlock, type ProgramBlock, type ProgramDay } from "@logit/core/domain/CoachProgram";
  import { applyTemplate, setLength, templateOf } from "@logit/core/domain/programBuilder";
  import { otherCell, tableCell, typeCell, typeOtherCell } from "@logit/core/domain/planTable";
  import { cellTextIn, cellWordsIn, readCell } from "@logit/core/domain/planCell";
  import { profile } from "$lib/stores/profile.store";
  import AfterLastSheet from "$lib/features/plans/AfterLastSheet.svelte";
  import StartPlanSheet from "$lib/features/plans/StartPlanSheet.svelte";
  import { activeSplit } from "$lib/stores/activeSplit.store";
  import { weekTypeOf, weekTypeLabel } from "@logit/core/domain/weekTypes";

  const id = $derived(page.params.id ?? "");
  let plan = $state<OwnPlan | null>(null);
  let loading = $state(true);
  let week = $state(1);
  onMount(() => {
    void getOwnPlan(id).then((p) => (plan = p)).finally(() => (loading = false));
    if (apiClient.isAuthenticated()) void planApi.waiting().then((s) => (suggestions = s.filter((x) => x.planId === id)), () => {});
  });

  // A coach's suggestions on this plan (board Pro-PhoneSuggest): nothing changes until you use one.
  let suggestions = $state<PlanSuggestion[]>([]);
  let suggestion = $state<PlanSuggestion | null>(null);
  let suggestionOpen = $state(false);
  /** A suggestion's cell (stored in kg) in this lifter's words and unit. */
  const suggestionWords = (text: string) => { const x = readCell(text); return x.ok ? cellWordsIn(x.sets, $profile.weightUnit).join(", ") : text; };
  const blockOf = (blockId: string) => (plan ? templateOf(plan).days.flatMap((d) => d.blocks).find((b) => b.id === blockId) : undefined);
  async function answer(s: PlanSuggestion, accept: boolean) {
    if (accept && plan) {
      const r = typeCell(plan, s.blockId, s.week, s.text);
      if (r.ok) await put(r.program as OwnPlan);
    }
    suggestions = suggestions.filter((x) => x.id !== s.id);
    void planApi.answer(s.id, accept).catch(() => {});
  }

  const byOrder = <T extends { orderIndex: number }>(xs: T[]) => [...xs].sort((a, b) => a.orderIndex - b.orderIndex);
  const weeks = $derived(plan ? [...plan.weeks].sort((a, b) => a.weekNumber - b.weekNumber) : []);
  const days = $derived(plan ? byOrder(templateOf(plan).days) : []);
  const dayName = (d: ProgramDay, i: number) => d.name?.trim() || `Day ${i + 1}`;
  const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  async function put(next: OwnPlan) { plan = next; plan = await saveOwnPlan(next); }
  function edit(fn: (p: OwnPlan, weekId: string) => OwnPlan) {
    if (!plan) return;
    const changed = fn(plan, templateOf(plan).id);
    void put(applyTemplate(changed, templateOf(changed)) as OwnPlan);
  }

  let afterOpen = $state(false);
  // The cell being typed, and Fill the weeks for its row.
  let cell = $state<{ block: ProgramBlock; week: number } | null>(null);
  let cellOpen = $state(false);
  let fill = $state<ProgramBlock | null>(null);
  let fillOpen = $state(false);
  function saveCell(text: string): string | null {
    if (!plan || !cell) return null;
    const r = cell.block.type === "cardio" || cell.block.type === "mobility" ? typeOtherCell(plan, cell.block.id, cell.week, text) : typeCell(plan, cell.block.id, cell.week, text, $profile.weightUnit);
    if (!r.ok) return r.error;
    void put(r.program as OwnPlan);
    return null;
  }

  // Adding an exercise to a day.
  let adding = $state<string | null>(null);
  async function addExercise(dayId: string, sel: { name: string; exerciseId?: string }) {
    adding = null;
    const exerciseId = sel.exerciseId ?? (await getExerciseRepo().create(sel.name)).id;
    edit((p, w) => {
      let next = addStrengthBlock(p, w, dayId, { exerciseName: sel.name, exerciseId });
      const bid = templateOf(next).days.find((d) => d.id === dayId)!.blocks.at(-1)!.id;
      const r = typeCell(next, bid, 1, "3x8");
      if (r.ok) next = r.program;
      return next as OwnPlan;
    });
  }
  const started = $derived(plan?.clientStartedAtMs != null);
  // The first day is picked (call A, board A4).
  let picking = $state(false);
</script>

<div class="flex min-h-dvh flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/splits")} />
    <div class="flex min-w-0 flex-1 flex-col">
      <h1 class="page-title truncate">{plan?.name ?? "Plan"}</h1>
      {#if plan}<span class="text-xs text-muted-foreground">{started ? (plan.clientStartedAtMs! > Date.now() ? `Starts ${new Date(plan.clientStartedAtMs!).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}` : "Running on Home") : "Not started"} · {weeks.length} {weeks.length === 1 ? "week" : "weeks"}</span>{/if}
    </div>
  </PageHeader>

  {#if loading}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if !plan}
    <p class="px-4 py-6 text-sm text-muted-foreground">This plan isn't here any more.</p>
  {:else}
    <div class="flex flex-col gap-3 px-3 pt-3">
      <div role="group" aria-label="Days" class="grid h-11 grid-cols-2 rounded-[10px] bg-muted p-[3px]">
        {#each [["in-order", "In order"], ["weekdays", "By weekday"]] as [v, l] (v)}
          <button type="button" aria-pressed={(plan.schedule ?? "weekdays") === v} class="rounded-lg text-sm font-medium {(plan.schedule ?? 'weekdays') === v ? 'bg-background shadow-sm' : 'text-muted-foreground'}" onclick={() => void put({ ...plan!, schedule: v as "in-order" | "weekdays" })}>{l}</button>
        {/each}
      </div>
      <div>
        <div class="mb-1.5 flex items-center justify-between">
          <span class="text-[11px] font-medium tracking-wide text-muted-foreground">WEEKS · {weeks.length}{plan.repeats ? (plan.afterLast?.times ? `, ${plan.afterLast.times} TIMES ROUND` : ", THEN REPEAT") : ""}</span>
          <button type="button" class="h-10 px-2 text-[13px] font-medium" onclick={() => edit((p) => setLength(p, p.weeks.length + 1) as OwnPlan)}>+ Week</button>
        </div>
        <div role="group" aria-label="Week" class="flex gap-1.5 overflow-x-auto pb-1">
          {#each weeks as w (w.id)}
            {@const wt = weekTypeOf(w)}
            <button type="button" aria-pressed={week === w.weekNumber} class="h-11 shrink-0 rounded-full border px-4 text-[13px] font-medium {week === w.weekNumber ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'}" onclick={() => (week = w.weekNumber)}>{w.weekNumber === 1 ? "Week 1" : w.weekNumber}{wt ? ` · ${weekTypeLabel(wt)}` : ""}</button>
          {/each}
          <button type="button" class="h-11 shrink-0 rounded-full border border-border px-4 text-[13px] font-medium text-muted-foreground" onclick={() => (afterOpen = true)}>↻ After week {weeks.length}</button>
        </div>
      </div>
      {#each suggestions as s (s.id)}
        {@const b = blockOf(s.blockId)}
        <button type="button" class="flex items-center gap-2.5 rounded-[10px] border border-info/40 bg-info/5 px-3 py-2.5 text-left" onclick={() => { suggestion = s; suggestionOpen = true; }}>
          <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground" aria-hidden="true">{s.coachName.slice(0, 1)}</span>
          <span class="flex min-w-0 flex-1 flex-col"><span class="text-sm font-medium">{s.coachName.split(" ")[0]} suggests a change</span><span class="truncate text-xs text-muted-foreground">{b?.type === "strength" ? b.exerciseName : "An exercise"} · week {s.week}: {suggestionWords(s.text)}</span></span>
        </button>
      {/each}
      <div class="flex gap-2">
        {#if started}
          <button type="button" class="h-11 flex-1 rounded-lg border border-border text-sm font-medium" onclick={() => { const { clientStartedAtMs: _c, ...rest } = plan!; void put(rest as OwnPlan); }}>Stop</button>
        {:else}
          <button type="button" class="h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground" onclick={() => (picking = true)}>Start</button>
        {/if}
        <button type="button" class="h-11 rounded-lg border border-border px-4 text-sm font-medium text-destructive" onclick={() => void deleteOwnPlan(plan!).then(() => goto("/splits"))}>Delete</button>
      </div>
    </div>

    {#each days as d, di (d.id)}
      <section class="mt-4">
        <div class="flex items-center gap-2 border-y border-border bg-muted/40 px-3 py-2">
          <h2 class="flex-1 text-[15px] font-semibold">{dayName(d, di)}</h2>
          <span class="text-[13px] text-muted-foreground">{plan.schedule === "in-order" ? `${di + 1}` : d.weekday != null ? WEEKDAY[d.weekday] : "Any day"}</span>
        </div>
        {#each byOrder(d.blocks) as b (b.id)}
          {@const c = b.type === "strength" ? tableCell(plan, b.id, week) : null}
          {@const oc = b.type === "cardio" || b.type === "mobility" ? otherCell(plan, b.id, week) : null}
          <button type="button" class="flex w-full items-start gap-2 border-b border-border px-3 py-3 text-left" disabled={!c && !oc} onclick={() => { if (c || oc) { cell = { block: b, week }; cellOpen = true; } }}>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="text-[15px] font-semibold">{b.type === "strength" ? b.exerciseName : b.type === "cardio" ? b.activityName : b.type === "mobility" ? b.drillName : b.type === "plugin" ? b.name : "Circuit"}</span>
              {#if oc}
                <span class="mt-0.5 text-[14px] font-semibold {oc.none ? 'font-normal text-muted-foreground' : oc.typed ? 'text-foreground' : 'text-info'}">{oc.words.join(" · ")}{#if oc.typed && !oc.none && week > 1}<span class="ml-1 text-[11px] font-normal text-muted-foreground" aria-label="typed">✎</span>{/if}</span>
              {/if}
              {#if c}
                <span class="mt-0.5 text-[14px] font-semibold tabular-nums {c.none ? 'font-normal text-muted-foreground' : c.typed ? 'text-foreground' : 'text-info'}">{c.none ? "—" : cellWordsIn(c.sets, $profile.weightUnit).join(", ")}{#if c.typed && !c.none && week > 1}<span class="ml-1 text-[11px] font-normal text-muted-foreground" aria-label="typed">✎</span>{/if}</span>
              {/if}
            </span>
          </button>
        {/each}
        {#if adding === d.id}
          <div class="border-b border-border bg-muted/30 px-3 py-2">
            <ExerciseSearchInput placeholder="Search or add exercise…" autofocus={true} onConfirm={(sel) => void addExercise(d.id, sel)} />
            <button type="button" class="mt-1 h-8 px-1 text-xs text-muted-foreground" onclick={() => (adding = null)}>Cancel</button>
          </div>
        {:else}
          <div class="px-3 py-2"><button type="button" class="h-11 w-full rounded-lg border border-dashed border-input text-sm font-medium text-muted-foreground" onclick={() => (adding = d.id)}>+ Add an exercise</button></div>
        {/if}
      </section>
    {/each}
    <div class="px-3 pt-2"><button type="button" class="h-11 w-full rounded-lg border border-dashed border-input text-sm font-medium text-muted-foreground" onclick={() => edit((p, w) => addDay(p, w, `Day ${templateOf(p).days.length + 1}`) as OwnPlan)}>+ Add a day</button></div>
    <p class="px-3 pt-3 text-xs leading-relaxed text-muted-foreground"><span class="font-semibold text-info">Blue</span> follows week 1 or its rule; black ✎ was typed into that week. Type like 3x8-12, 3x5+ @75%, 5@65%, 5+@85%.</p>
  {/if}
</div>

{#if cell && plan}
  {@const t = tableCell(plan, cell.block.id, cell.week)}
  {@const ot = cell.block.type === "cardio" || cell.block.type === "mobility" ? otherCell(plan, cell.block.id, cell.week) : null}
  <CellSheet open={cellOpen} onOpenChange={(v) => (cellOpen = v)} title="{cell.block.type === 'strength' ? cell.block.exerciseName : cell.block.type === 'cardio' ? cell.block.activityName : cell.block.type === 'mobility' ? cell.block.drillName : ''} · week {cell.week}"
    kind={cell.block.type === "cardio" ? "cardio" : cell.block.type === "mobility" ? "drill" : "strength"}
    subtitle={cell.week === 1 ? "Week 1: the other weeks follow it" : "This week only"} text={ot ? (ot.none ? "—" : ot.text) : t?.none ? "—" : t ? cellTextIn(t.sets, $profile.weightUnit) : ""} onsave={saveCell}
    onfill={weeks.length > 1 ? () => { fill = cell!.block; fillOpen = true; } : undefined} />
{/if}
{#if fill && plan}
  <FillSheet open={fillOpen} onOpenChange={(v) => (fillOpen = v)} program={plan} blockId={fill.id} name={fill.type === "strength" ? fill.exerciseName : ""} onfill={(p) => void put(p as OwnPlan)} />
{/if}
{#if plan}<StartPlanSheet open={picking} onOpenChange={(v) => (picking = v)} name={plan.name} weekdays={plan.schedule === "in-order" ? [] : days.filter((d) => !d.rest && d.weekday != null).map((d) => d.weekday!)}
  keepsSplit={!!$activeSplit} onstart={(ms) => void put({ ...plan!, startMode: "manual", clientStartedAtMs: ms })} />{/if}
{#if plan}<AfterLastSheet open={afterOpen} onOpenChange={(v) => (afterOpen = v)} program={plan} onsave={(next) => void put({ ...plan!, repeats: next.repeats, afterLast: next.afterLast })} />{/if}
{#if suggestion && plan}
  {@const b = blockOf(suggestion.blockId)}
  {@const now = b ? tableCell(plan, b.id, suggestion.week) : null}
  <SuggestionSheet open={suggestionOpen} onOpenChange={(v) => (suggestionOpen = v)} {suggestion} exercise={b?.type === "strength" ? b.exerciseName : "An exercise"}
    yours={now?.none ? "—" : now ? cellWordsIn(now.sets, $profile.weightUnit).join(", ") : ""} theirs={suggestionWords(suggestion!.text)} onanswer={(a) => void answer(suggestion!, a)} />
{/if}
