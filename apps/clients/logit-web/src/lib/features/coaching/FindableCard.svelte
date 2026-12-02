<!-- Round 28 (mock-up approved 2 Dec): "Let people find you" on the coaching profile. New accounts start
  private, which hides a coach from the web; one switch makes the account public and shows it on
  getlogit.app. Off again puts the account back to private. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { apiClient } from "@logit/core/api/client";
  import { socialApi, type SocialSettings } from "@logit/core/api/socialApi";
  import { Switch } from "$lib/components/ui/switch";
  import { toast } from "$lib/components/ui/sonner";

  const username = apiClient.getUser()?.username ?? "";
  let settings = $state<SocialSettings | null>(null);
  let selfHosted = $state(false);
  let busy = $state(false);

  onMount(() => {
    void socialApi.getSettings().then((s) => (settings = s), () => {});
    void apiClient.getRegistrationInfo().then((r) => (selfHosted = !!r?.selfHosted), () => {});
  });

  // Older and self-hosted servers have no web profile: there, findable is a public account.
  const web = $derived(!selfHosted && settings?.showOnWeb !== undefined);
  const on = $derived(!!settings && !settings.isPrivate && (!web || !!settings.showOnWeb));

  async function set(v: boolean) {
    if (!settings) return;
    const before = settings;
    busy = true;
    const change: Partial<SocialSettings> = v ? { isPrivate: false, ...(web ? { showOnWeb: true } : {}) } : { isPrivate: true, ...(web ? { showOnWeb: false } : {}) };
    settings = { ...settings, ...change };
    try {
      settings = await socialApi.updateSettings(change);
      toast.success(v ? "People can find you now" : "Only people with your invite link can ask now");
    } catch (e) {
      settings = before;
      toast.error(e instanceof Error ? e.message : "Couldn't save that");
    } finally {
      busy = false;
    }
  }
</script>

{#if settings}
  <section class="flex flex-col gap-3 rounded-xl border border-border px-5 py-4" aria-labelledby="findable-title">
    <div class="flex items-start justify-between gap-4">
      <span class="flex flex-col gap-1">
        <span id="findable-title" class="text-[15px] font-semibold">Let people find you</span>
        <span class="text-[13px] leading-[19px] text-muted-foreground">
          {web ? `Your profile shows on getlogit.app/@${username} and in LogIt's search, with Ask to be coached.` : "Your profile shows in LogIt's search, with Ask to be coached."}
          Without it, only people with your invite link can ask.
        </span>
      </span>
      <Switch class="mt-0.5 shrink-0" checked={on} disabled={busy} onCheckedChange={(v) => void set(v)} aria-labelledby="findable-title" />
    </div>
    <div class="flex flex-col gap-1 rounded-lg bg-muted/60 px-3 py-2.5 text-[13px] leading-[19px] text-foreground/80">
      <span class="font-semibold">What changes</span>
      <span>· Your account becomes public: anyone in LogIt can see your posts and follow you without asking.</span>
      <span>· Your workouts, food and body stats stay as they are in Privacy.</span>
      <span>· Turn it off any time, here or in Settings › Privacy.</span>
    </div>
  </section>
{/if}
