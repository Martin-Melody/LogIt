<!-- Suggest a change to one cell of a client's own plan (canvas "One plan editor", board Pro-CoachSide): typed the
     way the table takes it, with a note. The client uses it or turns it down. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Textarea } from "$lib/components/ui/textarea";
  import { readCell } from "@logit/core/domain/planCell";

  let { open = $bindable(false), clientName, name, week, now, onsend }: {
    open?: boolean;
    clientName: string;
    name: string;
    week: number;
    /** Their cell now. */
    now: string;
    onsend: (text: string, note: string) => Promise<void>;
  } = $props();
  let text = $state("");
  let note = $state("");
  let busy = $state(false);
  $effect(() => { if (open) { text = now === "—" ? "" : now; note = ""; } });
  const read = $derived(readCell(text));
  async function send() {
    if (!read.ok || !text.trim()) return;
    busy = true;
    try { await onsend(text.trim(), note.trim()); open = false; } finally { busy = false; }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Suggest a change to {name}, week {week}</Dialog.Title>
      <Dialog.Description>{clientName.split(" ")[0]} uses it or turns it down. Theirs now: <span class="font-semibold text-foreground tabular-nums">{now}</span></Dialog.Description>
    </Dialog.Header>
    <label class="flex flex-col gap-1.5 text-xs text-muted-foreground">Your suggestion
      <input bind:value={text} class="h-10 rounded-lg border bg-background px-3 text-sm font-semibold tabular-nums text-foreground {read.ok || !text ? 'border-input' : 'border-destructive'}" placeholder="2x2 @92.5%" aria-invalid={!read.ok && !!text} />
      {#if text && !read.ok}<span class="text-destructive">{read.error}</span>{/if}
    </label>
    <label class="flex flex-col gap-1.5 text-xs text-muted-foreground">Why (they see this)
      <Textarea bind:value={note} rows={3} placeholder="Two good doubles beat three grinders before a test week." />
    </label>
    <Dialog.Footer class="gap-2">
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button disabled={busy || !read.ok || !text.trim()} onclick={() => void send()}>{busy ? "Sending…" : "Send suggestion"}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
