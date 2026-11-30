<!-- Try coaching (J15, canvas TryCoachingWeb): for an account that can't coach yet, any day, not only the first.
     Reached from the sidebar's Coach group, Account › Plan and the phone's "Try it with sample clients". -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button } from "$lib/components/ui/button";
  import { sandbox } from "$lib/features/guide/sandbox.svelte";
  import { canCoach } from "$lib/workspace";
  import { SAMPLE_CLIENTS } from "@logit/core/guide/sandbox";

  let busy = $state(false);
  let error = $state<string | null>(null);

  async function start() {
    busy = true;
    error = null;
    await sandbox.refresh();
    if (!sandbox.on) await sandbox.add();
    if (sandbox.on) await goto("/coaching");
    else {
      error = sandbox.error ?? "Couldn't add the sample clients. Try again.";
      busy = false;
    }
  }
</script>

<svelte:head><title>Try coaching · LogIt</title></svelte:head>

<div class="flex max-w-[760px] flex-col gap-6 px-6 py-8 sm:px-10">
  <div class="flex flex-col gap-2">
    <h1 class="text-[28px] font-bold tracking-tight">Try coaching</h1>
    <p class="text-[15px] leading-relaxed text-muted-foreground">
      Coach three sample clients for as long as you like: build them a program, read their check-ins, answer their
      messages. Nothing reaches a real person, and your own training is untouched.
    </p>
  </div>
  <ul class="grid gap-3 sm:grid-cols-3">
    {#each SAMPLE_CLIENTS as c (c.key)}
      <li class="flex flex-col gap-1 rounded-[12px] border border-border bg-card p-3.5">
        <strong class="text-[15px]">{c.displayName}</strong>
        <span class="text-[13px] text-muted-foreground">{c.about}</span>
      </li>
    {/each}
  </ul>
  {#if canCoach() && sandbox.on}
    <div class="flex items-center gap-3">
      <Button class="h-11" href="/coaching">Open Coaching</Button>
      <span class="text-[13px] text-muted-foreground">Your sample clients are already there.</span>
    </div>
  {:else}
    <div class="flex flex-wrap items-center gap-3">
      <Button class="h-11" disabled={busy} onclick={() => void start()}>{busy ? "Adding them…" : "Add sample clients"}</Button>
      <span class="text-[13px] text-muted-foreground">Opens the Coaching space with them in it.</span>
    </div>
  {/if}
  {#if error}<p class="text-sm text-destructive" role="alert">{error}</p>{/if}
  <p class="border-t border-border pt-4 text-[13px] leading-relaxed text-muted-foreground">
    Real clients (invite links, payments) come with Studio. What you set up while trying (programs, forms, your
    profile) is kept when you get it. Remove the sample clients any time.
  </p>
</div>
