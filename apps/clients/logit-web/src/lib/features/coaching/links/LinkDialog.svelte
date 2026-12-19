<!-- New link / Edit link (canvas L1): a name only you see, the package to pick for them, when it
     ends, how many people, the program it brings and "Join straight away" (round 30, B1). With a
     package, joining straight away means paying first (it was "Pay and start straight away"). -->
<script lang="ts">
  import { coachApi, type InviteLink, type LinkProgramStart } from "@logit/core/api/coachApi";
  import { paysByCard, priceText, type CoachPackage } from "@logit/core/domain/coachPayments";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { DateField } from "$lib/components/ui/date-field";
  import OptionSelect from "$lib/components/option-select.svelte";
  import { toast } from "$lib/components/ui/sonner";
  import { guideSignal } from "$lib/features/guide/signal";
  import type { SelectOption } from "$lib/components/option-select.svelte";
  import LinkProgramFields, { loadProgramOptions } from "./LinkProgramFields.svelte";

  let {
    open = $bindable(false),
    link = null,
    packages,
    paymentsReady,
    onsaved,
  }: {
    open?: boolean;
    /** Editing this one; null makes a new link. */
    link?: InviteLink | null;
    packages: CoachPackage[];
    paymentsReady: boolean;
    onsaved: (l: InviteLink) => void;
  } = $props();

  const NONE = "none";
  let name = $state("");
  let pkg = $state(NONE);
  let ends = $state<"never" | "date">("never");
  let endsOn = $state<string | undefined>(undefined);
  let max = $state("");
  let join = $state(false);
  let programs = $state<SelectOption[]>([]);
  let program = $state("");
  let start = $state<LinkProgramStart>("monday");
  let startsOn = $state<string | undefined>(undefined);
  let saving = $state(false);
  let error = $state<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  $effect(() => {
    if (!open) return;
    error = null;
    name = link?.name ?? "";
    pkg = link?.packageId ?? NONE;
    ends = link?.expiresAt ? "date" : "never";
    endsOn = link?.expiresAt ? link.expiresAt.slice(0, 10) : undefined;
    max = link?.maxUses ? String(link.maxUses) : "";
    join = !!link?.payAndStart || !!link?.joinStraightAway;
    program = link?.programId ?? "";
    start = link?.programStart ?? "monday";
    startsOn = link?.programStartsOn?.slice(0, 10);
    void loadProgramOptions().then((p) => (programs = p));
  });

  // With a card package, joining straight away is paying first; that needs payments. A free or
  // direct-pay package is only picked for them: the client agrees to it in the app.
  const cardPkg = $derived(packages.find((k) => k.id === pkg && paysByCard(k)));
  const joinHint = $derived(!cardPkg ? undefined : !paymentsReady ? "A link with a package needs payments set up to join straight away." : join ? "On: they pay for the package, then they're your client." : undefined);

  async function save() {
    if (!name.trim()) return void (error = "Give the link a name.");
    if (ends === "date" && !endsOn) return void (error = "Pick the day it ends.");
    const maxUses = max.trim() ? Number(max) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return void (error = "Max people is a whole number, or empty for no limit.");
    if (program && start === "date" && !startsOn) return void (error = "Pick the day they start.");
    saving = true;
    error = null;
    try {
      const packageId = pkg === NONE ? null : pkg;
      const joining = join && !(cardPkg && !paymentsReady);
      const brings = { joinStraightAway: joining, programId: program, programStart: program ? start : null, programStartsOn: program && start === "date" ? startsOn : null };
      const saved = link
        ? await coachApi.editLink(link.id, {
            name: name.trim(), expiresAt: ends === "date" ? `${endsOn}T23:59:59Z` : null, maxUses, packageId,
            payAndStart: joining && !!cardPkg, on: link.state !== "off", ...brings,
          })
        : await coachApi.createLink({
            name: name.trim(), packageId, payAndStart: joining && !!cardPkg, maxUses, ...brings, programId: program || null,
            expiresInDays: ends === "date" && endsOn ? Math.max(1, Math.ceil((Date.parse(`${endsOn}T23:59:59`) - Date.now()) / 86_400_000)) : null,
          });
      if (!link) guideSignal("link.created");
      toast.success(link ? "Link saved" : `"${saved.name}" made`);
      open = false;
      onsaved(saved);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't save the link";
    } finally {
      saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90svh] overflow-y-auto sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{link ? "Edit link" : "New link"}</Dialog.Title>
      <Dialog.Description>Make one per place (your bio, a poster, a chat) so you know where people came from.</Dialog.Description>
    </Dialog.Header>
    <div class="flex min-w-0 flex-col gap-4">
      <div class="flex flex-col gap-1.5">
        <Label for="link-name">Name, only you see it</Label>
        <Input id="link-name" bind:value={name} maxlength={80} placeholder="Instagram bio" />
      </div>
      <div class="flex flex-col gap-1.5">
        <Label for="link-package">Package to pick for them</Label>
        <OptionSelect id="link-package" bind:value={pkg}
          options={[{ value: NONE, label: "None" }, ...packages.map((k) => ({ value: k.id, label: `${k.name} · ${priceText(k)}` }))]} />
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <Label for="link-ends">Ends</Label>
          <OptionSelect id="link-ends" bind:value={ends} options={[{ value: "never", label: "Never" }, { value: "date", label: "On a date…" }]} />
          {#if ends === "date"}<DateField bind:value={endsOn} minIso={today} aria-label="Ends on" />{/if}
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="link-max">Max people</Label>
          <Input id="link-max" bind:value={max} inputmode="numeric" placeholder="No limit" />
        </div>
      </div>
      <LinkProgramFields {programs} bind:program bind:start bind:startsOn bind:join {joinHint} joinDisabled={!!cardPkg && !paymentsReady} />
      {#if error}<p class="text-[13px] text-destructive" role="alert">{error}</p>{/if}
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button disabled={saving} onclick={() => void save()}>{saving ? "Saving…" : link ? "Save" : "Create link"}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
