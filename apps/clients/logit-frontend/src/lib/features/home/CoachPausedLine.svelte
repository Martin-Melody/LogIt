<!-- A coach paused coaching: Home says so too, not only the Coaching tab (J16 polish). The program keeps going.
     From the coach list the sync keeps (no call of its own: right after coaching ends, one would 404). -->
<script lang="ts">
  import { cachedCoaches } from "$lib/features/coaching/coachCache.svelte";

  const paused = $derived.by(() => {
    const c = cachedCoaches().find((x) => x.pausedUntil && Date.parse(x.pausedUntil) > Date.now());
    return c ? { name: c.name, until: new Date(c.pausedUntil!).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) } : null;
  });
</script>

{#if paused}
  <p role="status" class="rounded-xl bg-warning/10 px-3.5 py-3 text-[13px] leading-relaxed">
    {paused.name} paused coaching until {paused.until}. Your program keeps going; check-ins pause.
  </p>
{/if}
