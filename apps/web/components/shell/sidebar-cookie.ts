/**
 * Remembers whether the sidebar is collapsed. Kept out of app-frame.tsx: a constant exported from a
 * "use client" file reaches Server Components as a client reference, not as its value.
 */
export const SIDEBAR_COOKIE = "gp_sidebar";
