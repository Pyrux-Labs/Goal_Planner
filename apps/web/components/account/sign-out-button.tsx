"use client";

import { useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import { clearQueue, flush } from "@/lib/offline-queue";
import { stopPush } from "@/lib/push-browser";

/** What this browser does on its own for the person leaving: their notifications and the checks still to send. */
async function leaveBrowser() {
  const left = Promise.allSettled([stopPush(), flush().then(clearQueue)]);
  // Signing out never waits long for it.
  await Promise.race([left, new Promise((resolve) => setTimeout(resolve, 3000))]);
}

export function SignOutButton({ label, className }: { label: string; className: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => {
        startTransition(async () => {
          await leaveBrowser();
          await signOut();
        });
      }}
      className={`${className} disabled:opacity-60`}
    >
      {label}
    </button>
  );
}
