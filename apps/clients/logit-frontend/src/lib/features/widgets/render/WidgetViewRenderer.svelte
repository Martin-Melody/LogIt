<script lang="ts">
  import * as Card from "$lib/components/ui/card";
  import { Button } from "$lib/components/ui/button";
  import { Plus, Pencil, ChevronLeft, ChevronRight, Moon } from "lucide-svelte";
  import type { WidgetNode, WidgetView } from "@logit/core/plugins/widgetView";
  import { createSwipeHandlers } from "$lib/swipe";
  import { runWidgetAction as runAction } from "./widgetAction";
  import type { WidgetAction } from "@logit/core/plugins/widgetView";
  import { fly } from "svelte/transition";
  import { cubicOut } from "svelte/easing";
  import { motionOK } from "$lib/transitions";
  import TextNode from "./nodes/TextNode.svelte";
  import StatGridNode from "./nodes/StatGridNode.svelte";
  import MuscleMapNode from "./nodes/MuscleMapNode.svelte";
  import ListNode from "./nodes/ListNode.svelte";
  import ProgressRingsNode from "./nodes/ProgressRingsNode.svelte";
  import BarNode from "./nodes/BarNode.svelte";
  import LineNode from "./nodes/LineNode.svelte";
  import CalendarHeatmapNode from "./nodes/CalendarHeatmapNode.svelte";
  import ButtonRowNode from "./nodes/ButtonRowNode.svelte";
  import ChecklistNode from "./nodes/ChecklistNode.svelte";
  import GaugeNode from "./nodes/GaugeNode.svelte";

  const { view }: { view: WidgetView } = $props();

  const bodyClickable = $derived(!!view.action);
  /** What pressing an empty card does, so its button isn't just a sentence. */
  function emptyHint(a: WidgetAction): string {
    return "startEmptyWorkout" in a ? "Starts an empty workout." : "navigate" in a ? "Opens the page." : "";
  }

  /**
   * Nodes that carry their own tap targets. When the whole card body is
   * clickable (`view.action`), these must sit *above* the navigation overlay so
   * tapping a row runs the row's action instead of opening the card.
   */
  const INTERACTIVE_KINDS = new Set([
    "checklist",
    "button-row",
    "list",
    "calendar-heatmap",
  ]);

  // Paged cards (Today's plan's days) slide their body in from the side they're moving
  // to: from the right going forward (swipe left / next), from the left going back.
  let slideDir = $state(0);

  function runWidgetAction(action: WidgetAction, swipeDir = 0) {
    slideDir = "cycleDay" in action ? Math.sign(action.cycleDay) : swipeDir;
    runAction(action);
  }

  function slideIn(node: Element) {
    if (!motionOK() || slideDir === 0) return { duration: 0 };
    return fly(node, { x: slideDir * 32, duration: 220, easing: cubicOut, opacity: 0 });
  }

  const swipe = $derived(
    view.swipe
      ? createSwipeHandlers(
          () => view.swipe && runWidgetAction(view.swipe.left, 1),
          () => view.swipe && runWidgetAction(view.swipe.right, -1),
        )
      : null,
  );
</script>

<Card.Root class="w-full" {...(swipe ?? {})}>
  <Card.Header>
    <div class="flex items-start justify-between gap-2">
      <div class="flex min-w-0 items-start gap-2.5">
        {#if view.titleIcon === "rest"}
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
            <Moon class="h-4 w-4" />
          </span>
        {/if}
        <div class="min-w-0">
          <Card.Title>{view.title}</Card.Title>
          {#if view.subtitle}
            <Card.Description>{view.subtitle}</Card.Description>
          {/if}
        </div>
      </div>
      {#if view.headerActions?.length}
        <div class="flex shrink-0 items-center gap-0.5">
          {#each view.headerActions as ha (ha.label)}
            <Button
              variant="ghost"
              size={ha.icon === "edit" ? "sm" : "icon"}
              class={ha.icon === "edit" ? "h-7 px-2 text-xs" : "h-11 w-11"}
              aria-label={ha.label}
              onclick={() => runWidgetAction(ha.action)}
            >
              {#if ha.icon === "add"}<Plus class="h-4 w-4" />
              {:else if ha.icon === "prev"}<ChevronLeft class="h-4 w-4" />
              {:else if ha.icon === "next"}<ChevronRight class="h-4 w-4" />
              {:else if ha.icon === "edit"}Edit
              {/if}
            </Button>
          {/each}
        </div>
      {/if}
    </div>
    {#if view.pager && view.pager.count > 1}
      <div class="flex items-center gap-1 pt-1">
        {#each Array(view.pager.count) as _, i (i)}
          <div
            class="h-1.5 rounded-full transition-all {i === view.pager.index ? 'w-4 bg-primary' : 'w-1.5 bg-border'}"
          ></div>
        {/each}
      </div>
    {/if}
  </Card.Header>

  <Card.Content>
    {#key view.pager?.index ?? -1}
    <div in:slideIn>
      {#if view.empty}
        {#if view.empty.action}
          <button
            type="button"
            class="-my-2 flex min-h-11 w-full items-center text-left text-sm text-primary"
            onclick={() => runWidgetAction(view.empty!.action!)}
          >
            {view.empty.text}<span class="sr-only"> {emptyHint(view.empty.action)}</span>
          </button>
        {:else}
          <p class="-my-2 flex min-h-11 w-full items-center text-left text-sm text-muted-foreground">{view.empty.text}</p>
        {/if}
      {:else}
        {#snippet nodeView(node: WidgetNode)}
          {#if node.kind === "text"}
            <TextNode {node} />
          {:else if node.kind === "stat-grid"}
            <StatGridNode {node} />
          {:else if node.kind === "muscle-map"}
            <MuscleMapNode {node} />
          {:else if node.kind === "list"}
            <ListNode {node} />
          {:else if node.kind === "progress-rings"}
            <ProgressRingsNode {node} />
          {:else if node.kind === "bar"}
            <BarNode {node} />
          {:else if node.kind === "line"}
            <LineNode {node} />
          {:else if node.kind === "calendar-heatmap"}
            <CalendarHeatmapNode {node} />
          {:else if node.kind === "button-row"}
            <ButtonRowNode {node} />
          {:else if node.kind === "checklist"}
            <ChecklistNode {node} />
          {:else if node.kind === "gauge"}
            <GaugeNode {node} />
          {/if}
        {/snippet}

        {#if bodyClickable}
          <!-- Full-body tap opens the card; interactive rows sit above the overlay. -->
          <div class="relative flex w-full flex-col gap-3">
            <button
              type="button"
              class="absolute inset-0 z-0 cursor-pointer"
              aria-label={view.title}
              onclick={() => runWidgetAction(view.action!)}
            ></button>
            {#each view.body as node, i (i)}
              <div class={INTERACTIVE_KINDS.has(node.kind) ? "relative z-10" : ""}>
                {@render nodeView(node)}
              </div>
            {/each}
          </div>
        {:else}
          <div class="flex w-full flex-col gap-3">
            {#each view.body as node, i (i)}
              {@render nodeView(node)}
            {/each}
          </div>
        {/if}
      {/if}
    </div>
    {/key}
  </Card.Content>
</Card.Root>
