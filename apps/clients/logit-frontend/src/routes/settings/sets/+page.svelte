<!-- Settings › Sets (B45): everything that changes how many sets you do, in the order it happens, each with its
     own choice. The block's sets come first; "During a block" changes one week from there, never the block's. -->
<script lang="ts">
  import SettingsPage from "$lib/features/settings/SettingsPage.svelte";
  import SettingsSection, { settingRow } from "$lib/features/settings/SettingsSection.svelte";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { ChevronRight } from "lucide-svelte";
  import { getSetsSettings, getTraining, setSetsSettings, type SetsMode } from "$lib/features/blocks/trainingPrefs";
  import PlannersSheet from "$lib/features/blocks/PlannersSheet.svelte";

  let pickPlanner = $state(false);

  let s = $state(getSetsSettings());
  const minutes = getTraining().minutes;
  const MODES: { id: SetsMode; label: string; text: string }[] = [
    { id: "keep", label: "Keep mine", text: "Your split's sets, every block" },
    { id: "ask", label: "Ask me first", text: "From what worked; you pick at the end of a block" },
    { id: "auto", label: "Adjust automatically", text: "From what worked; tells you why, with Undo" },
  ];
  function set(patch: Parameters<typeof setSetsSettings>[0]) { s = setSetsSettings(patch); }
</script>

<SettingsPage title="Sets">
  <p class="px-1 text-[13px] text-muted-foreground">Everything that changes how many sets you do. The block's sets come first; "During a block" changes one week from there, never the block's. A deload halving them is your block's weeks, not a setting here.</p>
  <SettingsSection id="between-blocks" title="Between blocks: next block's sets">
    <div role="radiogroup" aria-label="Next block's sets">
      {#each MODES as m (m.id)}
        <button type="button" role="radio" aria-checked={s.mode === m.id} class="{settingRow} w-full text-left" onclick={() => set({ mode: m.id, chosen: true })}>
          <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2 {s.mode === m.id ? 'border-primary' : 'border-input'}">{#if s.mode === m.id}<span class="size-2.5 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">{m.label}</span><span class="text-[13px] text-muted-foreground">{m.text}{s.mode === m.id && s.chosen ? ". You picked this." : ""}</span></span>
        </button>
      {/each}
    </div>
  </SettingsSection>
  <SettingsSection id="during-block" title="During a block: one week at a time">
    <label class="{settingRow} cursor-pointer">
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Keep each muscle inside its aim</span><span class="text-[13px] text-muted-foreground">This week only. Does it, then tells you, with Undo</span></span>
      <Switch checked={s.weekPlan} label="Keep each muscle inside its aim" onchange={(v) => set({ weekPlan: v })} />
    </label>
    {#if s.weekPlan}
      <button type="button" class="{settingRow} w-full text-left" onclick={() => (pickPlanner = true)}>
        <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Week planner</span><span class="text-[13px] text-muted-foreground">{s.weekPlanner?.label ?? "LogIt's"}{s.weekPlanner ? " · plugin" : ""}</span></span>
        <ChevronRight class="size-4 text-muted-foreground" />
      </button>
    {/if}
    <label class="{settingRow} cursor-pointer">
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Move a set off a stalled lift</span><span class="text-[13px] text-muted-foreground">A lift stuck 4+ weeks: offers its set to another lift for that muscle. Always asks</span></span>
      <Switch checked={s.stalledLift} label="Move a set off a stalled lift" onchange={(v) => set({ stalledLift: v })} />
    </label>
  </SettingsSection>
  <SettingsSection id="limits" title="Limits for all of them">
    <div class={settingRow}>
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Change per block</span><span class="text-[13px] text-muted-foreground">Sets a week per muscle, up or down</span></span>
      <div class="flex h-10 items-center rounded-lg border border-input">
        <button type="button" class="h-full w-10 text-lg disabled:opacity-40" aria-label="Smaller change" disabled={s.maxChange <= 1} onclick={() => set({ maxChange: s.maxChange - 1 })}>−</button>
        <b class="w-8 text-center tabular-nums">{s.maxChange}</b>
        <button type="button" class="h-full w-10 text-lg disabled:opacity-40" aria-label="Bigger change" disabled={s.maxChange >= 4} onclick={() => set({ maxChange: s.maxChange + 1 })}>+</button>
      </div>
    </div>
    <label class="{settingRow} cursor-pointer">
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Never touch my main lifts</span><span class="text-[13px] text-muted-foreground">Squat, bench, deadlift keep their sets, whatever is on above</span></span>
      <Switch checked={s.keepMainLifts} label="Never touch my main lifts" onchange={(v) => set({ keepMainLifts: v })} />
    </label>
    <a href="/settings/training" class="{settingRow} no-underline">
      <span class="flex flex-1 flex-col gap-0.5"><span class="text-[15px] font-medium">Time for a workout</span><span class="text-[13px] text-muted-foreground">{minutes} min · Settings › Training</span></span>
      <ChevronRight class="size-4 text-muted-foreground" />
    </a>
  </SettingsSection>
</SettingsPage>

<PlannersSheet bind:open={pickPlanner} family="week-planner" current={s.weekPlanner?.id ?? "logit"} title="How each week's sets are planned" text="At the start of each block week, from last week's sets. This week only; Undo is on Sets this week."
  onpick={(p, prefs) => set({ weekPlanner: p.plugin ? { id: p.id, label: p.label, prefs } : undefined })} />
