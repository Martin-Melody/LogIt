<!-- A client's own plans on the coach's Training tab (canvas "One plan editor", board Pro-CoachSide), in the same table.
     What the coach can do is the client's choice: see them, see and suggest (the default), or change them. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { toast } from "$lib/components/ui/sonner";
  import PlanTable from "$lib/features/plans/PlanTable.svelte";
  import SuggestDialog from "$lib/features/plans/SuggestDialog.svelte";
  import { loadPlans } from "$lib/features/plans/plans";
  import { planApi } from "@logit/core/api/planApi";
  import type { PlanAccess } from "@logit/core/api/coachApi";
  import type { OwnPlan } from "@logit/core/data/planRepo";
  import { applyTemplate, templateOf } from "@logit/core/domain/programBuilder";
  import { cellText, readCell, setsToKg } from "@logit/core/domain/planCell";
  import { weightUnit } from "$lib/weightUnit.svelte";

  let { clientId, name, access = "suggest" }: { clientId: string; name: string; access?: PlanAccess } = $props();
  const first = $derived(name.split(" ")[0] || name);
  let plans = $state<OwnPlan[]>([]);
  let picked = $state<string | null>(null);
  let loaded = $state(false);
  onMount(() => {
    if (access === "none") { loaded = true; return; }
    void loadPlans(clientId).then((p) => { plans = p.filter((x) => !x.archived); picked = plans.find((x) => x.clientStartedAtMs != null)?.id ?? plans[0]?.id ?? null; }, () => {}).finally(() => (loaded = true));
  });
  const plan = $derived(plans.find((p) => p.id === picked) ?? null);

  let timer: ReturnType<typeof setTimeout> | null = null;
  function edit(fn: (p: OwnPlan) => OwnPlan) {
    if (!plan || access !== "change") return;
    const changed = fn(plan);
    const next = applyTemplate(changed, templateOf(changed)) as OwnPlan;
    plans = plans.map((p) => (p.id === next.id ? next : p));
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void planApi.saveClientPlan(clientId, next).catch(() => toast.error(`Couldn't save ${first}'s plan`)), 700);
  }

  let suggestOpen = $state(false);
  let target = $state<{ blockId: string; week: number; name: string; text: string } | null>(null);
  async function send(text: string, note: string) {
    if (!plan || !target) return;
    // Sent in kg so the client reads it in their own unit, whatever the coach's.
    const read = readCell(text);
    const kgText = read.ok ? cellText(setsToKg(read.sets, weightUnit())) : text;
    await planApi.suggest(clientId, { planId: plan.id, blockId: target.blockId, week: target.week, text: kgText, ...(note ? { note } : {}) });
    toast.message(`Sent to ${first}`);
  }
  const accessText: Record<PlanAccess, string> = {
    none: "doesn't share their own plans with you",
    see: "lets you see their own plans",
    suggest: "lets you see their own plans and suggest changes: right-click a cell",
    change: "lets you change their own plans. Your changes are saved to theirs straight away.",
  };
</script>

{#if access !== "none" && loaded && plans.length}
  <section class="mb-4 flex flex-col gap-3 rounded-[10px] border border-border bg-card px-[18px] py-4">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 class="text-sm font-semibold">{first}'s own plans</h2>
      <span class="text-xs text-muted-foreground">{first} {accessText[access]}</span>
    </div>
    {#if plans.length > 1}
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Plans">
        {#each plans as p (p.id)}
          <button type="button" aria-pressed={p.id === picked} class="h-8 rounded-full border px-3 text-[13px] {p.id === picked ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'}" onclick={() => (picked = p.id)}>{p.name}{p.clientStartedAtMs != null ? " · running" : ""}</button>
        {/each}
      </div>
    {/if}
    {#if plan}
      <PlanTable program={plan} mode="copy" {clientId} edit={(fn) => edit((p) => fn(p) as OwnPlan)} readonly={access !== "change"}
        onsuggest={access === "suggest" ? (t) => { target = t; suggestOpen = true; } : undefined} />
    {/if}
  </section>
{/if}

{#if target}
  <SuggestDialog bind:open={suggestOpen} clientName={name} name={target.name} week={target.week} now={target.text} onsend={send} />
{/if}
