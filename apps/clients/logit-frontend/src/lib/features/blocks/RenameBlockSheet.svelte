<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog/index.js";

  let { open = $bindable(false), name, placeholder, onsave }: { open: boolean; name: string; placeholder: string; onsave: (name: string) => void } = $props();
  let value = $state("");
  $effect(() => { if (open) value = name; });
</script>

<Dialog.Root bind:open>
  <Dialog.Content sheet showCloseButton={false} class="gap-4 bg-card px-4" aria-describedby={undefined}>
    <Dialog.Title class="text-lg font-semibold">Rename the block</Dialog.Title>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="h-11 rounded-xl border border-input bg-background px-3 text-[15px]" aria-label="Block name" {placeholder} bind:value autofocus />
    <button type="button" class="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-foreground" onclick={() => { onsave(value.trim()); open = false; }}>Save</button>
  </Dialog.Content>
</Dialog.Root>
