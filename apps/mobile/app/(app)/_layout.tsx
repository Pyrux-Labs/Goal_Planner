import Feather from "@expo/vector-icons/Feather";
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
        <Tabs.Screen name="index" options={{ title: t("today"), tabBarIcon: ({ color, size }) => <TabIcon name="sun" color={color} size={size} /> }} />
        <Tabs.Screen name="settings" options={{ title: t("settings"), tabBarIcon: ({ color, size }) => <TabIcon name="settings" color={color} size={size} /> }} />
      </Tabs>
    </ProfileContext>
  );
}

function TabIcon({ name, color, size }: { name: "sun" | "settings"; color: unknown; size: number }) {
  return <Feather name={name} color={typeof color === "string" ? color : colors.muted} size={size} />;
}
