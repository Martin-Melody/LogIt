<script lang="ts">
  import { onMount } from "svelte";
  import { slide } from "svelte/transition";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { SHARE_AREAS, pastTrainingText, type PlanAccess, type ShareArea, type Sharing } from "@logit/core/api/coachApi";
  import { getWorkoutRepo } from "$lib/data/repoProvider";

  // "What your coach can see": one switch per kind of data. Same list as the web's My coach.

  const { sharing, disabled = false, onchange }: { sharing: Sharing; disabled?: boolean; onchange: (next: Sharing) => void } = $props();

  function flip(key: ShareArea, on: boolean) {
    onchange({ ...sharing, [key]: on });
  }

  // Canvas SP3: "Your training from before", with the real count. No workouts: no row.
  let past = $state<{ count: number; sinceMs: number | null } | null>(null);
  onMount(() => {
    void getWorkoutRepo().listAllSessions().then((s) => {
      const done = s.filter((x) => x.endedAtMs != null);
      past = { count: done.length, sinceMs: done.length ? Math.min(...done.map((x) => x.startedAtMs)) : null };
    }, () => {});
  });
  const pastOn = $derived(sharing.pastTraining !== false);
  const PLAN_LEVELS: { value: PlanAccess; label: string; text?: string }[] = [
    { value: "none", label: "Nothing", text: "They see only their own programs" },
    { value: "see", label: "See them" },
    { value: "suggest", label: "See them and suggest changes", text: "You use or turn down each one" },
    { value: "change", label: "Change them", text: "Their changes are saved to your plan straight away" },
  ];
</script>

<ul class="divide-y divide-border">
  {#each SHARE_AREAS as a (a.key)}
    <li class="flex items-center justify-between gap-3 px-3 text-sm">
      <span>{a.label}</span>
      <Switch checked={sharing[a.key]} label={a.label} {disabled} onchange={(v) => flip(a.key, v)} />
    </li>
    {#if a.key === "workouts" && sharing.workouts && past && past.count > 0}
      <li transition:slide={{ duration: 160 }} class="flex items-center justify-between gap-3 py-2 pl-6 pr-3 text-sm">
        <span class="flex flex-col"><span>Your training from before</span>
          <span class="text-xs text-muted-foreground">{pastOn ? pastTrainingText(past.count, past.sinceMs) : "Off: they see only workouts from today on."}</span></span>
        <Switch checked={pastOn} label="Your training from before" {disabled} onchange={(v) => onchange({ ...sharing, pastTraining: v })} />
      </li>
    {/if}
  {/each}
  <!-- Your own plans (board Pro-PhoneAccess): what this coach can do with them. -->
  <li class="flex flex-col gap-1 px-3 py-3 text-sm">
    <span>Your own plans</span>
    <span class="text-xs text-muted-foreground">Your plans and blocks. Your coach's own programs are always theirs to change.</span>
    <div class="mt-1 flex flex-col" role="radiogroup" aria-label="What your coach can do with your own plans">
      {#each PLAN_LEVELS as l (l.value)}
        <button type="button" role="radio" aria-checked={(sharing.plans ?? "suggest") === l.value} {disabled}
          class="flex min-h-12 items-start gap-3 border-t border-border py-2 text-left first:border-t-0 disabled:opacity-50" onclick={() => onchange({ ...sharing, plans: l.value })}>
          <span class="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 {(sharing.plans ?? 'suggest') === l.value ? 'border-primary' : 'border-input'}">{#if (sharing.plans ?? "suggest") === l.value}<span class="size-2 rounded-full bg-primary"></span>{/if}</span>
          <span class="flex flex-col"><span class="text-[15px]">{l.label}</span>{#if l.text}<span class="text-xs text-muted-foreground">{l.text}</span>{/if}</span>
        </button>
      {/each}
    </div>
  </li>
  <li class="flex items-center justify-between gap-3 px-3 py-3 text-sm">
    <span class="text-muted-foreground">Social posts and other messages</span>
    <span class="text-xs text-muted-foreground">Never</span>
  </li>
</ul>
