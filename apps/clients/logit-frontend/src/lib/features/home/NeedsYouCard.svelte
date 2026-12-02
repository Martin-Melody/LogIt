<!-- A coach's Home (canvas row 1, "Proposed · Coach's Home"): what needs them today, the same items
     as the Coaching tab, only when there's something. Studio only. -->
<script lang="ts">
  const WEB_URL = import.meta.env.VITE_WEB_URL || "https://app.getlogit.app";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { authStore } from "$lib/api/authStore.svelte";
  import { Button } from "$lib/components/ui/button";
  import { popIn } from "$lib/transitions";
  import { Check } from "lucide-svelte";
  import { loadCoachToday } from "$lib/features/coaching/coachToday";

  type Item = { key: string; initial: string; title: string; line: string; action: string; href: string; web?: boolean; clientHref?: string; nudgedAtMs?: number };
  let items = $state<Item[]>([]);
  const nudgedWhen = (ms: number) => {
    const t = new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0 ? `today, ${t}` : days === 1 ? `yesterday, ${t}` : new Date(ms).toLocaleDateString(undefined, { weekday: "long" });
  };

  onMount(async () => {
    if (authStore.user?.tier !== "Studio") return;
    const t = await loadCoachToday(WEB_URL).catch(() => null);
    if (!t) return;
    const out: Item[] = [
      ...t.checkins.map((c) => ({ key: `c:${c.item.id}`, initial: c.name.charAt(0), title: `${c.name} sent a check-in`, line: c.line, action: "Look", href: `/clients/${c.item.clientUserId}`, clientHref: `/clients/${c.item.clientUserId}` })),
      ...t.reply.map((r) => ({ key: r.key, initial: r.title.charAt(0), title: r.title, line: r.nudgedAtMs ? `Nudged ${nudgedWhen(r.nudgedAtMs)}` : r.detail, action: r.button ?? "Reply", href: r.href, clientHref: r.clientHref, nudgedAtMs: r.nudgedAtMs })),
      // A client who left is acknowledged on the Coaching tab (Got it): Home opens it.
      ...[...t.decide, ...t.known].map((d) => ({ key: d.key, initial: d.title.charAt(0), title: d.title, line: d.detail, action: d.web ? "Check" : d.onTap ? "Open" : (d.button ?? "Open"), href: d.href, web: d.web, clientHref: d.clientHref })),
    ];
    items = out;
  });
</script>

{#if items.length}
  <section in:popIn class="rounded-2xl border border-border bg-card p-4" aria-label="Needs you">
    <h2 class="flex items-center gap-2 text-[17px] font-semibold">Needs you <span class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums">{items.length}</span></h2>
    <ul class="mt-1">
      {#each items.slice(0, 3) as x (x.key)}
        <li class="flex min-h-14 items-center gap-3 border-t border-border py-2 first:border-t-0">
          <!-- Mock-up F13 (round 27): the row opens the client; the button stays the quick action; lines wrap. -->
          <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" disabled={!x.clientHref} onclick={() => x.clientHref && void goto(x.clientHref)}>
            <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden="true">{x.initial.toUpperCase()}</span>
            <span class="min-w-0 flex-1">
              <span class="block text-[15px] font-medium leading-snug">{x.title}</span>
              {#if x.line}<span class="block text-[13px] leading-snug text-muted-foreground">{x.line}</span>{/if}
            </span>
          </button>
          {#if x.nudgedAtMs}
            <span class="flex h-10 shrink-0 items-center gap-1.5 px-2 text-[13px] text-muted-foreground"><Check class="size-3.5" aria-hidden="true" />Nudged</span>
          {:else if x.web}
            <Button size="sm" variant="outline" class="h-10" href={x.href} target="_blank" rel="noopener">{x.action}</Button>
          {:else}
            <Button size="sm" variant="outline" class="h-10" onclick={() => void goto(x.href)}>{x.action}</Button>
          {/if}
        </li>
      {/each}
    </ul>
    <Button variant="ghost" class="mt-1 h-11 w-full" onclick={() => void goto("/clients")}>Open Coaching{items.length > 3 ? ` · ${items.length - 3} more` : ""}</Button>
  </section>
{/if}
