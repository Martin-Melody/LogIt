<!-- A coach's invite link made to be read aloud: the address small, the code large with wide spacing and grouped
     (K7M4-Q9XH). Falls back to the plain address when there's no /c/ code in it. -->
<script lang="ts">
  let { url, class: cls = "" }: { url: string; class?: string } = $props();
  const parts = $derived(url.replace(/^https?:\/\//, "").match(/^(.*\/c\/)(.+)$/));
</script>

<span class="flex min-w-0 flex-col gap-0.5 {cls}">
  {#if parts}
    <span class="truncate text-xs text-muted-foreground">{parts[1]}</span>
    <span class="select-all text-[22px] font-semibold leading-tight tracking-[0.14em] tabular-nums">{decodeURIComponent(parts[2]!)}</span>
  {:else}
    <span class="select-all break-all font-mono text-[13px]">{url.replace(/^https?:\/\//, "")}</span>
  {/if}
</span>
