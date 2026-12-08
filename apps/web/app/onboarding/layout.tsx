import type { ReactNode } from "react";
import { ClientMessages } from "@/components/client-messages";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { Logo } from "@/components/ui/logo";
import { StarField } from "@/components/ui/star-field";

/** First run: the full Pyrux sky, the logo and the language, nothing else. */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages namespaces={["errors", "goals", "items", "onboarding", "settings", "shell", "stats"]}>
      <StarField intensity="full" />
      <div className="relative z-1 flex min-h-dvh flex-col">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Logo size="md" />
          <LanguageSwitcher />
        </header>
        {children}
      </div>
    </ClientMessages>
  );
}
