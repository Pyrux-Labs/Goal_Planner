import { useState, useSyncExternalStore } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { Button, Field, FormError } from "@/components/ui";
import { useProfile } from "@/lib/profile-context";
import { saveProfile, type ProfileFields } from "@/lib/profile-save";
import { getSession, subscribeSession, supabase } from "@/lib/supabase";

export default function Settings() {
  const t = useTranslations("settings");
  const ta = useTranslations("auth");
  const to = useTranslations("onboarding");
  const te = useTranslations("errors");
  const profile = useProfile();
  const email = useSyncExternalStore(subscribeSession, getSession)?.user.email ?? "";
  const [username, setUsername] = useState(profile.username ?? "");
  const [name, setName] = useState(profile.displayName ?? "");
  const [fields, setFields] = useState<ProfileFields>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const result = await saveProfile(profile.id, { username, display_name: name });
    setBusy(false);
    setFields(result.ok ? {} : result.fields);
    setMessage(result.ok ? t("saved") : result.error ? te(result.error) : null);
  }

  return (
    <SafeAreaView className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="gap-6 px-4 py-4" keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" className="font-sans text-3xl font-semibold tracking-tight text-text">
          {t("title")}
        </Text>
        <View className="gap-4">
          <Text accessibilityRole="header" className="font-sans text-xs font-semibold uppercase tracking-wider text-faint">
            {t("profile")}
          </Text>
          <Field
            label={to("username")}
            hint={to("usernameHint")}
            error={fields.username ? te(fields.username) : undefined}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field label={to("displayName")} value={name} onChangeText={setName} />
          <FormError>{message}</FormError>
          <Button busy={busy} onPress={() => void submit()}>
            {t("save")}
          </Button>
        </View>
        <View className="gap-3">
          <Text accessibilityRole="header" className="font-sans text-xs font-semibold uppercase tracking-wider text-faint">
            {t("account")}
          </Text>
          <Text className="font-sans text-muted">{t("signedInAs", { email })}</Text>
          <Button variant="ghost" onPress={() => void supabase.auth.signOut()}>
            {ta("signOut")}
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
