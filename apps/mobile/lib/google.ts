import type { ErrorKey } from "@gp/core";
import { Platform } from "react-native";
import { errorKeyOf } from "./auth";
import { supabase } from "./supabase";

// The web OAuth client (the ID token's audience, which Supabase checks). Read literally so Expo inlines it.
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID as string | undefined;

/** Native Google sign-in exists only in a build (not Expo Go or the web export) with a client configured. */
export const googleAvailable = Platform.OS !== "web" && Boolean(webClientId);

export type GoogleResult = "ok" | "cancelled" | ErrorKey;

/** Google account chooser → ID token → Supabase session (signInWithIdToken). */
export async function signInWithGoogle(): Promise<GoogleResult> {
  if (!webClientId) return "unknown";
  try {
    // Loaded on demand: the native module is missing in Expo Go.
    const { GoogleSignin, isCancelledResponse } = await import("@react-native-google-signin/google-signin");
    GoogleSignin.configure({ webClientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return "cancelled";
    const token = response.data.idToken;
    if (!token) return "unknown";
    const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token });
    return errorKeyOf(error) ?? "ok";
  } catch {
    return "unknown";
  }
}
