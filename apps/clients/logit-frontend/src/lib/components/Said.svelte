<script lang="ts">
  // Text drawn short for the eye ("P 13") and read in full by a screen reader ("protein 13 g").
  const { text, say }: { text: string; say: string } = $props();
</script>

<span aria-hidden="true">{text}</span><span class="sr-only">{say}</span>
