import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/" className="text-sm font-semibold text-gold">
        Goal Planner
      </Link>
      <article className="mt-8 flex flex-col gap-4 leading-relaxed text-muted [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h1]:text-text [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_li]:ml-5 [&_li]:list-disc [&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4">
        {children}
      </article>
    </main>
  );
}
