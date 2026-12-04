<script lang="ts">
  import { formatWeightChange } from "@logit/core/domain/units";
  import { profile } from "$lib/stores/profile.store";
  import { prText } from "./prText";
  import { goto } from "$app/navigation";
  import { ChevronRight, Dumbbell, Trophy, CalendarDays, Activity, Cpu, LayoutDashboard, Flame, CalendarRange } from "lucide-svelte";
  import type { ApiPost, PostType } from "@logit/core/api/socialApi";

  // Structural subset satisfied by both ApiPost and RepostSource (the quoted-card case) —
  // all this component needs is the type, the payload and an id to deep-link to.
  type Attachable = Pick<ApiPost, "id" | "payloadJson"> & { type: PostType };

  const { post }: { post: Attachable } = $props();

  // The card is a preview — tapping opens the full breakdown (and the "Copy to mine" button
  // lives there now, not inline here).
  function openDetail(e: MouseEvent) {
    e.stopPropagation();
    void goto(`/social/post/${post.id}/content`);
  }

  const payload = $derived.by(() => {
    if (!post.payloadJson) return null;
    try {
      return JSON.parse(post.payloadJson) as Record<string, unknown> & {
        duration?: number;
        exercises?: { name: string; sets: number; top?: string }[];
        week?: { number: number; of?: number; name: string; easy?: boolean; block?: string };
        block?: { name?: string; planner: string; weeks: ({ kind: string; name?: string; progression?: string } | null)[] };
        title?: string;
        splitName?: string;
        workouts?: number;
        planned?: number;
        lifts?: { name: string; changeKg: number }[];
        exerciseName?: string;
        weight?: number;
        unit?: string;
        reps?: number;
        name?: string;
        days?: { name?: string; blocks?: unknown[] }[];
        notes?: string;
        family?: string;
        description?: string;
        author?: string;
        cadence?: { kind: "daily" } | { kind: "days"; days: number[] } | { kind: "weekly"; timesPerWeek: number };
      };
    } catch {
      return null;
    }
  });

  const icon = $derived(
    post.type === "WorkoutSession" ? Dumbbell
    : post.type === "PersonalRecord" ? Trophy
    : post.type === "Split" ? CalendarDays
    : post.type === "Exercise" ? Activity
    : post.type === "Algorithm" ? Cpu
    : post.type === "Widget" ? LayoutDashboard
    : post.type === "Habit" ? Flame
    : post.type === "Block" ? CalendarRange
    : null,
  );

  const label = $derived(
    post.type === "WorkoutSession" ? "Workout"
    : post.type === "PersonalRecord" ? "Personal record"
    : post.type === "Split" ? "Split"
    : post.type === "Exercise" ? (payload?.kind === "cardio" ? "Cardio" : payload?.kind === "mobility" ? "Mobility" : "Exercise")
    : post.type === "Algorithm" ? "Algorithm"
    : post.type === "Widget" ? "Widget"
    : post.type === "Habit" ? "Habit"
    : post.type === "Block" ? "Block done"
    : null,
  );

  function cadenceLabel(c: NonNullable<NonNullable<typeof payload>["cadence"]>): string {
    if (c.kind === "daily") return "Every day";
    if (c.kind === "weekly") return `${c.timesPerWeek}x per week`;
    return `${c.days.length} day${c.days.length === 1 ? "" : "s"}/week`;
  }
</script>

