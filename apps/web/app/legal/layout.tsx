import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { Logo } from "@/components/ui/logo";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 py-5">
        <Logo size="md" />
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl grow px-5 pt-6 pb-16">
        <article className="flex flex-col gap-4 text-muted [&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4 [&_h1]:font-display [&_h1]:text-title [&_h1]:font-semibold [&_h1]:tracking-tight [&_h1]:text-text sm:[&_h1]:text-hero [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
