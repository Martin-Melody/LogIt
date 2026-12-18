<script lang="ts">
  import { connectionStatus, type ConnectionState } from "@logit/core/api/connectionStatus.svelte";

  /** `word`: also say it in words when the dot isn't green (Home's header has no text beside it). */
  const { word = false }: { word?: boolean } = $props();

  const DOT: Record<ConnectionState, { color: string; label: string; short: string }> = {
    connected:    { color: "bg-success",           label: "Connected", short: "" },
    disconnected: { color: "bg-destructive",             label: "Can't reach server", short: "Offline" },
    unknown:      { color: "bg-muted-foreground/40", label: "Connection unknown", short: "Not checked" },
  };

  const dot = $derived(DOT[connectionStatus.state]);
</script>

<span class="inline-flex items-center gap-1.5" title={dot.label}>
  <span role="img" aria-label={dot.label} class="inline-block h-2 w-2 rounded-full shrink-0 {dot.color}"></span>
  {#if word && dot.short}<span class="text-xs text-muted-foreground">{dot.short}</span>{/if}
</span>
