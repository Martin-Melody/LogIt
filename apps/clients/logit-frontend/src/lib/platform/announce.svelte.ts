// One polite live region for what a screen reader can't see happen (a set ticked, weights changed,
// a step arriving). Toasts are already announced by their own polite region: don't announce those twice.
// Each message is its own line that stays a few seconds, so two close together are both read, in order.
let lines = $state<{ id: number; text: string }[]>([]);
let nextId = 0;

export const announcements = {
  get lines() {
    return lines;
  },
};

export function announce(text: string) {
  const id = nextId++;
  // A tick later, so the region is already in the page when the line is added (that's what gets read).
  setTimeout(() => {
    lines = [...lines, { id, text }];
    setTimeout(() => (lines = lines.filter((l) => l.id !== id)), 2000);
  }, 50);
}
