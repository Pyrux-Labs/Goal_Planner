"use client";

import Script from "next/script";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { getBrowserClient } from "@/lib/supabase/browser";

interface GoogleCredential {
  credential: string;
}

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: GoogleCredential) => void;
        nonce: string;
        use_fedcm_for_button?: boolean;
        ux_mode?: "popup" | "redirect";
        itp_support?: boolean;
      }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          type: "standard";
          theme: "outline" | "filled_black";
          size: "large";
          text: "continue_with";
          shape: "rectangular";
          logo_alignment: "center";
          width: number;
          locale: string;
        },
      ): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

interface GoogleButtonProps {
  clientId: string;
  next: string;
  locale: string;
  supabaseUrl: string;
  supabaseKey: string;
  nonce: string | undefined;
}

/**
 * Google Identity Services button: Google hands us an ID token on our own page and Supabase
 * verifies it (signInWithIdToken), so people never see the Supabase domain. The raw nonce goes
 * to Supabase, its SHA-256 to Google.
 */
export function GoogleButton({ clientId, next, locale, supabaseUrl, supabaseKey, nonce }: GoogleButtonProps) {
  const t = useTranslations("errors");
  const { resolvedTheme } = useTheme();
  const slot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  async function signIn(token: string, raw: string) {
    setError(false);
    try {
      const supabase = await getBrowserClient(supabaseUrl, supabaseKey);
      const { error: signInError } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce: raw });
      if (signInError) throw signInError;
      // A full load so the server reads the new session cookies (and sends new people to onboarding).
      window.location.assign(next);
    } catch {
      setError(true);
    }
  }

  async function render() {
    const google = window.google;
    const el = slot.current;
    if (!google || !el) return;
    const raw = crypto.randomUUID();
    google.accounts.id.initialize({
      client_id: clientId,
      nonce: await sha256Hex(raw),
      use_fedcm_for_button: true,
      itp_support: true,
      callback: ({ credential }) => void signIn(credential, raw),
    });
    google.accounts.id.renderButton(el, {
      type: "standard",
      theme: resolvedTheme === "light" ? "outline" : "filled_black",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "center",
      width: Math.min(400, Math.max(200, Math.round(el.getBoundingClientRect().width))),
      locale,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" nonce={nonce} onReady={() => void render()} />
      <div ref={slot} className="flex h-11 w-full justify-center overflow-hidden rounded-control" data-testid="google-button" />
      <FormAlert>{error ? t("oauth") : null}</FormAlert>
    </div>
  );
}
