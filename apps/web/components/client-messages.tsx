import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

// The root layout sends no messages to the client; each route group wraps its client
// islands with only the namespaces they call `useTranslations` with, so pages that are
// server-only (landing, legal, docs) don't serialize the whole catalog into the HTML.
interface ClientMessagesProps {
  namespaces: readonly string[];
  children: ReactNode;
}

export async function ClientMessages({ namespaces, children }: ClientMessagesProps) {
  const all = await getMessages();
  const messages = Object.fromEntries(namespaces.flatMap((ns) => (ns in all ? [[ns, all[ns]]] : [])));
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
