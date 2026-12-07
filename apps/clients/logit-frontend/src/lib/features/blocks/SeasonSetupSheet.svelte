<!-- Plan a season (B34): aim at an event, a goal or a date; blocks in a row back from it. LogIt plans the
     parts, or a season planner plugin picked under "How the season is planned". -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import DateField from "$lib/components/ui/date-field";
  import { goto } from "$app/navigation";
  import { toast } from "svelte-sonner";
  import { eventsApi, type GroupEvent } from "@logit/core/api/eventsApi";
  import { goalsStore } from "$lib/features/goals/goalsStore";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight } from "@logit/core/domain/units";
  import { ChevronRight } from "lucide-svelte";
  import { PART_LABEL, seasonFromPlugin, seasonPlannerInput, type SeasonAim, type SeasonPart } from "@logit/core/domain/season";
  import { createSeason, seasonName, seasonParts, seasonStart, type PluginSeasonPlan } from "./seasons";
  import PlannersSheet from "./PlannersSheet.svelte";
  import { runPlanner, type PlannerOption } from "./planners";

  let { open = $bindable(false), event = null }: { open: boolean; event?: GroupEvent | null } = $props();

  let ev = $state<GroupEvent | null>(null);
  let pick = $state<string>("");
  let dateIso = $state<string | undefined>();
  let start = $state<{ fromMs: number; after?: string } | null>(null);
  let busy = $state(false);
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  $effect(() => {
    if (!open) return;
    void seasonStart().then((s) => (start = s));
    if (event) { ev = event; pick = "event"; }
    else void eventsApi.home().then((e) => { if (e && e.startsAtMs > now + 21 * 86_400_000) ev = e; }).catch(() => {});
  });

  const goals = $derived($goalsStore.goals.filter((g) => !g.deletedAtMs && g.target.type === "lift" && g.deadlineIso && Date.parse(g.deadlineIso) > now + 21 * 86_400_000));
  const aim = $derived.by((): { aim: SeasonAim; dateMs: number } | null => {
    if (pick === "event" && ev) return { aim: { kind: "event", eventId: ev.id, title: ev.title, group: ev.groupName }, dateMs: ev.startsAtMs };
    const g = goals.find((x) => `goal:${x.id}` === pick);
    if (g && g.target.type === "lift") return { aim: { kind: "goal", text: `${g.target.exerciseName} ${formatWeight(g.target.weightKg, $profile.weightUnit)} × ${g.target.reps}`, exercise: g.target.exerciseName, kg: g.target.weightKg }, dateMs: Date.parse(`${g.deadlineIso}T12:00:00`) };
    if (pick === "date" && dateIso) return { aim: { kind: "date" }, dateMs: Date.parse(`${dateIso}T12:00:00`) };
    return null;
  });
  const logitParts = $derived(aim && start ? seasonParts(start.fromMs, aim.dateMs) : null);
  const order: SeasonPart[] = ["build", "strength", "peak", "meet"];

  // A season planner plugin: its parts when they fit the season, else LogIt's (and it says so).
  let planner = $state<{ p: PlannerOption; prefs: Record<string, unknown> } | null>(null);
  let pickPlanner = $state(false);
  let byPlugin = $state<(PluginSeasonPlan & { reasoning?: string }) | null>(null);
  let pluginFailed = $state(false);
  $effect(() => {
    const pl = planner, a = aim, st = start, lp = logitParts;
    byPlugin = null; pluginFailed = false;
    if (!pl || !a || !st || !lp) return;
    const total = order.reduce((n, p) => n + lp[p], 0);
    void runPlanner(pl.p, "planSeason", seasonPlannerInput(total, a.aim, st.fromMs, a.dateMs), pl.prefs).then((out) => {
      const r = seasonFromPlugin(out, total);
      if (r) byPlugin = { ...r, plannedBy: pl.p.label }; else pluginFailed = true;
    });
  });
  const parts = $derived(byPlugin?.parts ?? logitParts);

  async function plan() {
    if (!aim || busy) return;
    busy = true;
    try {
      const id = await createSeason(aim.aim, aim.dateMs, seasonName(aim.aim, aim.dateMs), byPlugin);
      if (!id) { toast.error("A season needs an active split and 3 weeks or more"); return; }
      open = false;
      void goto(`/blocks/season/${id}`);
    } finally { busy = false; }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92svh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col"><Dialog.Title class="text-lg font-semibold">Plan a season</Dialog.Title><span class="text-[13px] text-muted-foreground">Blocks in a row, ending on the day that matters.</span></div>
    <span class="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Aim at</span>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label="Aim at">
      {#snippet option(id: string, title: string, sub: string)}
        <button type="button" role="radio" aria-checked={pick === id} class="flex items-start gap-3 rounded-xl border p-3 text-left {pick === id ? 'border-foreground' : 'border-border'}" onclick={() => (pick = id)}>
          <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 {pick === id ? 'border-primary' : 'border-input'}">{#if pick === id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{title}</b><span class="text-[13px] text-muted-foreground">{sub}</span></span>
        </button>
      {/snippet}
      {#if ev}{@render option("event", `${ev.title} · ${fmt(ev.startsAtMs)}`, `An event in ${ev.groupName}`)}{/if}
      {#each goals as g (g.id)}{#if g.target.type === "lift"}{@render option(`goal:${g.id}`, `${g.target.exerciseName} ${formatWeight(g.target.weightKg, $profile.weightUnit)} × ${g.target.reps}`, `A goal, by ${fmt(Date.parse(`${g.deadlineIso}T12:00:00`))}`)}{/if}{/each}
      {@render option("date", "A date", "Pick any day")}
      {#if pick === "date"}<DateField bind:value={dateIso} minIso={iso(now + 21 * 86_400_000)} aria-label="Season date" />{/if}
    </div>
    {#if parts && start && aim}
      <button type="button" class="flex items-center gap-3 text-left" onclick={() => (pickPlanner = true)}>
        <span class="flex flex-1 flex-col"><b class="text-[15px] font-semibold">How the season is planned</b><span class="text-[13px] text-muted-foreground">{planner ? `${planner.p.label} · plugin` : "Back from the date: Peak last, Strength before it"}</span></span>
        <span class="text-[13px] font-medium">Change</span><ChevronRight class="size-4 text-muted-foreground" />
      </button>
      <span class="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{order.reduce((n, p) => n + parts[p], 0)} weeks · {fmt(start.fromMs)} to {fmt(aim.dateMs)}</span>
      <div class="flex gap-1">
        {#each order.filter((p) => parts[p]) as p (p)}
          <span class="flex min-w-9 flex-col items-center rounded-lg bg-muted py-2 text-[12px]" style="flex: {parts[p]}"><b>{p === "meet" ? "M" : PART_LABEL[p]}</b>{#if p !== "meet"}<span class="text-muted-foreground">{parts[p]} wk</span>{/if}</span>
        {/each}
      </div>
      {#if byPlugin?.reasoning}<p class="text-[13px] text-muted-foreground">{byPlugin.reasoning}</p>{/if}
      {#if pluginFailed && planner}<p class="text-[13px] text-muted-foreground">{planner.p.label} couldn't fit this season, so this is LogIt's plan.</p>{/if}
      <p class="text-[13px] text-muted-foreground">{parts.build ? "Build and Strength end with a deload" : "Strength ends with a deload"}; Peak tapers into meet week. Each block can be changed once it's planned.</p>
      {#if start.after}<p class="text-[13px] text-muted-foreground">The block you're in now ends first; the season starts the Monday after.</p>{/if}
    {:else if aim && start}
      <p class="text-[13px] text-destructive">That's under 3 weeks after {start.after ? "your block ends" : "next Monday"}: too close for a season.</p>
    {/if}
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={!parts || busy} onclick={plan}>Plan the season</button>
  </Dialog.Content>
</Dialog.Root>

<PlannersSheet bind:open={pickPlanner} family="season-planner" current={planner?.p.id ?? "logit"} title="How the season is planned" text="How many weeks each block gets, back from the date. You can still change any block once it's planned."
  onpick={(p, prefs) => (planner = p.plugin ? { p, prefs } : null)} />
