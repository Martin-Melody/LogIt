<!-- New link / Edit link on the phone (canvas Hb4rzcNx34mo6QmE5WHNTu, B2): the web's options (LinkDialog) —
     a name only you see, the package to pick for them, when it ends, how many people, the program it
     brings and "Join straight away" (round 30, B1; with a package that means paying first). -->
<script lang="ts">
  import { coachApi, type InviteLink, type LinkProgramStart } from "@logit/core/api/coachApi";
  import { programSummary } from "@logit/core/domain/CoachProgram";
  import { createRemoteCoachProgramRepo } from "@logit/core/data/remote/remoteCoachProgramRepo";
  import { formatMoney, type CoachPackage } from "@logit/core/domain/coachPayments";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import * as Select from "$lib/components/ui/select/index.js";
  import DateField from "$lib/components/ui/date-field";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { Button } from "$lib/components/ui/button";
  import { chip } from "$lib/components/ui/choice";
  import { reveal } from "$lib/transitions";
  import { toast } from "$lib/components/ui/sonner/index";
  import { localDateIso } from "@logit/core/domain/nutrition";

  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";

  const { link, packages, paymentsReady, onsaved, onclose }: {
    /** Editing this one; null makes a new link. */
    link: InviteLink | null;
    packages: CoachPackage[];
    paymentsReady: boolean;
    onsaved: (l: InviteLink) => void;
    onclose: () => void;
  } = $props();

  const NONE = "none";
  const today = localDateIso();
  // svelte-ignore state_referenced_locally (the sheet opens fresh for each link)
  let name = $state(link?.name ?? "");
  // svelte-ignore state_referenced_locally
  let pkg = $state(link?.packageId ?? NONE);
  // svelte-ignore state_referenced_locally
  let ends = $state<"never" | "date">(link?.expiresAt ? "date" : "never");
  // svelte-ignore state_referenced_locally
  let endsOn = $state<string | undefined>(link?.expiresAt ? link.expiresAt.slice(0, 10) : undefined);
  // svelte-ignore state_referenced_locally
  let max = $state(link?.maxUses ? String(link.maxUses) : "");
  // svelte-ignore state_referenced_locally
  let join = $state(!!link?.payAndStart || !!link?.joinStraightAway);
  // svelte-ignore state_referenced_locally
  let program = $state(link?.programId ?? NONE);
  // svelte-ignore state_referenced_locally
  let start = $state<LinkProgramStart>(link?.programStart ?? "monday");
  // svelte-ignore state_referenced_locally
  let startsOn = $state<string | undefined>(link?.programStartsOn?.slice(0, 10));
  // Your library's programs (not clients' copies). From the server: programs made on the web aren't kept on the phone.
  let programs = $state<{ id: string; label: string }[]>([]);
  void createRemoteCoachProgramRepo().listMyPrograms().then((rows) => {
    programs = rows.filter((r) => r.recipientUserId === null && !r.program.archived)
      .map((r) => r.program).sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, label: `${p.name} · ${programSummary(p)}` }));
  }).catch(() => {});
  const STARTS: [LinkProgramStart, string][] = [["join", "The day they join"], ["monday", "The Monday after"], ["date", "A date"]];
  let saving = $state(false);
  let error = $state<string | null>(null);

  // The link's own program keeps its name while the list loads (or if it has left the library).
  const programLabel = (id: string) => id === NONE ? "No program yet" : programs.find((p) => p.id === id)?.label ?? (id === link?.programId ? link.programName : null) ?? "Program";
  const pkgLabel = (id: string) => {
    const k = packages.find((p) => p.id === id);
    return k ? `${k.name} · ${formatMoney(k.amountCents, k.currency)}${k.interval === "month" ? " a month" : ""}` : "None";
  };

  async function save(on = link?.state !== "off") {
    if (!name.trim()) return void (error = "Give the link a name.");
    if (ends === "date" && !endsOn) return void (error = "Pick the day it ends.");
    const maxUses = max.trim() ? Number(max) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return void (error = "Max people is a whole number, or empty for no limit.");
    const programId = program === NONE ? "" : program;
    if (programId && start === "date" && !startsOn) return void (error = "Pick the day they start.");
    saving = true;
    error = null;
    try {
      const packageId = pkg === NONE ? null : pkg;
      // With a package, joining straight away is paying first; that needs payments.
      const joining = join && !(packageId && !paymentsReady);
      const brings = { joinStraightAway: joining, programStart: programId ? start : null, programStartsOn: programId && start === "date" ? startsOn : null };
      const saved = link
        ? await coachApi.editLink(link.id, {
            name: name.trim(), expiresAt: ends === "date" ? `${endsOn}T23:59:59Z` : null, maxUses, packageId,
            payAndStart: joining && !!packageId, on, ...brings, programId,
          })
        : await coachApi.createLink({
            name: name.trim(), packageId, payAndStart: joining && !!packageId, maxUses, ...brings, programId: programId || null,
            expiresInDays: ends === "date" && endsOn ? Math.max(1, Math.ceil((Date.parse(`${endsOn}T23:59:59`) - Date.now()) / 86_400_000)) : null,
          });
      toast.success(!link ? `"${saved.name}" made` : on === (link.state !== "off") ? "Link saved" : on ? `"${saved.name}" works again` : `"${saved.name}" is off. People who asked through it stay.`);
      onsaved(saved);
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't save the link";
    } finally {
      saving = false;
    }
  }

  const field = "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-[15px] focus:outline-none focus:ring-1 focus:ring-ring";
