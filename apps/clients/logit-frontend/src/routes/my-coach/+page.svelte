<!-- My coach, for a client (canvas row 3, "Proposed · My coach"; overhaul canvas Hb4rzcNx34mo6QmE5WHNTu). One
     place a client finds their coach's things (round 20.14–20.16). The view is shared with Coaching's My coach tab.
     ?joined=1: just got a coach (an invite, a code, a link or an offer), so first say where all this lives (C2). -->
<script lang="ts">
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { Check, Menu } from "lucide-svelte";
  import { back } from "$lib/navigation";
  import { Button } from "$lib/components/ui/button";
  import { cachedCoaches } from "$lib/features/coaching/coachCache.svelte";
  import MyCoachView from "$lib/features/coaching/MyCoachView.svelte";

  const joined = $derived(page.url.searchParams.get("joined") === "1");
  const first = $derived(cachedCoaches()[0]?.name.split(" ")[0] ?? "your coach");
  const theres = $derived([
    { t: "Your program", d: `${first === "your coach" ? "Your coach" : first}'s workouts become your plan on Home` },
    { t: "Check-ins and habits", d: `What's due, and ${first}'s replies` },
    { t: `Message ${first}`, d: "One tap from the top of My coach" },
    { t: `What ${first} can see`, d: "Change it any time" },
  ]);
</script>

{#if joined}
  <div class="flex min-h-full flex-col px-5 pb-6 pt-10">
    <span class="flex size-16 items-center justify-center rounded-full bg-success/15 text-success" aria-hidden="true"><Check class="size-8" strokeWidth={2.4} /></span>
    <h1 class="mt-5 text-[26px] font-bold leading-tight tracking-tight">{cachedCoaches().length ? `${first} is your coach` : "You have a coach"}</h1>
    <p class="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">Everything from {first} is in one place: <strong class="font-semibold text-foreground">My coach</strong>.</p>
    <ul class="mt-5 overflow-hidden rounded-xl border border-border">
      {#each theres as it (it.t)}
        <li class="flex min-h-13 items-center gap-3 border-t border-border px-3.5 py-1.5 first:border-t-0">
          <span class="size-2 shrink-0 rounded-full bg-info" aria-hidden="true"></span>
          <span class="min-w-0 flex-1"><span class="block text-[15px] font-medium">{it.t}</span><span class="block text-[13px] text-muted-foreground">{it.d}</span></span>
        </li>
      {/each}
    </ul>
    <div class="mt-4 flex items-center gap-3 rounded-xl bg-muted px-3.5 py-3">
      <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-background" aria-hidden="true"><Menu class="size-4" /></span>
      <span class="text-[13px] leading-relaxed text-muted-foreground">Find it in <strong class="font-semibold text-foreground">More › My coach</strong>. Home shows a card when {first} sends something or a check-in is due.</span>
    </div>
    <div class="flex-1 min-h-8"></div>
    <div class="flex flex-col gap-2">
      <Button class="h-[52px] text-base" onclick={() => void goto("/my-coach", { replaceState: true })}>Open My coach</Button>
      <Button variant="outline" class="h-12 text-[15px]" onclick={() => void goto("/", { replaceState: true })}>Go to Home</Button>
    </div>
  </div>
{:else}
  <div class="flex flex-col pb-28">
    <PageHeader>
      <BackButton onclick={() => back("/")} />
      <h1 class="page-title">My coach</h1>
    </PageHeader>
    <MyCoachView />
  </div>
{/if}
