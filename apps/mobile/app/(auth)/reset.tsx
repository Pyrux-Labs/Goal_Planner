import type { ErrorKey } from "@gp/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { Brand, Button, Field, FormError, Screen, Title } from "@/components/ui";
import { errorKeyOf, sixDigits, strongPassword } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function Reset() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!sixDigits(code)) {
      setError("otp_invalid");
      return;
    }
    if (!strongPassword(password)) {
      setError("weak_password");
      return;
    }
    setBusy(true);
    setError(null);
    const verified = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "recovery" });
    if (verified.error) {
      setBusy(false);
      setError(errorKeyOf(verified.error));
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(errorKeyOf(updateError));
      return;
    }
    router.replace("/");
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("resetTitle")}</Title>
      <View className="gap-4">
        <Field label={t("code")} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
        <Field label={t("newPassword")} hint={t("passwordHint")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void submit()} />
        <FormError>{error ? te(error) : null}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("resetSubmit")}
        </Button>
      </View>
    </Screen>
  );
}
