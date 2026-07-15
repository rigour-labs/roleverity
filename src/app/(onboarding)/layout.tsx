import { OnboardingHeader } from "@/components/onboarding-header";
import { requireWorkspaceAccount } from "@/lib/repository";

export default async function OnboardingLayout({children}:{children:React.ReactNode}) {
  await requireWorkspaceAccount();
  return <div className="onboarding-layout"><OnboardingHeader/><main>{children}</main></div>;
}
