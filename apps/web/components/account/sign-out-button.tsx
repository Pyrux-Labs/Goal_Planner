"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { flush } from "@/lib/offline-queue";
import { dropPush, pushToLeave } from "@/lib/push-browser";

/** Signs out of this browser, which stops getting this person's notifications. Ends in /login or throws. */
async function leave() {
  // Checks the server doesn't take in 3 s stay here until this person comes back.
  await Promise.race([flush().catch(() => 0), new Promise((resolve) => setTimeout(resolve, 3000))]);
  if ((await signOut(await pushToLeave())) === "push_left") {
    await dropPush().catch(() => undefined);
    await signOut(null);
  }
}

export function SignOutButton({ label, className }: { label: string; className: string }) {
  const t = useTranslations("auth");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => {
          setFailed(false);
          startTransition(async () => {
            try {
              await leave();
            } catch (error) {
              unstable_rethrow(error); // On its way to /login.
              setFailed(true);
            }
          });
        }}
        className={`${className} disabled:opacity-60`}
      >
        {label}
      </button>
      <FormAlert>{failed ? t("signOutFailed") : null}</FormAlert>
    </>
  );
}
