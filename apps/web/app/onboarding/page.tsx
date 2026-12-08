import { redirect } from "next/navigation";
import { getViewer } from "@/lib/profile";
import { resumeStep } from "@/lib/onboarding";

export default async function OnboardingIndex() {
  const { profile } = await getViewer();
  if (profile.username && profile.onboarded_at) redirect("/");
  redirect(`/onboarding/${resumeStep(profile)}`);
}
