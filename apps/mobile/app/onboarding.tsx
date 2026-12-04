import { Redirect, router } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { Body, Brand, Button, Field, FormError, Loading, Screen, Title } from "@/components/ui";
import { saveProfile, type ProfileFields } from "@/lib/profile-save";
import { getSession, subscribeSession } from "@/lib/supabase";

export default function Onboarding() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  if (session === undefined) return <Loading />;
  if (session === null) return <Redirect href="/login" />;
  return <ProfileStep userId={session.user.id} initialName={typeof session.user.user_metadata.full_name === "string" ? session.user.user_metadata.full_name : ""} />;
}

function ProfileStep({ userId, initialName }: { userId: string; initialName: string }) {
  const t = useTranslations("onboarding");
  const te = useTranslations("errors");
  const [username, setUsername] = useState("");
  const [name, setName] = useState(initialName);
  const [fields, setFields] = useState<ProfileFields>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const result = await saveProfile(userId, { username, display_name: name });
    setBusy(false);
    if (result.ok) {
      router.replace("/");
      return;
    }
    setFields(result.fields);
    setError(result.error ? te(result.error) : null);
  }

  return (
    <Screen>
      <Brand />
      <Title>{t("title")}</Title>
      <Body>{t("body")}</Body>
      <View className="gap-4">
        <Field
          label={t("username")}
          hint={t("usernameHint")}
          error={fields.username ? te(fields.username) : undefined}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="username"
        />
        <Field label={t("displayName")} value={name} onChangeText={setName} autoComplete="name" textContentType="name" onSubmitEditing={() => void submit()} />
        <FormError>{error}</FormError>
        <Button busy={busy} onPress={() => void submit()}>
          {t("submit")}
        </Button>
      </View>
    </Screen>
  );
}
