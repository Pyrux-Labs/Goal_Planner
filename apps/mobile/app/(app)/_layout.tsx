import Feather from "@expo/vector-icons/Feather";
import { Redirect, Tabs } from "expo-router";
import { Suspense, use, useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  const palette = colors[useColorScheme() === "light" ? "light" : "dark"];
  const insets = useSafeAreaInsets();
  if (!profile.username) return <Redirect href="/onboarding" />;
  return (
    <ProfileContext value={profile}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: palette["accent-text"],
          tabBarInactiveTintColor: palette.muted,
          tabBarStyle: { backgroundColor: palette.bg, borderTopColor: palette.line, height: 60 + insets.bottom, paddingTop: 6 },
          tabBarLabelStyle: { fontFamily: "Manrope", fontWeight: "600", fontSize: 10, lineHeight: 14 },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t("today"), tabBarIcon: ({ color, size }) => <TabIcon name="sun" color={color} size={size} /> }} />
        <Tabs.Screen name="calendar" options={{ title: t("calendar"), tabBarIcon: ({ color, size }) => <TabIcon name="calendar" color={color} size={size} /> }} />
        <Tabs.Screen name="goals" options={{ title: t("goals"), tabBarIcon: ({ color, size }) => <TabIcon name="target" color={color} size={size} /> }} />
        <Tabs.Screen name="stats" options={{ title: t("stats"), tabBarIcon: ({ color, size }) => <TabIcon name="bar-chart-2" color={color} size={size} /> }} />
        <Tabs.Screen name="settings" options={{ title: t("settings"), tabBarIcon: ({ color, size }) => <TabIcon name="settings" color={color} size={size} /> }} />
      </Tabs>
    </ProfileContext>
  );
}

function TabIcon({ name, color, size }: { name: "sun" | "calendar" | "target" | "bar-chart-2" | "settings"; color: unknown; size: number }) {
  return <Feather name={name} color={typeof color === "string" ? color : colors.dark.muted} size={size} />;
}
