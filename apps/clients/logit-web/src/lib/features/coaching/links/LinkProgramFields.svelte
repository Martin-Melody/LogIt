<!-- What a link brings (round 30, canvas B1): one of your programs and when it starts, and
     "Join straight away" (people opening it are your clients at once, no request to answer).
     Used by Invite a client and by New link / Edit link. -->
<script lang="ts" module>
  import { programSummary } from "@logit/core/domain/CoachProgram";
  import { getWebCoachProgramRepo } from "$lib/deps";
  import type { SelectOption } from "$lib/components/option-select.svelte";

  /** Your library's programs (not clients' copies, not archived), as options. */
  export async function loadProgramOptions(): Promise<SelectOption[]> {
    const rows = await getWebCoachProgramRepo().listMyPrograms().catch(() => []);
    return rows.filter((r) => r.recipientUserId === null && !r.program.archived)
      .map((r) => r.program).sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ value: p.id, label: `${p.name} · ${programSummary(p)}` }));
  }
</script>

<script lang="ts">
  import type { LinkProgramStart } from "@logit/core/api/coachApi";
  import { Label } from "$lib/components/ui/label";
  import { Switch } from "$lib/components/ui/switch";
  import { DateField } from "$lib/components/ui/date-field";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { reveal } from "$lib/transitions";

  let {
    programs,
    program = $bindable(""),
    start = $bindable<LinkProgramStart>("monday"),
    startsOn = $bindable<string | undefined>(undefined),
    join = $bindable(false),
    joinHint,
    joinDisabled = false,
  }: {
    /** Your programs to pick from; "" is No program yet. */
    programs: SelectOption[];
    program?: string;
    start?: LinkProgramStart;
    startsOn?: string;
    join?: boolean;
    /** Says what the switch does when the default doesn't fit (a paid link pays first). */
    joinHint?: string;
    joinDisabled?: boolean;
  } = $props();

  const today = new Date().toISOString().slice(0, 10);
  const STARTS: [LinkProgramStart, string][] = [["join", "The day they join"], ["monday", "The Monday after"], ["date", "A date"]];
</script>

<div class="flex flex-col gap-1.5">
  <Label for="link-program">Program</Label>
  <OptionSelect id="link-program" class="w-full" bind:value={program} options={[...programs, { value: "", label: "No program yet" }]} />
  <span class="text-xs text-muted-foreground">Or "No program yet" to set one after they join.</span>
</div>
{#if program}
  <div transition:reveal class="flex flex-col gap-1.5">
    <span class="text-sm font-medium" id="link-start">They start</span>
    <ToggleGroup.Root type="single" variant="outline" spacing={2} class="flex-wrap justify-start" value={start} aria-labelledby="link-start"
      onValueChange={(v) => { if (v) start = v as LinkProgramStart; }}>
      {#each STARTS as [v, l] (v)}
        <ToggleGroup.Item value={v} class="h-8 rounded-full px-3 text-[13px] data-[state=on]:border-primary! data-[state=on]:bg-primary! data-[state=on]:text-primary-foreground!">{l}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
    {#if start === "date"}
      <div transition:reveal><DateField bind:value={startsOn} minIso={today} aria-label="Program starts on" /></div>
    {/if}
  </div>
{/if}
<label class="flex items-start justify-between gap-3">
  <span class="flex flex-col gap-0.5">
    <span class="text-sm font-medium">Join straight away</span>
    <span class="text-xs text-muted-foreground">{joinHint ?? (join ? "On: they're your client as soon as they join." : "Off: you approve each request, as now.")}</span>
  </span>
  <Switch bind:checked={join} disabled={joinDisabled} aria-label="Join straight away" />
</label>
