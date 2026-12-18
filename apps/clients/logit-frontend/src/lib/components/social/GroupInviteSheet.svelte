<!-- Invite to a group (design canvas G15, G10): Send to people you chat with or follow (an invite
     card in your chat with them, which lets them join straight away), or share the link and QR
     for the gym wall. Members already in the group aren't listed. -->
<script lang="ts">
  import { Separator } from "$lib/components/ui/separator/index.js";
  import { Skeleton } from "$lib/components/ui/skeleton/index.js";
  import { Copy, QrCode, Share2 } from "lucide-svelte";
  import { toast } from "svelte-sonner";
  import QRCode from "qrcode";
  import { Capacitor } from "@capacitor/core";
  import { dmApi } from "@logit/core/api/dmApi";
  import { groupInviteCard, groupLink, groupsApi } from "@logit/core/api/groupsApi";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import PeoplePicker from "./PeoplePicker.svelte";
  import { reveal } from "$lib/transitions";

  const { groupId, name, code, onclose }: { groupId: string; name: string; code: string; onclose: () => void } = $props();

  let showQr = $state(false);
  let qr = $state<string | null>(null);
  const link = $derived(code ? groupLink(code) : "");
  const native = Capacitor.isNativePlatform();
  const canShare = native || (typeof navigator !== "undefined" && typeof navigator.share === "function");
  const message = $derived(`Join ${name} on LogIt: ${link}`);

  // An invite card in your chat with them; never to members already.
  const send = (username: string) => dmApi.send({ username }, crypto.randomUUID(), "", { card: groupInviteCard(groupId) }).then(() => {});
  const members = async () => (await groupsApi.members(groupId)).map((m) => m.user.username);

  async function toggleQr() {
    showQr = !showQr;
    if (showQr && !qr) qr = await QRCode.toDataURL(link, { margin: 1, width: 400, color: { dark: "#1c1f26", light: "#ffffff" } });
  }

  async function share() {
    try {
      if (native) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: name, text: message, dialogTitle: `Invite to ${name}` });
      } else await navigator.share({ title: name, text: message });
    } catch {
      // Cancelled.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast("Link copied");
    } catch {
      toast("Couldn't copy. Select the link and copy it yourself.");
    }
  }
</script>

<BottomSheet label="Invite to {name}" {onclose} tall>
  <div class="flex flex-col gap-3 px-4 pb-3">
    <h2 class="text-[19px] font-semibold">Invite to {name}</h2>
    <PeoplePicker onsend={send} skip={members} empty={code ? "People you chat with or follow show here. Or share the link below." : "People you chat with or follow show here."} />
    <!-- The server only gives the link to organisers, moderators and members of Open groups. -->
    {#if code}
    <div class="flex items-center gap-2.5 text-[12px] text-muted-foreground"><Separator class="flex-1" />or share the link<Separator class="flex-1" /></div>
    {#if showQr}
      <div transition:reveal class="flex flex-col items-center gap-2">
        {#if qr}<img src={qr} alt="QR code to join {name}" class="size-[200px] rounded-2xl bg-white p-2" />{:else}<Skeleton class="size-[200px] rounded-2xl" />{/if}
        <span class="text-[13px] text-muted-foreground">Print it for the wall, or let them scan it</span>
      </div>
    {/if}
    <div class="grid {canShare ? 'grid-cols-3' : 'grid-cols-2'} gap-2">
      <button type="button" aria-pressed={showQr} class="flex h-11 items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium" onclick={toggleQr}><QrCode class="size-4" />QR code</button>
      {#if canShare}<button type="button" class="flex h-11 items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium" onclick={share}><Share2 class="size-4" />Share</button>{/if}
      <button type="button" class="flex h-11 items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium" onclick={copy}><Copy class="size-4" />Copy</button>
    </div>
    <p class="text-[12px] leading-snug text-muted-foreground">Send puts an invite in your chat with them (in their requests if they don't follow you). Anyone with the link or QR can join.</p>
    {:else}
    <p class="text-[12px] leading-snug text-muted-foreground">Send puts an invite in your chat with them (in their requests if they don't follow you). Only organisers and moderators can share the link.</p>
    {/if}
  </div>
</BottomSheet>
