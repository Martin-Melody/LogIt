<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import { Trash } from "@lucide/svelte";
  import { Pencil } from "lucide-svelte";

  const {
    actionsWidth = 128,
    disabled = false,
    onDelete,
    onEdit,
    onSwipeRight,
    children,
  } = $props<{
    actionsWidth?: number;
    disabled?: boolean;
    onDelete?: (() => void) | undefined;
    onEdit?: (() => void) | undefined;
    /** A swipe right while the actions are closed (e.g. closes the set's details). */
    onSwipeRight?: (() => void) | undefined;
    children?: import("svelte").Snippet;
  }>();

  let dx = $state(0);
  let open = $state(false);
  let dragging = $state(false);

  const LOCK_PX = 12;

  function close() {
    open = false;
    dx = 0;
  }

  /** A swipe that started at the screen edge and was read by Android as back (edgeSwipe.ts). */
  function onEdgeSwipe(e: Event) {
    if (disabled) return;
    const fromRight = (e as CustomEvent<{ fromRight: boolean }>).detail?.fromRight;
    if (fromRight) {
      if (!open && (onEdit || onDelete)) toggleOpen();
    } else if (open) {
      close();
    } else {
      onSwipeRight?.();
    }
  }

  function edgeSwipeTarget(node: HTMLElement) {
    node.addEventListener("edgeswipe", onEdgeSwipe);
    return { destroy: () => node.removeEventListener("edgeswipe", onEdgeSwipe) };
  }

  function toggleOpen() {
    open = !open;
    dx = open ? -actionsWidth : 0;
  }

  function swipeAction(node: HTMLElement) {
    let startX = 0;
    let startY = 0;
    let lastDX = 0;
    let dir: "h" | "v" | null = null;

    function onTouchStart(e: TouchEvent) {
      if (disabled || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      startX = t.clientX;
      startY = t.clientY;
      lastDX = 0;
      dir = null;
      dragging = false;
    }

    function onTouchMove(e: TouchEvent) {
      if (disabled) return;
      const t = e.touches[0];
      if (!t) return;

      const dX = t.clientX - startX;
      const dY = t.clientY - startY;
      lastDX = dX;

      if (!dir) {
        if (Math.abs(dX) + Math.abs(dY) < LOCK_PX) return;
        dir = Math.abs(dX) >= Math.abs(dY) ? "h" : "v";
      }

      if (dir === "v") return;

      e.preventDefault();
      dragging = true;
      const raw = open ? -actionsWidth + dX : dX;
      dx = Math.max(-actionsWidth, Math.min(0, raw));
    }

    function onTouchEnd() {
      if (dir === "h" && !open && lastDX > 40 && onSwipeRight) {
        onSwipeRight();
      }
      if (dir === "h") {
        open = dx < -(actionsWidth * 0.35);
        dx = open ? -actionsWidth : 0;
      }
      dragging = false;
      dir = null;
    }

    node.addEventListener("touchstart", onTouchStart, { passive: true });
    node.addEventListener("touchmove", onTouchMove, { passive: false });
    node.addEventListener("touchend", onTouchEnd, { passive: true });
    node.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return {
      destroy() {
        node.removeEventListener("touchstart", onTouchStart);
        node.removeEventListener("touchmove", onTouchMove);
        node.removeEventListener("touchend", onTouchEnd);
        node.removeEventListener("touchcancel", onTouchEnd);
      },
    };
  }
</script>

<div class="relative overflow-hidden" data-edge-swipe use:edgeSwipeTarget>
  <div class="absolute inset-0 flex justify-end items-center">
    <div class="flex h-full items-center">
      {#if onEdit}
        <Button
          variant="ghost"
          size="icon"
          class="text-info"
          {disabled}
          aria-label="Edit set"
          onclick={() => { onEdit?.(); close(); }}
        >
          <Pencil />
        </Button>
      {/if}
      {#if onDelete}
        <Button
          variant="ghost"
          size="icon"
          class="text-destructive"
          {disabled}
          aria-label="Delete set"
          onclick={() => { onDelete?.(); close(); }}
        >
          <Trash />
        </Button>
      {/if}
    </div>
  </div>

  <div
    use:swipeAction
    data-no-tab-swipe
    role="group"
    class="relative bg-background"
    style="transform: translate3d({dx}px, 0, 0); transition: {dragging ? 'none' : 'transform 140ms ease'};"
    onclick={() => { if (open) close(); }}
  >
    {@render children?.()}
  </div>

</div>
