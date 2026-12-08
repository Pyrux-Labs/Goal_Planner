import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Manrope, Unbounded } from "next/font/google";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-manrope" });
// Display voice: wordmark, page titles, big numbers.
const unbounded = Unbounded({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-unbounded" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    metadataBase: new URL("https://www.goalplanner.com.ar"),
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description"),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0604" },
    { media: "(prefers-color-scheme: light)", color: "#fffbf7" },
  ],
};

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const [locale, nonce] = await Promise.all([getLocale(), headers().then((h) => h.get("x-nonce") ?? undefined)]);

  return (
    <html lang={locale} data-theme="dark" className={`${manrope.variable} ${unbounded.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh bg-bg font-sans text-text antialiased">
        {/* No messages here: route groups pass only what their client islands use (components/client-messages). */}
        <NextIntlClientProvider messages={{}}>
          <ThemeProvider nonce={nonce}>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
