/**
 * Classes for a native <dialog> opened with showModal(): fades and rises in
 * (CSS @starting-style, no JS), a bottom sheet on phones and a centered card
 * from `sm` up. Esc and the backdrop close it natively.
 */
export const DIALOG =
  "m-auto mb-0 w-full max-w-none bg-transparent p-0 text-text opacity-0 translate-y-6 transition-[opacity,translate,overlay,display] duration-300 ease-out-expo transition-discrete open:opacity-100 open:translate-y-0 starting:open:opacity-0 starting:open:translate-y-6 backdrop:bg-black/0 backdrop:transition-[background-color] backdrop:duration-300 open:backdrop:bg-black/60 starting:open:backdrop:bg-black/0 sm:mb-auto sm:max-w-xl";

/** The card inside a DIALOG. */
export const DIALOG_PANEL =
  "flex max-h-[90dvh] flex-col gap-5 overflow-y-auto rounded-t-sheet border border-line bg-surface px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-pop sm:rounded-sheet sm:p-6";
