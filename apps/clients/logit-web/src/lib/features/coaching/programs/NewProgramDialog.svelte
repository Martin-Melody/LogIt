<!-- New program (canvas "One plan editor", board Web-New): a name and how to start. Weeks, days and how the
     weights move are set in the plan table, where you can see them (the replication test found a setup dialog
     that guessed weeks 1–3 and left the rest Fixed). -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import { untrack } from "svelte";

  let { open = $bindable(false), busy = false, oncreate }: {
    open?: boolean;
    busy?: boolean;
    /** `paste`: open Paste from a sheet as soon as it's made. */
    oncreate: (name: string, start: "empty" | "paste") => void;
  } = $props();

  let name = $state("");
  let start = $state<"empty" | "paste">("empty");
  $effect(() => { if (open) untrack(() => { name = ""; start = "empty"; }); });
  const create = () => oncreate(name.trim() || "New program", start);
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>New program</Dialog.Title>
    </Dialog.Header>
    <form class="flex flex-col gap-4" onsubmit={(e) => { e.preventDefault(); create(); }}>
      <div class="flex flex-col gap-1.5">
        <Label for="np-name">Name</Label>
        <Input id="np-name" bind:value={name} placeholder="Hypertrophy block" autofocus />
      </div>
      <div class="flex flex-col gap-2">
        <Label id="np-start">Start with</Label>
        <RadioGroup.Root bind:value={start} aria-labelledby="np-start" class="gap-2">
          <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[[data-state=checked]]:border-primary">
            <RadioGroup.Item value="empty" class="mt-0.5" /><span class="text-sm font-medium">An empty table</span>
          </label>
          <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[[data-state=checked]]:border-primary">
            <RadioGroup.Item value="paste" class="mt-0.5" /><span class="flex flex-col"><span class="text-sm font-medium">Paste from a spreadsheet</span><span class="text-xs text-muted-foreground">Google Sheets, Excel or Numbers</span></span>
          </label>
        </RadioGroup.Root>
        <p class="text-xs text-muted-foreground">Copying one of yours or LogIt's: Start from a program, on the Programs page.</p>
      </div>
      <p class="text-[13px] text-muted-foreground">Days, weeks and how the weights move go in the table.</p>
      <Dialog.Footer class="gap-2">
        <Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create"}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
