import { revalidatePath } from "next/cache";

/**
 * After a change: the screen on view and the ones the browser fetched ahead ask for their data again.
 * Never `revalidatePath("/", "layout")`: that also marks sw.js, the manifest and the icons as old for everyone,
 * and Vercel can't rebuild sw.js outside a deploy.
 */
export function refreshApp(): void {
  revalidatePath("/(app)", "layout");
}
