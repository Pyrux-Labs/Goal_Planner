import type { ReactNode } from "react";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-bg text-text">{children}</div>;
}
