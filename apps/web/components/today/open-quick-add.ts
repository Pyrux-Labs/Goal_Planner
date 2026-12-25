let show: (() => void) | null = null;
let asked = false;

/**
 * Opens the global quick-add dialog (./quick-add): sidebar, floating button, "add" buttons and keys. The dialog wakes up
 * after the rest of the page; asked before that, it opens as soon as it does.
 */
export function openQuickAdd(): void {
  if (show) show();
  else asked = true;
}

/** The dialog says how to open it. Returns how to take that back. */
export function onQuickAdd(open: () => void): () => void {
  show = open;
  if (asked) {
    asked = false;
    open();
  }
  return () => {
    show = null;
  };
}
