<!-- 16+ (decided 2026-11-23): ticked once, when an account is made. getlogit.app's terms don't cover someone
     else's server, so there it's the age alone. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { Checkbox } from "$lib/components/ui/checkbox";
  import { apiClient } from "@logit/core/api/client";

  let { checked = $bindable(false) }: { checked?: boolean } = $props();
  let selfHosted = $state(false);
  onMount(() => void apiClient.getRegistrationInfo().then((r) => (selfHosted = !!r?.selfHosted), () => {}));
  const site = import.meta.env.VITE_MARKETING_URL || "https://getlogit.app";
</script>

<label class="flex min-h-11 items-start gap-2.5 py-2 text-sm leading-5">
  <Checkbox bind:checked class="mt-px" />
  {#if selfHosted}
    <span>I'm 16 or over.</span>
  {:else}
    <span>I'm 16 or over and I agree to the <a href="{site}/terms" target="_blank" rel="noopener" class="underline underline-offset-[3px]">Terms</a> and <a href="{site}/privacy" target="_blank" rel="noopener" class="underline underline-offset-[3px]">Privacy policy</a>.</span>
  {/if}
</label>
