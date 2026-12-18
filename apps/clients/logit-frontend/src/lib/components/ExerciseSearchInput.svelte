<script lang="ts">
  import type { Exercise } from "@logit/core/domain/exercise";
  import { matchTypedExercise } from "@logit/core/import/matchExercises";
  import { getExerciseRepo } from "$lib/data/repoProvider";

  const {
    placeholder = "Search or add exercise…",
    disabled = false,
    autofocus = false,
    clearOnConfirm = false,
    onConfirm,
  } = $props<{
    placeholder?: string;
    disabled?: boolean;
    autofocus?: boolean;
    /** Lists that collect several lifts: empty the box after each pick. */
    clearOnConfirm?: boolean;
    onConfirm: (selection: { name: string; exerciseId?: string }) => void;
  }>();

  let query = $state("");
  let results = $state<Exercise[]>([]);
  let open = $state(false);
  let activeIndex = $state(-1);
  let inputEl = $state<HTMLInputElement | null>(null);

  $effect(() => {
    if (autofocus) queueMicrotask(() => inputEl?.focus());
  });

  async function search(q: string) {
    if (!q.trim()) { results = []; return; }
    let found = await getExerciseRepo().list({ query: q, limit: 40 });
    // "Weighted dip" is the library's Dips: offer it too (the same match the pick uses afterwards).
    const plain = q.replace(/\bweighted\b/i, "").trim();
    if (plain && plain !== q.trim()) {
      const more = await getExerciseRepo().list({ query: plain, limit: 40 });
      const hit = matchTypedExercise(q.trim(), more);
      const lift = hit && more.find((e) => e.id === hit.id);
      if (lift && !found.some((e) => e.id === lift.id)) found = [lift, ...found];
    }
    // The exact name first, then names that start with it: "Squat" came last, under Belt Squat (round 29).
    const t = q.trim().toLowerCase();
    const rank = (n: string) => (n.toLowerCase() === t ? 0 : n.toLowerCase().startsWith(t) ? 1 : 2);
    results = [...found].sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 8);
  }

  // Just picked: no "Add …" for the name now in the box (round 30, Jess: after Overhead Press was added it
  // still offered 'Add "Overhead Press"').
  let picked = $state(false);
  const showAddNew = $derived(
    !picked &&
    query.trim().length > 0 &&
    !results.some((r) => r.name.toLowerCase() === query.trim().toLowerCase()),
  );

  function confirm(name: string, exerciseId?: string) {
    query = clearOnConfirm ? "" : name;
    picked = true;
    open = false;
    results = [];
    activeIndex = -1;
    onConfirm({ name, exerciseId });
  }

  function selectResult(ex: Exercise) {
    confirm(ex.name, ex.id);
  }

  function confirmNew() {
    const name = query.trim();
    if (name) confirm(name);
  }

  function onInput() {
    picked = false;
    open = true;
    activeIndex = -1;
    void search(query);
  }

  function onKeydown(e: KeyboardEvent) {
    const total = results.length + (showAddNew ? 1 : 0);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, total - 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < results.length) {
        selectResult(results[activeIndex]!);
      } else if (showAddNew && activeIndex === results.length) {
        confirmNew();
      } else if (query.trim()) {
        confirmNew();
      }
    } else if (e.key === "Escape") {
      open = false;
    }
  }

  function onFocus() {
    if (query.trim()) { open = true; void search(query); }
  }

  function onBlur() {
    setTimeout(() => { open = false; }, 150);
  }

  export function getValue() { return query.trim(); }
  export function clear() { query = ""; results = []; open = false; }
</script>

<div class="relative w-full">
  <input
    bind:this={inputEl}
    class="h-10 w-full rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
    type="text"
    aria-label="Exercise"
    {placeholder}
    {disabled}
    bind:value={query}
    oninput={onInput}
    onkeydown={onKeydown}
    onfocus={onFocus}
    onblur={onBlur}
  />

  {#if open && results.length > 0}
    <ul class="absolute z-50 w-full mt-1 rounded-lg border border-border bg-background shadow-lg overflow-hidden max-h-56 overflow-y-auto">
      {#each results as ex, i (ex.id)}
        <li>
          <button
            type="button"
            class="w-full px-3 py-2 text-sm text-left transition-colors {activeIndex === i ? 'bg-muted' : 'hover:bg-muted'}"
            onclick={() => selectResult(ex)}
          >
            {ex.name}
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if showAddNew}
    <!--
      Use onpointerdown + preventDefault so this fires before the keyboard dismisses
      and before the input blur can cause a layout shift that would move this button.
    -->
    <button
      type="button"
      class="mt-1 w-full rounded-md border border-dashed border-border px-3 py-2 text-sm text-left text-muted-foreground hover:bg-muted transition-colors"
      onpointerdown={(e) => { e.preventDefault(); confirmNew(); }}
    >
      Add "<span class="text-foreground font-medium">{query.trim()}</span>"
    </button>
  {/if}
</div>
