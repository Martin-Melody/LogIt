// How every sheet in the app behaves (Martin, 2026-11-18): anything that looks like a sheet
// closes by dragging it down, not only by tapping outside, and Android's back closes the top
// sheet or dialog before it leaves the page, one step at a time.
//
// sheetDrag: the sheet follows a finger down from its grab bar, or from anywhere once whatever
// is scrolling under the finger is at its top; past 120 px or a flick it slides away and
// onDismiss runs. A mouse drags it by the grab bar. A sheet without a grab bar gets one.
//
// backDismiss / handleBack: open sheets and dialogs stack up; back closes the newest.

import { motionOK } from "$lib/transitions";

const CLOSE_DISTANCE = 120;
const CLOSE_VELOCITY = 0.6; // px per ms, downwards

type DragOptions = { onDismiss: () => void; disabled?: boolean };

function scrollerAt(target: EventTarget | null, root: HTMLElement): HTMLElement | null {
  let el = target instanceof Element ? (target as HTMLElement) : null;
  while (el && el !== root.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
    if (el === root) break;
    el = el.parentElement;
  }
  return null;
}

function skip(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest("textarea, input[type=range], [data-no-sheet-drag]");
}

export function sheetDrag(node: HTMLElement, options: DragOptions) {
  let opts = options;
  let startY = 0;
  let startX = 0;
  let onBar = false;
  let scroller: HTMLElement | null = null;
  let tracking = false;
  let dragging = false;
  let offset = 0;
  let samples: { y: number; t: number }[] = [];

  if (!node.querySelector("[data-sheet-bar]")) {
    const bar = document.createElement("div");
    bar.setAttribute("data-sheet-bar", "");
    bar.setAttribute("aria-hidden", "true");
    bar.className = "flex h-5 w-full shrink-0 cursor-grab touch-none items-start justify-center pt-2 col-span-full";
    bar.innerHTML = '<div class="h-1 w-10 rounded-full bg-muted-foreground/30"></div>';
    node.prepend(bar);
  }

  const set = (px: number, animate: boolean) => {
    offset = px;
    node.style.transition = animate ? "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    node.style.transform = px ? `translateY(${px}px)` : "";
  };

  function begin(x: number, y: number, target: EventTarget | null) {
    if (opts.disabled) return;
    startX = x;
    startY = y;
    onBar = target instanceof Element && !!target.closest("[data-sheet-bar]");
    scroller = scrollerAt(target, node);
    tracking = true;
    dragging = false;
    samples = [{ y, t: performance.now() }];
  }

  function move(x: number, y: number): boolean {
    if (!tracking) return false;
    const dy = y - startY;
    if (!dragging) {
      const atTop = !scroller || scroller.scrollTop <= 0;
      if (dy > 6 && Math.abs(dy) > Math.abs(x - startX) && (onBar || atTop)) {
        dragging = true;
        startY = y;
      } else if (Math.abs(dy) > 6 || Math.abs(x - startX) > 6) {
        tracking = false;
        return false;
      } else return false;
    }
    set(Math.max(0, y - startY), false);
    samples.push({ y, t: performance.now() });
    if (samples.length > 5) samples.shift();
    return true;
  }

  function end() {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    const a = samples[0];
    const b = samples[samples.length - 1];
    const velocity = a && b && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;
    if (offset > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY) {
      set(node.offsetHeight + 40, motionOK());
      // Already off screen: hide it so its own closing animation doesn't play over again.
      setTimeout(() => {
        node.style.visibility = "hidden";
        opts.onDismiss();
      }, motionOK() ? 180 : 0);
    } else {
      set(0, true);
    }
  }

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || skip(e.target)) return;
    begin(e.touches[0]!.clientX, e.touches[0]!.clientY, e.target);
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t && move(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !(e.target instanceof Element) || !e.target.closest("[data-sheet-bar]")) return;
    begin(e.clientX, e.clientY, e.target);
    const mv = (ev: PointerEvent) => move(ev.clientX, ev.clientY);
    const up = () => {
      end();
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  node.addEventListener("touchstart", onTouchStart, { passive: true });
  node.addEventListener("touchmove", onTouchMove, { passive: false });
  node.addEventListener("touchend", end);
  node.addEventListener("touchcancel", end);
  node.addEventListener("pointerdown", onPointerDown);

  return {
    update(next: DragOptions) {
      opts = next;
    },
    destroy() {
      node.removeEventListener("touchstart", onTouchStart);
      node.removeEventListener("touchmove", onTouchMove);
      node.removeEventListener("touchend", end);
      node.removeEventListener("touchcancel", end);
      node.removeEventListener("pointerdown", onPointerDown);
    },
  };
}

