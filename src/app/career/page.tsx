import { redirect } from "next/navigation";
import { getOnboardingState } from "@/lib/repository";

export const dynamic="force-dynamic";

export default async function CareerCompatibilityRedirect() {
  const state=await getOnboardingState();
  redirect(state.complete?"/settings/profile":"/onboarding");
}
