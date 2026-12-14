<!-- What worked (B42): sets a week for each muscle against what its main lift did, this block and the one before. -->
<script lang="ts">
  import { keepShown, lastShown } from "$lib/data/lastShown";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { back } from "$lib/navigation";
  import { onMount } from "svelte";
  import { profile } from "$lib/stores/profile.store";
  import { formatWeight } from "@logit/core/domain/units";
  import { blockTitle } from "@logit/core/domain/mesocycle";
  import { loadReview, type BlockReview } from "$lib/features/blocks/review";

  // Last visit's review straight away; worked out again behind it.
  const was = lastShown<BlockReview>(`logit:shown:block-review:${page.params.id}`);
  let r = $state<BlockReview | null>(was ?? null);
  let loading = $state(!was);
  onMount(async () => { r = keepShown(`logit:shown:block-review:${page.params.id}`, await loadReview(page.params.id!)); loading = false; });
  const unit = $derived($profile.weightUnit);
  const change = (kg: number | null) => (kg == null ? "–" : kg > 0 ? `+${formatWeight(kg, unit)}` : kg < 0 ? `−${formatWeight(-kg, unit)}` : "same");
  const label = (m: string) => m[0]!.toUpperCase() + m.slice(1);
  const groups = $derived(r ? [
    ["More helped", r.worked.filter((w) => w.verdict === "more-helped")],
    ["More didn't", r.worked.filter((w) => w.verdict === "more-didnt")],
    ["Fewer than worked before", r.worked.filter((w) => w.verdict === "fewer-than-worked")],
  ] as const : []);
</script>

<div class="flex min-h-dvh flex-col pb-24">
  <PageHeader>
    <BackButton onclick={() => back(`/blocks/${page.params.id}`)} />
    <div class="flex min-w-0 flex-col"><h1 class="page-title truncate">{r ? blockTitle(r.block, r.split?.name) : "What worked"}</h1></div>
  </PageHeader>
  {#if loading}
    <p class="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
  {:else if !r}
    <p class="px-4 py-6 text-sm text-muted-foreground">This block isn't here any more.</p>
  {:else}
    <div class="flex flex-col gap-4 px-4 pt-3">
      <div class="flex flex-col gap-0.5"><h2 class="text-xl font-bold">What worked</h2><p class="text-[13px] text-muted-foreground">Sets a week for each muscle, against what its main lift did. {r.prev ? "This block and the one before." : "There's no block before this one to compare yet."}</p></div>
      <table class="w-full text-[14px]">
        <thead><tr class="text-left text-[12px] text-muted-foreground"><th class="py-1.5 font-medium">Muscle · lift</th>{#if r.prev}<th class="py-1.5 text-right font-medium">Last block</th>{/if}<th class="py-1.5 text-right font-medium">This block</th></tr></thead>
        <tbody>
          {#each r.worked as w (w.muscle)}
            <tr class="border-t border-border align-top">
              <td class="py-2.5"><span class="font-medium">{label(w.muscle)}</span><br /><span class="text-[13px] text-muted-foreground">{w.lift ?? "–"}</span></td>
              {#if r.prev}<td class="py-2.5 text-right tabular-nums">{w.prev ? `${w.prev.sets} sets` : "–"}<br /><span class="text-[13px] text-muted-foreground">{w.prev ? change(w.prev.changeKg) : ""}</span></td>{/if}
              <td class="py-2.5 text-right font-semibold tabular-nums">{w.now.sets} sets<br /><span class="text-[13px] font-normal text-muted-foreground">{change(w.now.changeKg)}</span></td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#each groups as [title, rows] (title)}
        {#if rows.length}
          <div class="flex flex-col gap-1"><span class="text-[13px] font-semibold">{title}</span>{#each rows as w (w.muscle)}<span class="text-[14px]">{w.text}</span>{/each}</div>
        {/if}
      {/each}
      <p class="text-[13px] text-muted-foreground">{r.prev ? "Two blocks is a start, not proof." : ""} Deload weeks, lighter weeks and weeks you marked as an injury or break are left out.</p>
      <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => goto(`/blocks/${r!.block.id}/next`)}>See next block's sets</button>
    </div>
  {/if}
</div>
