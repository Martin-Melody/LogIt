<!-- Invite a client (round 30, canvas B1): one link anyone can open, with the program they get and
     when it starts, and "Join straight away" so someone you already know is your client at once (no
     request, spot or waiting list). Copy or QR makes the link the first time; the same choices
     later give the same link. A username invite is a step away. -->
<script lang="ts">
  import LinkCode from "@logit/ui/LinkCode.svelte";
  import { apiClient } from "@logit/core/api/client";
  import { coachApi, linkUrl, type InviteLink, type LinkProgramStart } from "@logit/core/api/coachApi";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Separator } from "$lib/components/ui/separator";
  import { toast } from "$lib/components/ui/sonner";
  import type { SelectOption } from "$lib/components/option-select.svelte";
  import { reveal } from "$lib/transitions";
  import LinkProgramFields, { loadProgramOptions } from "./LinkProgramFields.svelte";
  import LinkQr from "./LinkQr.svelte";

  let { open = $bindable(false), onusername, programId }: { open?: boolean; /** Invite by username instead. */ onusername: () => void; /** Open with this program picked. */ programId?: string } = $props();

  const me = apiClient.getUser();
  const coachName = me?.displayName || me?.username || "you";

  let programs = $state<SelectOption[]>([]);
  let links = $state<InviteLink[]>([]);
  let program = $state("");
  let start = $state<LinkProgramStart>("monday");
  let startsOn = $state<string | undefined>(undefined);
  let join = $state(true);
  let busy = $state(false);
  let showQr = $state(false);
  let error = $state<string | null>(null);

  $effect(() => {
    if (!open) return;
    error = null;
    showQr = false;
    void Promise.all([loadProgramOptions(), coachApi.listLinks().catch(() => [] as InviteLink[])]).then(([p, l]) => {
      programs = p;
      links = l;
      program = p.find((o) => o.value === programId)?.value ?? p[0]?.value ?? "";
    });
  });

  // A plain link with exactly these choices: no package, no limit, no end.
  const same = (l: InviteLink) =>
    l.state === "active" && !l.packageId && !l.maxUses && !l.expiresAt && !!l.joinStraightAway === join
    && (l.programId ?? "") === program
    && (!program || (l.programStart === start && (start !== "date" || l.programStartsOn?.slice(0, 10) === startsOn)));
  const link = $derived(links.find(same) ?? null);
  const url = $derived(link ? linkUrl(link, location.origin) : null);

  /** The link for these choices: yours already, or made now. */
  async function ensure(): Promise<InviteLink | null> {
    if (link) return link;
    if (program && start === "date" && !startsOn) {
      error = "Pick the day they start.";
      return null;
    }
    busy = true;
    error = null;
    try {
      const name = programs.find((p) => p.value === program)?.label.split(" · ")[0];
      const made = await coachApi.createLink({
        name: (name ? `Invite: ${name}` : "Invite link").slice(0, 80), joinStraightAway: join,
        programId: program || null, programStart: program ? start : null, programStartsOn: program && start === "date" ? startsOn : null,
      });
      links = [made, ...links];
      return made;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't make the link";
      return null;
    } finally {
      busy = false;
    }
  }

  async function copy() {
    const l = await ensure();
    if (!l) return;
    const u = linkUrl(l, location.origin);
    try {
      await navigator.clipboard.writeText(u);
      toast.success("Link copied");
    } catch {
      toast.message(u);
    }
  }

  async function qr() {
    if (showQr) return void (showQr = false);
    if (await ensure()) showQr = true;
  }

  async function preview() {
    const l = await ensure();
    if (l) window.open(`${linkUrl(l, location.origin)}?preview=1`, "_blank", "noopener");
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90svh] overflow-y-auto sm:max-w-[520px]">
    <Dialog.Header>
      <Dialog.Title>Invite link</Dialog.Title>
      <Dialog.Description>
        {join ? "Anyone who opens it can join you." : "Anyone who opens it can ask you to coach them."} Send it in a message, put it in your bio, or print the QR.
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex min-w-0 flex-col gap-4">
      <LinkProgramFields {programs} bind:program bind:start bind:startsOn bind:join />
      <Separator />
      <div class="flex flex-wrap gap-2">
        {#if url}
          <LinkCode {url} class="flex-[1_1_220px] rounded-md border border-input px-3 py-1.5" />
        {:else}
          <span class="flex h-9 min-w-0 flex-[1_1_220px] items-center rounded-md border border-input px-3 text-[13px] text-muted-foreground">Made when you copy it</span>
        {/if}
        <Button disabled={busy} onclick={() => void copy()}>Copy link</Button>
        <Button variant="outline" disabled={busy} aria-expanded={showQr} onclick={() => void qr()}>QR</Button>
      </div>
      {#if error}<p class="text-[13px] text-destructive" role="alert">{error}</p>{/if}
      {#if showQr && link}
        {#key link.id}<div transition:reveal><LinkQr url={linkUrl(link, location.origin)} name={link.name} coach={coachName} /></div>{/key}
      {/if}
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy} onclick={() => void preview()}>See it as they do</Button>
        <Button variant="outline" size="sm" onclick={() => { open = false; onusername(); }}>Invite by username instead</Button>
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>