</script>

<BottomSheet label={link ? "Edit link" : "New link"} {onclose} tall>
  <div class="flex flex-col gap-4 px-4 pb-2">
    <div>
      <h2 class="text-[17px] font-semibold">{link ? "Edit link" : "New link"}</h2>
      <p class="mt-1 text-[13px] text-muted-foreground">Each link opens your profile with Ask to be coached. Make one per place so you know where people came from.</p>
    </div>
    <label class="flex flex-col gap-1.5 text-[13px] font-medium">Name, only you see it
      <input class={field} bind:value={name} maxlength={80} placeholder="Instagram bio" />
    </label>
    <div class="flex flex-col gap-1.5">
      <span class="text-[13px] font-medium" id="link-pkg">Package to pick for them</span>
      {#if packages.length}
        <Select.Root type="single" value={pkg} onValueChange={(v) => (pkg = v)}>
          <Select.Trigger aria-labelledby="link-pkg" class="h-11 w-full">{pkgLabel(pkg)}</Select.Trigger>
          <Select.Content>
            <Select.Item value={NONE} label="None" />
            {#each packages as k (k.id)}<Select.Item value={k.id} label={pkgLabel(k.id)} />{/each}
          </Select.Content>
        </Select.Root>
      {:else}
        <p class="text-[13px] text-muted-foreground">No packages yet. You make them on the web, under Payments.</p>
        <Button variant="outline" class="h-10 self-start" href="{WEB_URL}/coaching/payments" target="_blank" rel="noopener">Open payments on the web</Button>
      {/if}
    </div>
    <div class="grid grid-cols-2 gap-2.5">
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] font-medium" id="link-ends">Ends</span>
        <Select.Root type="single" value={ends} onValueChange={(v) => (ends = v as "never" | "date")}>
          <Select.Trigger aria-labelledby="link-ends" class="h-11 w-full">{ends === "never" ? "Never" : "On a date"}</Select.Trigger>
          <Select.Content>
            <Select.Item value="never" label="Never" />
            <Select.Item value="date" label="On a date" />
          </Select.Content>
        </Select.Root>
      </div>
      <label class="flex flex-col gap-1.5 text-[13px] font-medium">Max people
        <input class={field} bind:value={max} inputmode="numeric" placeholder="No limit" />
      </label>
    </div>
    {#if ends === "date"}<DateField bind:value={endsOn} minIso={today} aria-label="Ends on" />{/if}
    <div class="flex flex-col gap-1.5">
      <span class="text-[13px] font-medium" id="link-program">Program</span>
      <Select.Root type="single" value={program} onValueChange={(v) => (program = v)}>
        <Select.Trigger aria-labelledby="link-program" class="h-11 w-full">{programLabel(program)}</Select.Trigger>
        <Select.Content>
          {#each programs as p (p.id)}<Select.Item value={p.id} label={p.label} />{/each}
          <Select.Item value={NONE} label="No program yet" />
        </Select.Content>
      </Select.Root>
      <span class="text-xs text-muted-foreground">Or "No program yet" to set one after they join.</span>
    </div>
    {#if program !== NONE}
      <div transition:reveal class="flex flex-col gap-1.5">
        <span class="text-[13px] font-medium" id="link-start">They start</span>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="link-start">
          {#each STARTS as [v, l] (v)}
            <button type="button" role="radio" aria-checked={start === v} class={chip(start === v)} onclick={() => (start = v)}>{l}</button>
          {/each}
        </div>
        {#if start === "date"}<div transition:reveal><DateField bind:value={startsOn} minIso={today} aria-label="Program starts on" /></div>{/if}
      </div>
    {/if}
    <div class="flex items-start justify-between gap-3 rounded-[10px] border border-border px-3.5 py-3">
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-medium">Join straight away</span>
        <span class="text-xs text-muted-foreground">
          {pkg !== NONE && !paymentsReady ? "A link with a package needs payments set up to join straight away." : !join ? "Off: you approve each request, as now." : pkg !== NONE ? "On: they pay for the package, then they're your client." : "On: they're your client as soon as they join."}
        </span>
      </span>
      <Switch checked={join} label="Join straight away" disabled={pkg !== NONE && !paymentsReady} onchange={(v: boolean) => (join = v)} />
    </div>
    {#if link}
      <Button variant="outline" class="h-11 self-start {link.state === 'off' ? '' : 'text-destructive'}" disabled={saving}
        onclick={() => void save(link.state === "off")}>{link.state === "off" ? "Switch on again" : "Switch this link off"}</Button>
    {/if}
    {#if error}<p class="text-[13px] text-destructive" role="alert">{error}</p>{/if}
  </div>
  {#snippet footer()}
    <div class="grid grid-cols-2 gap-2 pt-1">
      <Button variant="outline" class="h-12" onclick={onclose}>Cancel</Button>
      <Button class="h-12" disabled={saving} onclick={() => void save()}>{saving ? "Saving…" : link ? "Save" : "Create link"}</Button>
    </div>
  {/snippet}
</BottomSheet>
