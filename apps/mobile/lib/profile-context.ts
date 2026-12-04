import { createContext, use } from "react";
import type { Profile } from "./agenda";

export const ProfileContext = createContext<Profile | null>(null);

export function useProfile(): Profile {
  const profile = use(ProfileContext);
  if (!profile) throw new Error("useProfile outside the signed-in layout");
  return profile;
}
