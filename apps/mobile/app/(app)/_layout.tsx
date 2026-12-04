import { Redirect, Tabs } from "expo-router";
import { Suspense, use, useSyncExternalStore } from "react";
import { useTranslations } from "use-intl";
import colors from "@/colors";
import { Loading } from "@/components/ui";
import { ProfileContext } from "@/lib/profile-context";
import { profileOf } from "@/lib/profile";
import { getSession, subscribeSession } from "@/lib/supabase";

export default function AppLayout() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  if (session === undefined) return <Loading />;
  if (session === null) return <Redirect href="/login" />;
  return (
    <Suspense fallback={<Loading />}>
      <SignedIn userId={session.user.id} />
    </Suspense>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const profile = use(profileOf(userId));
  const t = useTranslations("nav");
  if (!profile.username) return <Redirect href="/onboarding" />;
  return (
    <ProfileContext value={profile}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t("today") }} />
        <Tabs.Screen name="settings" options={{ title: t("settings") }} />
      </Tabs>
    </ProfileContext>
  );
}
