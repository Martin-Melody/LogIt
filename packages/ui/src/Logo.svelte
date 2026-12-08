<!--
  The LogIt mark: three weight plates stacked slightly off-centre, the top one in Plan Blue.
  Same geometry as scripts/brandMark.mjs (MAIN, cropped to TIGHT), which makes the app icons,
  splash and favicons. `size` is its height; it's a little wider than tall.
  The greys go one step darker on a light page so the plates don't fade into it; pass
  tone="dark" for a mark on a fixed dark background (the app-icon tile) whatever the theme.
  Pass `label` when the mark stands alone (it then gets role="img"); leave it out next to
  the word "LogIt", where it is decoration.
-->
<script lang="ts">
  type Props = { size?: number; label?: string; tone?: "auto" | "dark"; class?: string };
  let { size = 28, label, tone = "auto", class: className = "" }: Props = $props();
</script>

<svg
  width={Math.round((size * 184) / 152)}
  height={size}
  viewBox="36 52 184 152"
  class="logo {className}"
  class:on-dark={tone === "dark"}
  role={label ? "img" : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : "true"}
>
  <path class="s1" d="M39 153V175A80 25.6 0 0 0 199 175V153Z" />
  <ellipse class="t1" cx="119" cy="153" rx="80" ry="25.6" />
  <path class="s2" d="M57 117V139A80 25.6 0 0 0 217 139V117Z" />
  <ellipse class="t2" cx="137" cy="117" rx="80" ry="25.6" />
  <path fill="#0090c8" d="M41 81V103A80 25.6 0 0 0 201 103V81Z" />
  <ellipse fill="#00bcff" cx="121" cy="81" rx="80" ry="25.6" />
  <ellipse fill="#0e0e10" cx="121" cy="81" rx="16" ry="5.12" />
</svg>

<style>
  .logo { --t1: #5a6068; --s1: #33373d; --t2: #8f959e; --s2: #5a6068; flex: none; }
  :global(.dark) .logo,
  .logo.on-dark { --t1: #8f959e; --s1: #5a6068; --t2: #b4bac3; --s2: #8f959e; }
  .t1 { fill: var(--t1); }
  .s1 { fill: var(--s1); }
  .t2 { fill: var(--t2); }
  .s2 { fill: var(--s2); }
</style>
