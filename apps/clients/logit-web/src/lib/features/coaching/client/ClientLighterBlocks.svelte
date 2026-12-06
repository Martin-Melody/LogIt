<!-- Lighter blocks on a client (mock-up "How hard was that?", board 7): the coach sets a training block that plans
     some lifts, or all, at a % for a while; the client's phone plans with it and can't change it. Blocks the
     client tagged themselves show too (when they share their workouts), so the coach knows why numbers dropped. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { replaceState } from "$app/navigation";
  import * as Dialog from "$lib/components/ui/dialog";
  import * as ToggleGroup from "$lib/components/ui/toggle-group/index.js";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { Switch } from "$lib/components/ui/switch";
  import { DateField } from "$lib/components/ui/date-field";
  import { Skeleton } from "$lib/components/ui/skeleton";
  import { toast } from "$lib/components/ui/sonner";
  import XIcon from "@lucide/svelte/icons/x";
  import NamePicker from "$lib/features/plan/NamePicker.svelte";
  import { loadExerciseIndex, type ExerciseIndex } from "$lib/features/plan/exerciseIndex";
  import { apiClient } from "@logit/core/api/client";
  import { syncApi } from "@logit/core/api/syncApi";
  import type { TrainingBlockTag, TrainingBlockTagReason } from "@logit/core/domain/trainingBlockTag";
  import { groupLabel, lighterGroups, lighterTags, type LighterGroup } from "@logit/core/domain/lighterGroups";

  // onchange: the next workout above plans with these, so it reloads (B62).
  const { clientId, name, onchange }: { clientId: string; name: string; onchange?: () => void } = $props();

  let tags = $state<TrainingBlockTag[] | null>(null);
  let failed = $state(false);
  const me = apiClient.getUser();
  const groups = $derived(tags ? lighterGroups(tags, Date.now()) : []);

  async function load() {
    try {
      const { blocks } = await syncApi.pullTrainingBlocks(0, clientId);
      tags = blocks.flatMap((r) => {
        if (r.deletedAtMs || !r.dataJson) return [];
        try { return [JSON.parse(r.dataJson) as TrainingBlockTag]; } catch { return []; }
      });
    } catch {
      failed = true;
      tags = [];
    }
  }
  onMount(() => void load());

  const fmt = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const mine = (g: LighterGroup) => !!me && g.setBy?.coachId === me.id;
  function status(g: LighterGroup): string {
    const now = Date.now();
    if (g.startMs > now) return `Starts ${fmt(g.startMs)}`;
    if (g.endMs !== undefined && g.endMs <= now) return `Ended ${fmt(g.endMs)}`;
    return "On now";
  }
  function what(g: LighterGroup): string {
    const lifts = g.allLifts ? "Every lift" : g.lifts.map((l) => l.name).join(", ");
    const ramp = g.rampToFull && g.endMs !== undefined ? `, building back up: full weight after ${fmt(g.endMs)}` : g.endMs !== undefined ? ` until ${fmt(g.endMs)}` : ", until they're back";
    return `${lifts} at ${g.loadPct}%${ramp}`;
  }

  async function push(rows: TrainingBlockTag[], deletedIds: string[] = []) {
    const now = Date.now();
    await syncApi.pushTrainingBlocks([
      ...rows.map((t) => ({ id: t.id, createdAtMs: t.createdAtMs, updatedAtMs: t.updatedAtMs ?? now, dataJson: JSON.stringify(t), deletedAtMs: null })),
      ...deletedIds.map((id) => ({ id, createdAtMs: now, updatedAtMs: now, dataJson: null, deletedAtMs: now })),
    ] as Parameters<typeof syncApi.pushTrainingBlocks>[0], clientId);
  }

  async function endNow(g: LighterGroup) {
    const now = Date.now();
    try {
      await push(g.tags.map((t) => ({ ...t, endMs: Math.max(t.startMs + 1, now), updatedAtMs: now })));
      toast.success(`${groupLabel(g)} ended. ${name}'s plans are back to full.`);
      await load();
      onchange?.();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't end it"); }
  }

  // ── The form ────────────────────────────────────────────────────────────
  let open = $state(false);
  let editing = $state<LighterGroup | null>(null);
  const REASONS: [TrainingBlockTagReason, string][] = [["injury", "Injury"], ["tempo-technique-change", "Changing technique"], ["other", "Other"]];
  const isoOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const msOf = (iso: string, end: boolean) => new Date(`${iso}T${end ? "23:59:59.999" : "00:00:00.000"}`).getTime();
  let reason = $state<TrainingBlockTagReason>("injury");
  let note = $state("");
  let scope = $state<"some" | "all">("some");
  let lifts = $state<{ id?: string; name: string }[]>([]);
  let pct = $state("70");
  let startIso = $state(isoOf(Date.now()));
  let untilBack = $state(false);
  let endIso = $state(isoOf(Date.now() + 14 * 86_400_000));
  let ramp = $state(true);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let index = $state<ExerciseIndex | null>(null);

  // From the program's ⋯ menu (round 29: Niamh looked there first): ?lighter=new opens the form once.
  $effect(() => {
    if (page.url.searchParams.get("lighter") !== "new") return;
    openForm(null);
    const u = new URL(page.url); u.searchParams.delete("lighter");
    replaceState(u, {});
  });

  function openForm(g: LighterGroup | null) {
    editing = g;
    reason = g?.reason ?? "injury"; note = g?.note ?? ""; scope = g?.allLifts ? "all" : "some";
    lifts = g ? [...g.lifts] : []; pct = String(g?.loadPct ?? 70);
    startIso = isoOf(g?.startMs ?? Date.now()); untilBack = g ? g.endMs === undefined : false;
    endIso = isoOf(g?.endMs ?? Date.now() + 14 * 86_400_000); ramp = g ? g.rampToFull : true; error = null;
    open = true;
    if (!index) void loadExerciseIndex([]).then((i) => (index = i), () => {});
  }

  async function save() {
    if (!me) return;
    if (scope === "some" && !lifts.length) return void (error = "Add a lift, or pick All lifts.");
    if (reason === "other" && !note.trim()) return void (error = "Say what it's for.");
    if (!untilBack && endIso <= startIso) return void (error = "The end comes after the start.");
    busy = true;
    error = null;
    try {
      const rows = lighterTags({
        reason, note, allLifts: scope === "all", lifts, loadPct: Number(pct),
        startMs: msOf(startIso, false), endMs: untilBack ? undefined : msOf(endIso, true), rampToFull: !untilBack && ramp,
      }, { groupId: editing?.id.startsWith("tbg") ? editing.id : undefined, setBy: { coachId: me.id, name: me.displayName || me.username }, now: Date.now() });
      await push(rows, editing?.tags.map((t) => t.id) ?? []);
      toast.success(`${name}'s ${scope === "all" ? "lifts" : lifts.length === 1 ? lifts[0]!.name : `${lifts.length} lifts`} at ${pct}%. Their phone plans with it from the next sync.`);
      open = false;
      await load();
      onchange?.();
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't save it";
    } finally {
      busy = false;
    }
  }

  const chip = "h-8 rounded-full px-3 text-[13px] data-[state=on]:border-primary! data-[state=on]:bg-primary! data-[state=on]:text-primary-foreground!";
</script>

<div class="flex flex-col gap-3">
  {#if tags === null}
    <Skeleton class="h-20 w-full rounded-[10px]" />
  {:else}
    {#if failed}<p class="text-[13px] text-muted-foreground">Couldn't load what {name} has lighter.</p>{/if}
    {#each groups as g (g.id)}
      <div class="flex flex-col gap-1.5 rounded-[10px] border border-border bg-card px-4 py-3">
        <div class="flex items-center gap-2">
          <span class="flex-1 font-semibold">{groupLabel(g)}</span>
          <span class="rounded-full border px-2 py-0.5 text-[11px] {status(g) === 'On now' ? 'border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-300' : 'border-border text-muted-foreground'}">{status(g)}</span>
        </div>
        <p class="text-[13px]">{what(g)}</p>
        <p class="text-xs text-muted-foreground">{mine(g) ? `Set by you on ${fmt(g.startMs)}` : g.setBy ? `Set by ${g.setBy.name}` : `Set by ${name}`} · applies to your program's weights and %1RM sets</p>
        {#if mine(g) && !status(g).startsWith("Ended")}
          <div class="flex gap-2 pt-1">
            <Button variant="outline" size="sm" onclick={() => openForm(g)}>Edit</Button>
            {#if status(g) === "On now"}<Button variant="outline" size="sm" onclick={() => void endNow(g)}>End now</Button>{/if}
          </div>
        {/if}
      </div>
    {:else}
      <p class="text-[13px] text-muted-foreground">None.</p>
    {/each}
    <Button class="self-start" onclick={() => openForm(null)}>Lighten some lifts</Button>
  {/if}
</div>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90svh] overflow-y-auto sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{editing ? groupLabel(editing) : "Lighter for a while"}</Dialog.Title>
      <Dialog.Description>{name}'s phone plans these lifts at the %; they see it's from you and can't change it.</Dialog.Description>
    </Dialog.Header>
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-1.5">
        <Label>Why</Label>
        <ToggleGroup.Root type="single" variant="outline" spacing={2} class="flex-wrap justify-start" bind:value={() => reason, (v: string) => { if (v) reason = v as TrainingBlockTagReason; }} aria-label="Why">
          {#each REASONS as [id, label] (id)}<ToggleGroup.Item value={id} class={chip}>{label}</ToggleGroup.Item>{/each}
        </ToggleGroup.Root>
        <Input bind:value={note} aria-label="Note" placeholder={reason === "other" ? "What it's for (needed)" : "e.g. Left shoulder"} maxlength={80} />
      </div>
      <div class="flex flex-col gap-1.5">
        <Label>Which lifts</Label>
        <ToggleGroup.Root type="single" variant="outline" spacing={2} class="justify-start" bind:value={() => scope, (v: string) => { if (v) scope = v as typeof scope; }} aria-label="Which lifts">
          <ToggleGroup.Item value="some" class={chip}>These lifts</ToggleGroup.Item>
          <ToggleGroup.Item value="all" class={chip}>All lifts</ToggleGroup.Item>
        </ToggleGroup.Root>
        {#if scope === "some"}
          {#if lifts.length}
            <span class="flex flex-wrap gap-1.5">
              {#each lifts as l (l.name)}
                <span class="flex h-7 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-xs">{l.name}
                  <button type="button" class="flex size-6 items-center justify-center rounded-full hover:bg-background" aria-label="Take {l.name} out" onclick={() => (lifts = lifts.filter((x) => x !== l))}><XIcon class="size-3" /></button>
                </span>
              {/each}
            </span>
          {/if}
          <NamePicker id="lighter-lift" label="Add a lift" placeholder="Search exercises" allowNew
            search={(q) => (index?.search(q, 8) ?? []).map((e) => ({ name: e.name, detail: e.primaryMuscles.slice(0, 2).join(", ") || undefined }))}
            onPick={(n) => { if (!lifts.some((l) => l.name.toLowerCase() === n.toLowerCase())) lifts = [...lifts, { name: n }]; }} />
        {/if}
      </div>
      <div class="flex flex-col gap-1.5">
        <Label>Lift at</Label>
        <ToggleGroup.Root type="single" variant="outline" spacing={2} class="justify-start" bind:value={() => pct, (v: string) => { if (v) pct = v; }} aria-label="Lift at">
          {#each ["90", "80", "70", "60", "50"] as p (p)}<ToggleGroup.Item value={p} class={chip}>{p}%</ToggleGroup.Item>{/each}
        </ToggleGroup.Root>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5"><Label>From</Label><DateField bind:value={startIso} aria-label="From" /></div>
        {#if !untilBack}<div class="flex flex-col gap-1.5"><Label>Until</Label><DateField bind:value={endIso} minIso={startIso} aria-label="Until" /></div>{/if}
      </div>
      <label class="flex items-center justify-between gap-3 text-[13px]">Until you end it (no end date)<Switch bind:checked={untilBack} aria-label="Until you end it" /></label>
      {#if !untilBack}
        <label class="flex items-center justify-between gap-3 text-[13px]">
          <span class="flex flex-col"><span>Build back up</span><span class="text-xs text-muted-foreground">{ramp ? `${pct}% to start, up a step each week, 100% by the end.` : `${pct}% the whole time.`}</span></span>
          <Switch bind:checked={ramp} aria-label="Build back up" />
        </label>
      {/if}
      {#if error}<p class="text-xs text-destructive">{error}</p>{/if}
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button disabled={busy} onclick={() => void save()}>{editing ? "Save" : "Lighten"}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
