import type { ErrorKey } from "@gp/core";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslations } from "use-intl";
import { Brand, Button, Field, FormError, Screen, Title } from "@/components/ui";
import { errorKeyOf, strongPassword, validEmail } from "@/lib/auth";
import { deviceTimeZone, locale } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export default function Signup() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<{ email?: ErrorKey; password?: ErrorKey }>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = email.trim();
    const invalid = {
      ...(validEmail(address) ? {} : { email: "invalid_email" as const }),
      ...(strongPassword(password) ? {} : { password: "weak_password" as const }),
    };
    setFields(invalid);
    if (Object.keys(invalid).length > 0) return;
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.signUp({
      email: address,
      password,
      options: { data: { ...(name.trim() ? { full_name: name.trim() } : {}), timezone: deviceTimeZone, locale } },
    });
    setBusy(false);
    // An existing email gets the same answer as the web (no account enumeration).
    if (authError && authError.code !== "user_already_exists") {
      setError(errorKeyOf(authError));
      return;
    }
    router.push({ pathname: "/verify", params: { email: address } });
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("signupTitle")}</Title>
      <View className="gap-4">
        <Field label={t("name")} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field
          label={t("email")}
          value={email}
          onChangeText={setEmail}
          error={fields.email ? te(fields.email) : undefined}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field
          label={t("password")}
          value={password}
          onChangeText={setPassword}
          hint={t("passwordHint")}
          error={fields.password ? te(fields.password) : undefined}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={() => void submit()}
        />
        <FormError>{error ? te(error) : null}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("signupSubmit")}
        </Button>
        <Text className="font-sans text-sm text-muted">
          {t.rich("haveAccount", {
            link: (chunks) => (
              <Text accessibilityRole="link" className="font-sans text-accent-text underline" onPress={() => {
                  router.replace("/login");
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