// ── Back closes the newest sheet first ──────────────────────────────────────────

const stack: { close: () => void; isOpen?: () => boolean }[] = [];

/** Register something back should close while it's open; returns the unregister. `isOpen`, when given, is
 * asked first: an entry whose thing has gone isn't the one back closes. */
export function onBack(close: () => void, isOpen?: () => boolean): () => void {
  const entry = { close, isOpen };
  stack.push(entry);
  return () => {
    const i = stack.lastIndexOf(entry);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Android back: closes the newest open sheet or dialog. False when none is open. */
export function handleBack(): boolean {
  const top = stack.findLast((e) => e.isOpen?.() !== false);
  if (!top) return false;
  top.close();
  return true;
}

// ── A modal for assistive tech ─────────────────────────────────────────────────

/**
 * Makes everything outside `modal` inert (unreachable, unread) until the returned function is called.
 * Only the branches that don't hold the modal, and never a live region (toasts and announcements must
 * still be heard). Elements already inert (a dialog under this one) are left to whoever made them so.
 * A sheet's dimmed backdrop (an empty fixed full-screen element: tap it to close) stays tappable but is
 * hidden from a screen reader, which closes the sheet by its own Close button.
 */
export function inertAround(modal: HTMLElement): () => void {
  const path = new Set<Element>();
  for (let el: Element | null = modal; el; el = el.parentElement) path.add(el);
  const undo: (() => void)[] = [];
  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (child === modal || !(child instanceof HTMLElement) || child.matches("script, style, [aria-live]")) continue;
      if (path.has(child) || child.querySelector("[aria-live]")) walk(child);
      else if (child.classList.contains("fixed") && child.classList.contains("inset-0") && !child.childElementCount) {
        const had = child.getAttribute("tabindex");
        child.setAttribute("aria-hidden", "true");
        child.tabIndex = -1;
        undo.push(() => {
          child.removeAttribute("aria-hidden");
          if (had === null) child.removeAttribute("tabindex");
          else child.setAttribute("tabindex", had);
        });
      } else if (!child.inert) {
        child.inert = true;
        undo.push(() => (child.inert = false));
      }
    }
  };
  walk(document.body);
  return () => undo.forEach((u) => u());
}

/** The one close control a modal always has for a screen reader: invisible, a real button in the corner of the
 * grab-bar strip (nothing else lives there), shown when keyboard-focused. */
export const SR_CLOSE_CLASS =
  "absolute end-0 top-0 flex h-6 w-16 items-center justify-center rounded-md text-xs font-medium opacity-0 focus-visible:bg-muted focus-visible:opacity-100";

/** A sheet is a modal dialog: focus goes into it when it opens and back to what opened it when it closes. */
function modalFocus(node: HTMLElement, close: () => void): () => void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!node.getAttribute("role")) node.setAttribute("role", "dialog");
  node.setAttribute("aria-modal", "true");
  if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
  const release = inertAround(node);
  // A sheet that has no Close of its own (the backdrop was the only one) gets it.
  let closeBtn: HTMLButtonElement | null = null;
  if (!Array.from(node.querySelectorAll("button")).some((b) => /^close\b/i.test(b.getAttribute("aria-label") ?? b.textContent?.trim() ?? ""))) {
    closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = SR_CLOSE_CLASS;
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => close());
    node.append(closeBtn);
  }
  if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });
  return () => {
    release();
    closeBtn?.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  };
}

/** Svelte action: while mounted, back closes this, and it is a modal dialog for a screen reader. */
export function backDismiss(node: HTMLElement, close: () => void) {
  let current = close;
  const leave = modalFocus(node, () => current());
  const entry = { close: () => current() };
  stack.push(entry);
  // Escape too (a keyboard, the web build), but only for the newest: a dialog on top handles its own.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && stack.at(-1) === entry) {
      e.preventDefault();
      current();
    }
  };
  window.addEventListener("keydown", onKey);
  return {
    update(next: () => void) {
      current = next;
    },
    destroy() {
      window.removeEventListener("keydown", onKey);
      leave();
      const i = stack.lastIndexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    },
  };
}
