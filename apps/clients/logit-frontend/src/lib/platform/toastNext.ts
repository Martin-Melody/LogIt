import { toast } from "svelte-sonner";

const KEY = "logit:toast_next";

/** For a message that must outlive a full page reload (the app restarts into another screen). */
export function toastAfterReload(message: string): void {
  try { sessionStorage.setItem(KEY, message); } catch { /* no storage: the message is just skipped */ }
}

/** Shows (once) what toastAfterReload() left. Called when the app has mounted. */
export function showQueuedToast(): void {
  try {
    const message = sessionStorage.getItem(KEY);
    if (!message) return;
    sessionStorage.removeItem(KEY);
    setTimeout(() => toast(message), 600);
  } catch { /* nothing queued */ }
}
