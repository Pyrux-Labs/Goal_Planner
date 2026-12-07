import type { ErrorKey } from "@gp/core";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslations } from "use-intl";
import { Brand, Button, Field, FormError, Screen, TextLink, Title } from "@/components/ui";
import { errorKeyOf, validEmail } from "@/lib/auth";
import { googleAvailable, signInWithGoogle } from "@/lib/google";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function google() {
    setGoogleBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    setGoogleBusy(false);
    if (result !== "ok" && result !== "cancelled") setError(result);
    // On success the (auth) layout sees the session and redirects (onboarding if it's a new account).
  }

  async function submit() {
    if (!validEmail(email) || !password) {
      setError("invalid_credentials");
      return;
    }
    setBusy(true);
    setError(null);
    const address = email.trim();
    const { error: authError } = await supabase.auth.signInWithPassword({ email: address, password });
    if (authError?.code === "email_not_confirmed") {
      await supabase.auth.resend({ type: "signup", email: address });
      setBusy(false);
      router.push({ pathname: "/verify", params: { email: address } });
      return;
    }
    setBusy(false);
    setError(errorKeyOf(authError));
    // On success the (auth) layout sees the session and redirects to the app.
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("loginTitle")}</Title>
      <View className="gap-4">
        <Field label={t("email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field label={t("password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={() => void submit()} />
        <FormError>{error ? te(error) : null}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("loginSubmit")}
        </Button>
        <TextLink onPress={() => { router.push("/forgot"); }}>{t("forgotLink")}</TextLink>
        {googleAvailable ? (
          <>
            <Text className="font-sans text-center text-sm text-faint">{t("or")}</Text>
            <Button variant="ghost" busy={googleBusy} onPress={() => void google()}>
              {t("google")}
            </Button>
          </>
        ) : null}
        <Text className="font-sans text-sm text-muted">
          {t.rich("noAccount", {
            link: (chunks) => (
              <Text accessibilityRole="link" className="font-sans text-accent-text underline" onPress={() => {
                  router.push("/signup");
                }}>
                {chunks}
              </Text>
            ),
          })}
        </Text>
      </View>
    </Screen>
  );
}
