import type { ErrorKey } from "@gp/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslations } from "use-intl";
import { Body, Brand, Button, Field, FormError, Screen, Title } from "@/components/ui";
import { errorKeyOf, sixDigits } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function Verify() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!sixDigits(code)) {
      setError("otp_invalid");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" });
    setBusy(false);
    setError(errorKeyOf(authError));
    // On success the session appears and the (auth) layout redirects.
  }

  async function resend() {
    const { error: authError } = await supabase.auth.resend({ type: "signup", email });
    setError(errorKeyOf(authError));
    setResent(!authError);
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("verifyTitle")}</Title>
      <Body>{t("verifyBody", { email })}</Body>
      <View className="gap-4">
        <Field label={t("code")} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} onSubmitEditing={() => void submit()} />
        <FormError>{error ? te(error) : null}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("verifySubmit")}
        </Button>
        <Button variant="ghost" onPress={() => void resend()}>
          {t("resend")}
        </Button>
        {resent ? (
          <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-muted">
            {t("resent")}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
