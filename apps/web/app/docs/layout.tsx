import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { Logo } from "@/components/ui/logo";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text">
      <header className="mx-auto w-full max-w-5xl px-5 py-5">
        <Logo size="md" />
      </header>
      <div className="grow">{children}</div>
      <SiteFooter />
    </div>
  );
}
