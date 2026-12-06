<!-- How the weeks are planned (B28): LogIt's planners and installed planner plugins; pick one. A plugin's
     settings (B29) open from its row. "Plan one week your own way" goes to the week sheet (B5, B23). The same
     sheet picks a week planner (Settings › Sets) and a season planner (Plan a season). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";
  import { goto } from "$app/navigation";
  import { ChevronRight } from "lucide-svelte";
  import { listPlanners, type PlannerFamily, type PlannerOption } from "./planners";
  import PlannerSettingsSheet from "./PlannerSettingsSheet.svelte";

  let { open = $bindable(false), current, blockName = "", family = "block-planner", title, text, onpick, onownweek }: {
    open: boolean;
    current: string;
    blockName?: string;
    family?: PlannerFamily;
    title?: string;
    text?: string;
    onpick: (p: PlannerOption, prefs: Record<string, unknown>) => void;
    onownweek?: () => void;
  } = $props();

  let lists = $state<{ logit: PlannerOption[]; plugins: PlannerOption[] }>({ logit: [], plugins: [] });
  let settings = $state<PlannerOption | null>(null);
  $effect(() => { if (open) void listPlanners(family).then((l) => (lists = l)); });
  function pick(p: PlannerOption) { onpick(p, p.defaults ?? {}); open = false; }
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="max-h-[92dvh] gap-3 overflow-y-auto bg-card px-4" aria-describedby={undefined}>
    <div class="flex flex-col gap-0.5"><Dialog.Title class="text-lg font-semibold">{title ?? `How ${blockName}'s weeks are planned`}</Dialog.Title><span class="text-[13px] text-muted-foreground">{text ?? "The planner fills your block's weeks. You can still change any week by hand."}</span></div>
    {#if onownweek}
      <button type="button" class="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left" onclick={() => { open = false; onownweek!(); }}>
        <span class="flex flex-1 flex-col"><b class="text-[14px] font-semibold">Plan one week your own way…</b><span class="text-[13px] text-muted-foreground">Heavy singles, a test week: pick the week, then set it up</span></span><ChevronRight class="size-4 text-muted-foreground" />
      </button>
    {/if}
    <span class="pt-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">LogIt</span>
    <div class="flex flex-col" role="radiogroup" aria-label="LogIt's planners">
      {#each lists.logit as p (p.id)}
        <button type="button" role="radio" aria-checked={current === p.id} class="flex min-h-14 items-center gap-3 border-t border-border py-2 text-left first:border-t-0" onclick={() => pick(p)}>
          <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {current === p.id ? 'border-primary' : 'border-input'}">{#if current === p.id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><b class="text-[15px] font-semibold">{p.label}</b><span class="text-[13px] text-muted-foreground">{p.text}</span></span>
        </button>
      {/each}
    </div>
    <span class="pt-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">From plugins</span>
    {#if lists.plugins.length}
      <div class="flex flex-col" role="radiogroup" aria-label="Plugin planners">
        {#each lists.plugins as p (p.id)}
          <div class="flex min-h-14 items-center gap-3 border-t border-border py-2 first:border-t-0">
            <button type="button" role="radio" aria-checked={current === p.id} class="flex flex-1 items-center gap-3 text-left" onclick={() => pick(p)}>
              <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {current === p.id ? 'border-primary' : 'border-input'}">{#if current === p.id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
              <span class="flex flex-col"><span class="flex items-center gap-2"><b class="text-[15px] font-semibold">{p.label}</b><span class="rounded border border-input px-1 text-[10px] text-muted-foreground">Plugin</span></span><span class="text-[13px] text-muted-foreground">{p.text}</span></span>
            </button>
            {#if p.schema?.length}<button type="button" class="flex size-10 items-center justify-center rounded-md text-muted-foreground" aria-label="{p.label} settings" onclick={() => (settings = p)}><ChevronRight class="size-4" /></button>{/if}
          </div>
        {/each}
      </div>
    {:else}
      <p class="text-[13px] text-muted-foreground">No planner plugins installed.</p>
    {/if}
    <button type="button" class="mt-1 h-11 rounded-xl border border-dashed border-input text-sm font-medium" onclick={() => { open = false; void goto(`/plugins/browse?family=${family}`); }}>+ Get more planners</button>
  </Dialog.Content>
</Dialog.Root>

{#if settings}
  <PlannerSettingsSheet planner={settings} onclose={() => (settings = null)} onuse={(prefs) => { onpick(settings!, prefs); settings = null; open = false; }} />
{/if}
