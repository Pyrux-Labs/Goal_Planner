import type { ReactNode } from "react";
import { ClientMessages } from "@/components/client-messages";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <p className="mb-8 text-sm font-semibold text-gold">Goal Planner</p>
      <ClientMessages namespaces={["auth", "errors"]}>{children}</ClientMessages>
    </main>
  );
}
