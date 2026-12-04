import { Redirect, Stack, usePathname } from "expo-router";
import { useSyncExternalStore } from "react";
import { Loading } from "@/components/ui";
import { getSession, subscribeSession } from "@/lib/supabase";

export default function AuthLayout() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  const pathname = usePathname();
  if (session === undefined) return <Loading />;
  // /reset signs in with the recovery code first and then sets the password: it leaves on its own.
  if (session && pathname !== "/reset") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
