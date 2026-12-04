import type { ErrorKey } from "@gp/core";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { Body, Brand, Button, Field, FormError, Screen, TextLink, Title } from "@/components/ui";
import { errorKeyOf, validEmail } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function Forgot() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = email.trim();
    if (!validEmail(address)) {
      setError("invalid_email");
      return;
    }
    setBusy(true);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(address);
    setBusy(false);
    if (authError) {
      setError(errorKeyOf(authError));
      return;
    }
    router.push({ pathname: "/reset", params: { email: address } });
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("forgotTitle")}</Title>
      <Body>{t("forgotBody")}</Body>
      <View className="gap-4">
        <Field label={t("email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" onSubmitEditing={() => void submit()} />
        <FormError>{error ? te(error) : null}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("forgotSubmit")}
        </Button>
        <TextLink onPress={() => {
                  router.replace("/login");
                }}>{t("back")}</TextLink>
      </View>
    </Screen>
  );
}
