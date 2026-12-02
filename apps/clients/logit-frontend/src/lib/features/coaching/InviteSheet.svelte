<!-- Invite a client (canvas Hb4rzcNx34mo6QmE5WHNTu, B1 + B3): pick one of your links, show its QR (or full
     screen, to scan in person), share or copy it, change its options, or invite by username. The links are
     the web's (Invite links): they open your profile with Ask to be coached, made with the same options. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import QRCode from "qrcode";
  import { Capacitor } from "@capacitor/core";
  import { Copy, Maximize2, Plus, Share2, X } from "lucide-svelte";
  import { apiClient, ApiError } from "@logit/core/api/client";
  import { coachApi, linkUrl, type InviteLink, type SentInvite } from "@logit/core/api/coachApi";
  import { coachPaymentsApi } from "@logit/core/api/coachPaymentsApi";
  import type { CoachPackage } from "@logit/core/domain/coachPayments";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import LinkSheet from "./LinkSheet.svelte";
  import { Button } from "$lib/components/ui/button";
  import { chip, addButton } from "$lib/components/ui/choice";
  import { toast } from "$lib/components/ui/sonner/index";
  import { backDismiss } from "$lib/components/sheet/sheet";
  import { authStore } from "$lib/api/authStore.svelte";
  import { reveal } from "$lib/transitions";

  const { onclose }: { onclose: () => void } = $props();

  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  const MARKETING_URL = import.meta.env.VITE_MARKETING_URL || "https://getlogit.app";
  const me = $derived(authStore.user);
  const coachName = $derived(me?.displayName || me?.username || "");

  let links = $state<InviteLink[]>([]);
  let packages = $state<CoachPackage[]>([]);
  let paymentsReady = $state(false);
  let sent = $state<SentInvite[]>([]);
  let picked = $state<string | null>(null);
  let error = $state<string | null>(null);
  let qr = $state<string | null>(null);
  let bigQr = $state<string | null>(null);
  let full = $state(false);
  let editing = $state<{ link: InviteLink | null } | null>(null);
  let username = $state("");
  let inviting = $state(false);
  let inviteError = $state<string | null>(null);
  let busyId = $state<string | null>(null);

  // Links people can still use; the one picked stays listed even if it filled up.
  const shown = $derived(links.filter((l) => l.state === "active" || l.id === picked));
  const link = $derived(links.find((l) => l.id === picked) ?? null);
  const url = $derived(link ? linkUrl(link, me?.username ?? "", { webOrigin: WEB_URL, marketingUrl: MARKETING_URL, selfHosted: apiClient.isSelfHosted() }) : null);
  const shortUrl = $derived(url?.replace(/^https?:\/\//, "") ?? "");

  onMount(async () => {
    try {
      const [l, payments, s] = await Promise.all([
        coachApi.listLinks(),
        coachPaymentsApi.overview().catch(() => null),
        coachApi.listSentInvites().catch(() => [] as SentInvite[]),
      ]);
      packages = payments?.packages.filter((p) => !p.hidden) ?? [];
      paymentsReady = payments?.account.ready ?? false;
      sent = s;
      // A coach's first time here gets a link made for them, as before.
      links = l.some((x) => x.state === "active") ? l : [...l, await coachApi.createLink({ name: "My invite link" })];
      picked = (links.find((x) => x.state === "active" && !x.packageId) ?? links.find((x) => x.state === "active"))?.id ?? null;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load your links";
    }
  });

  $effect(() => {
    const u = url;
    qr = bigQr = null;
    if (!u) return;
    void QRCode.toDataURL(u, { margin: 1, width: 400, color: { dark: "#1c1f26", light: "#f0f2f5" } }).then((d) => { if (u === url) qr = d; });
    void QRCode.toDataURL(u, { margin: 2, width: 720, color: { dark: "#1c1f26", light: "#f0f2f5" } }).then((d) => { if (u === url) bigQr = d; });
  });

  function line(l: InviteLink): string {
    const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    if (l.state === "full") return `Full · ${l.joined} joined`;
    return [
      l.packageName ? (l.payAndStart ? `Pay and start · ${l.packageName}` : l.packageName) : "No package",
      l.expiresAt ? `ends ${fmt(l.expiresAt)}` : "never ends",
      l.maxUses ? `max ${l.maxUses}` : "no limit",
      `${l.joined} joined`,
    ].join(" · ");
  }

  async function share() {
    if (!url) return;
    const text = `Here's my coaching link on LogIt:`;
    try {
      if (Capacitor.isNativePlatform()) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: "Train with me on LogIt", text, url, dialogTitle: "Share your link" });
      } else if (typeof navigator.share === "function") {
        await navigator.share({ title: "Train with me on LogIt", text, url });
      } else {
        await copy();
      }
    } catch {
      // Cancelled.
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied. Paste it to your client.");
    } catch {
      // Agent round 24: a refused clipboard left the coach with nothing; the link is on screen to select.
      toast("Copy didn't work here. Press and hold the link to copy it.");
    }
  }

  function saved(l: InviteLink) {
    links = links.some((x) => x.id === l.id) ? links.map((x) => (x.id === l.id ? l : x)) : [...links, l];
    // A link switched off can't be shared: back to another one.
    picked = l.state === "active" ? l.id : (links.find((x) => x.state === "active")?.id ?? null);
    editing = null;
  }

  async function invite(e: Event) {
    e.preventDefault();
    const name = username.trim().replace(/^@/, "");
    if (!name) return;
    inviting = true;
    inviteError = null;
    try {
      await coachApi.inviteClient(name);
      username = "";
      toast.success(`Invite sent to @${name}`);
      sent = await coachApi.listSentInvites().catch(() => sent);
    } catch (e) {
      inviteError = e instanceof ApiError ? e.message : "Couldn't send the invite. Check the username.";
    } finally {
      inviting = false;
    }
  }

  async function cancelInvite(inv: SentInvite) {
    busyId = inv.relationshipId;
    try {
      await coachApi.revokeRelationship(inv.relationshipId);
      sent = sent.filter((x) => x.relationshipId !== inv.relationshipId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't cancel it");
    } finally {
      busyId = null;
    }
  }
</script>

<BottomSheet label="Invite a client" {onclose} tall>
  <div class="flex flex-col pb-2">
    <div class="flex items-center justify-between px-4">
      <h2 class="text-[17px] font-semibold">Invite a client</h2>
      <button type="button" class="-mr-2.5 flex size-11 items-center justify-center text-muted-foreground" aria-label="Close" onclick={onclose}><X class="size-5" /></button>
    </div>

    {#if error}
      <p class="px-4 py-2 text-sm text-destructive" role="alert">{error}</p>
    {:else if !links.length}
      <p class="px-4 py-6 text-sm text-muted-foreground">Getting your link…</p>
    {:else}
      <div role="radiogroup" aria-label="Which link" class="flex gap-2 overflow-x-auto px-4 pb-3 pt-1" data-no-sheet-drag>
        {#each shown as l (l.id)}
          <button type="button" role="radio" aria-checked={l.id === picked} class={chip(l.id === picked, "h-10")} onclick={() => (picked = l.id)}>{l.name}</button>
        {/each}
        <button type="button" class={addButton + " h-10 rounded-full"} onclick={() => (editing = { link: null })}><Plus class="size-4" aria-hidden="true" />New link</button>
      </div>

      {#if link && url}
        <div class="flex flex-col items-center gap-2.5 px-4">
          {#if qr}
            <img in:reveal src={qr} alt="QR code for your link {link.name}" class="size-56 rounded-xl" />
          {:else}
            <div class="size-56 rounded-xl bg-muted" aria-hidden="true"></div>
          {/if}
          <p class="select-all break-all text-center font-mono text-[13px] text-muted-foreground">{shortUrl}</p>
        </div>

        <div class="mx-4 mt-3 flex items-center gap-2.5 rounded-[10px] bg-muted px-3 py-2">
          <span class="min-w-0 flex-1 text-[13px] text-muted-foreground">{line(link)}</span>
          <Button variant="outline" size="sm" class="h-9" onclick={() => (editing = { link })}>Edit</Button>
        </div>

        <div class="grid grid-cols-2 gap-2 px-4 pt-3">
          <Button class="h-12 text-[15px]" onclick={() => void share()}><Share2 class="size-4" aria-hidden="true" />Share</Button>
          <Button variant="outline" class="h-12 text-[15px]" onclick={() => void copy()}><Copy class="size-4" aria-hidden="true" />Copy</Button>
          <Button variant="outline" class="col-span-2 h-12 text-[15px]" disabled={!bigQr} onclick={() => (full = true)}><Maximize2 class="size-4" aria-hidden="true" />Show QR full screen</Button>
        </div>
      {/if}
    {/if}

    <p class="px-4 pb-1.5 pt-6 text-xs font-medium uppercase tracking-wide text-muted-foreground">Or invite by username</p>
    <form class="flex gap-2 px-4" onsubmit={invite}>
      <input type="text" aria-label="Client's username" placeholder="Client's username" bind:value={username} autocapitalize="none" autocomplete="off"
        class="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-[15px] focus:outline-none focus:ring-1 focus:ring-ring" />
      <Button type="submit" variant="secondary" class="h-11" disabled={inviting || !username.trim()}>Invite</Button>
    </form>
    {#if inviteError}<p class="px-4 pt-1.5 text-sm text-destructive" role="alert">{inviteError}</p>{/if}

    {#if sent.length}
      <p class="px-4 pb-1 pt-5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Sent · {sent.length}</p>
      <ul class="divide-y divide-border">
        {#each sent as inv (inv.relationshipId)}
          <li class="flex min-h-13 items-center gap-3 px-4 py-1.5">
            <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium">{inv.client.displayName || `@${inv.client.username}`}</span><span class="block text-[13px] text-muted-foreground">Waiting since {new Date(inv.createdAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span></span>
            <Button size="sm" variant="outline" class="h-9" disabled={busyId === inv.relationshipId} onclick={() => void cancelInvite(inv)}>Cancel invite</Button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</BottomSheet>

{#if editing}
  <LinkSheet link={editing.link} {packages} {paymentsReady} onsaved={saved} onclose={() => (editing = null)} />
{/if}

{#if full && bigQr && link}
  <!-- B3: light, whatever the theme, so another phone's camera reads it in a dim gym. -->
  <div transition:fade={{ duration: 150 }} use:backDismiss={() => (full = false)} role="dialog" aria-modal="true" aria-label="Your QR code"
    class="fixed inset-0 z-[60] flex flex-col items-center bg-[#f0f2f5] px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-[#1c1f26]">
    <button type="button" class="flex size-11 items-center justify-center self-start" aria-label="Close" onclick={() => (full = false)}><X class="size-6" /></button>
    <span class="mt-4 flex size-16 items-center justify-center rounded-full bg-[#1c1f26] text-2xl font-semibold text-[#f0f2f5]" aria-hidden="true">{coachName.charAt(0).toUpperCase()}</span>
    <p class="mt-3.5 text-[22px] font-bold tracking-tight">{coachName}</p>
    <p class="mt-1 text-[15px] text-[#4a505c]">Scan to ask {coachName.split(" ")[0]} to coach you</p>
    <img src={bigQr} alt="QR code for your link {link.name}" class="mt-8 aspect-square w-full max-w-[300px]" />
    <p class="mt-6 break-all text-center font-mono text-sm text-[#4a505c]">{shortUrl}</p>
    <p class="mt-1.5 text-[13px] text-[#4a505c]">Link: {link.name}</p>
    <p class="mt-auto text-center text-[13px] leading-relaxed text-[#4a505c]">Their phone camera opens your profile. They tap Ask to be coached, or sign up first if they're new.</p>
  </div>
{/if}
