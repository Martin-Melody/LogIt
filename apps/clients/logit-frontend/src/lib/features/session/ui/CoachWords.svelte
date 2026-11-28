<script lang="ts">
  import type { CoachWords } from "@logit/core/domain/workout";
  import { reveal } from "$lib/transitions";

  // What a coach's program said about this block (R21–R24): their note, and the targets the
  // set grid can't show (one RPE for every set, tempo). Canvas row 4.
  let { words, coachName, rpe }: { words?: CoachWords; coachName?: string; rpe?: number | null } = $props();

  let open = $state(false);
  const targets = $derived([rpe ? `RPE ${rpe}` : "", words?.tempo ? `tempo ${words.tempo}` : ""].filter(Boolean).join(" · "));
  const who = $derived(coachName?.trim() || "Your coach");
</script>

{#if words?.note || targets}
  <div transition:reveal class="mx-3 my-1.5 flex flex-col gap-2">
    {#if words?.note}
      <button type="button" class="flex w-full gap-2.5 rounded-lg bg-muted/50 px-3 py-2.5 text-left" onclick={() => (open = !open)} aria-expanded={open}>
        <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold" aria-hidden="true">{who.charAt(0).toUpperCase()}</span>
        <span class="min-w-0">
          <span class="block text-sm leading-snug {open ? '' : 'line-clamp-2'}">{words.note}</span>
          <span class="mt-0.5 block text-xs text-muted-foreground">{who}</span>
        </span>
      </button>
    {/if}
    {#if targets}
      <p class="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-[13px]">
        <span class="rounded-md bg-info/15 px-1.5 py-0.5 text-xs font-semibold text-info">{coachName ? `${coachName}'s plan` : "Plan"}</span>
        <span class="tabular-nums">{targets}</span>
      </p>
    {/if}
  </div>
{/if}