{#if payload && icon && label}
  {@const Icon = icon}
  <button
    type="button"
    class="w-full text-left rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs flex flex-col gap-1 hover:bg-muted/50 transition-colors"
    onclick={openDetail}
  >
    <div class="flex items-center justify-between gap-1.5 text-muted-foreground">
      <span class="flex items-center gap-1.5">
        <Icon class="h-3 w-3" />
        <span class="uppercase tracking-wide text-xs font-medium">{label}</span>
      </span>
      <ChevronRight class="h-3.5 w-3.5 shrink-0" />
    </div>

    {#if post.type === "WorkoutSession"}
      <span class="flex items-center justify-between gap-2">
        <span class="text-sm font-medium text-foreground">{payload.week?.block ? `${payload.week.block} · ` : ""}{payload.duration ? `${Math.round(payload.duration / 60000)} min` : ""}</span>
        {#if payload.week}<span class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold {payload.week.easy ? 'bg-warning/15 text-warning' : 'bg-muted text-foreground'}">{payload.week.easy ? payload.week.name : `Week ${payload.week.number}${payload.week.of ? ` of ${payload.week.of}` : ""}`}</span>{/if}
      </span>
      {#if payload.exercises?.some((e) => e.top)}
        {#each payload.exercises.slice(0, 2) as e (e.name)}<span class="flex justify-between text-[13px] text-foreground"><span>{e.name}</span><span class="font-semibold tabular-nums">{e.top ?? ""}</span></span>{/each}
        {#if payload.exercises.length > 2}<span class="text-muted-foreground">+{payload.exercises.length - 2} more</span>{/if}
      {:else if payload.exercises?.length}
        <span class="text-muted-foreground">
          {payload.exercises.map((e) => `${e.name} (${e.sets})`).join(" · ")}
        </span>
      {/if}
    {:else if post.type === "Block" && payload.title}
      <!-- B16: a finished block. -->
      <span class="text-sm font-semibold text-foreground">{payload.title} done</span>
      <span class="text-muted-foreground">{payload.splitName ? `${payload.splitName} · ` : ""}{payload.weeks} weeks · {payload.workouts}{payload.planned ? ` of ${payload.planned}` : ""} workouts</span>
      {#each payload.lifts ?? [] as l (l.name)}<span class="flex justify-between border-t border-border pt-1 text-[13px] text-foreground"><span>{l.name}</span><span class="rounded bg-muted px-1.5 text-[11px] font-semibold">{l.changeKg ? formatWeightChange(l.changeKg, $profile.weightUnit) : "Same"}</span></span>{/each}
      <span class="text-[11px] text-muted-foreground">Estimated max, start of the block to the end · LogIt</span>

    {:else if post.type === "PersonalRecord" && payload.exerciseName}
      <span class="text-sm font-medium text-foreground">{payload.exerciseName}</span>
      <span class="text-muted-foreground">
        {prText(payload.weight, payload.unit, payload.reps)}
      </span>

    {:else if post.type === "Split" && payload.name}
      <span class="text-sm font-medium text-foreground">{payload.name}</span>
      {#if payload.block}
        <!-- B17: the block it's run as. -->
        <span class="text-muted-foreground">Split · {payload.days?.filter((d) => !(d as { rest?: boolean }).rest).length ?? 0} days · {payload.block.name ?? `${payload.name} block`}, {payload.block.weeks.length} weeks</span>
        <span class="grid gap-1" style="grid-template-columns: repeat({Math.min(payload.block.weeks.length, 6)}, minmax(0, 1fr))">
          {#each payload.block.weeks as w, i (i)}<span class="flex flex-col items-center rounded px-0.5 py-1 text-[10px] {w?.progression === 'pauses' ? 'bg-warning/12 text-warning' : 'bg-muted text-foreground'}"><b>W{i + 1}</b>{w ? (w.name ?? w.kind[0]!.toUpperCase() + w.kind.slice(1)) : ""}</span>{/each}
        </span>
      {/if}
      {#if payload.days?.length}
        <span class="text-muted-foreground">
          {payload.days.map((d) => `${d.name ?? "Day"}${d.blocks?.length ? ` (${d.blocks.length})` : ""}`).join(" · ")}
        </span>
      {/if}

    {:else if post.type === "Exercise" && payload.name}
      <span class="text-sm font-medium text-foreground">{payload.name}</span>
      {#if payload.notes}<span class="text-muted-foreground">{payload.notes}</span>{/if}

    {:else if post.type === "Algorithm" && payload.name}
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium text-foreground">{payload.name}</span>
        {#if payload.family}
          <span class="capitalize rounded-md border border-border px-1.5 py-0.5 text-[11px]">{payload.family}</span>
        {/if}
      </div>
      {#if payload.description}<span class="text-muted-foreground">{payload.description}</span>{/if}
      {#if payload.author}<span class="text-muted-foreground">by {payload.author}</span>{/if}

    {:else if post.type === "Widget" && payload.name}
      <span class="text-sm font-medium text-foreground">{payload.name}</span>
      {#if payload.description}<span class="text-muted-foreground">{payload.description}</span>{/if}

    {:else if post.type === "Habit" && payload.name}
      <span class="text-sm font-medium text-foreground">{payload.name}</span>
      {#if payload.cadence}<span class="text-muted-foreground">{cadenceLabel(payload.cadence)}</span>{/if}
    {/if}
  </button>
{/if}
