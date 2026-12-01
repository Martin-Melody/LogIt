<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { BUILTIN_PROGRAMS } from "@logit/core/domain/builtinPrograms";

  // Permanent "pick a plan, or don't" entry point (adaptive-progression-engine.md
  // §2, §6) — reachable any time, not just at onboarding, so switching to or
  // between guided programs later doesn't require redoing onboarding.
</script>

<div class="flex flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back("/splits")} />
    <div class="min-w-0 flex-1">
      <p class="text-base font-semibold">Browse programs</p>
      <p class="text-xs text-muted-foreground">Day-by-day, week-by-week — no configuration needed.</p>
    </div>
  </PageHeader>

  <ul class="divide-y divide-border">
    {#each BUILTIN_PROGRAMS as program (program.id)}
      <li>
        <button
          type="button"
          class="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-muted/40 active:bg-muted/60 transition-colors"
          onclick={() => goto(`/programs/builtin/${program.id}`)}
        >
          <div class="min-w-0 flex-1">
            <span class="text-sm font-medium truncate">{program.name}</span>
            <p class="text-xs text-muted-foreground mt-0.5">{program.description}</p>
            <p class="text-xs text-muted-foreground mt-0.5">
              {program.weeks[0]?.days.length ?? 0} different workout{(program.weeks[0]?.days.length ?? 0) === 1 ? "" : "s"}
            </p>
          </div>
          <span class="text-muted-foreground text-sm shrink-0">›</span>
        </button>
      </li>
    {/each}
  </ul>
</div>
