<!-- New link / Edit link on the phone (canvas Hb4rzcNx34mo6QmE5WHNTu, B2): the web's options (LinkDialog) —
     a name only you see, the package to pick for them, when it ends, how many people, pay and start. -->
<script lang="ts">
  import { coachApi, type InviteLink } from "@logit/core/api/coachApi";
  import { formatMoney, type CoachPackage } from "@logit/core/domain/coachPayments";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import * as Select from "$lib/components/ui/select/index.js";
  import DateField from "$lib/components/ui/date-field";
  import Switch from "$lib/components/ui/switch/Switch.svelte";
  import { Button } from "$lib/components/ui/button";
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
  let payAndStart = $state(!!link?.payAndStart);
  let saving = $state(false);
  let error = $state<string | null>(null);

  const pkgLabel = (id: string) => {
    const k = packages.find((p) => p.id === id);
    return k ? `${k.name} · ${formatMoney(k.amountCents, k.currency)}${k.interval === "month" ? " a month" : ""}` : "None";
  };

  async function save(on = link?.state !== "off") {
    if (!name.trim()) return void (error = "Give the link a name.");
    if (ends === "date" && !endsOn) return void (error = "Pick the day it ends.");
    const maxUses = max.trim() ? Number(max) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return void (error = "Max people is a whole number, or empty for no limit.");
    saving = true;
    error = null;
    try {
      const packageId = pkg === NONE ? null : pkg;
      const saved = link
        ? await coachApi.editLink(link.id, {
            name: name.trim(), expiresAt: ends === "date" ? `${endsOn}T23:59:59Z` : null, maxUses, packageId,
            payAndStart: payAndStart && !!packageId, on,
          })
        : await coachApi.createLink({
            name: name.trim(), packageId, payAndStart: payAndStart && !!packageId, maxUses,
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
        <Select.Root type="single" value={pkg} onValueChange={(v) => { pkg = v; if (v === NONE) payAndStart = false; }}>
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
    <div class="flex items-start justify-between gap-3 rounded-[10px] border border-border px-3.5 py-3">
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-medium">Pay and start straight away</span>
        <span class="text-xs text-muted-foreground">
          {pkg === NONE ? "Pick a package first." : !paymentsReady ? "Needs payments set up on the web." : "Skips asking and the conversation. For a set program you sell to anyone, not one-to-one coaching."}
        </span>
      </span>
      <Switch checked={payAndStart} label="Pay and start straight away" disabled={pkg === NONE || !paymentsReady} onchange={(v: boolean) => (payAndStart = v)} />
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
