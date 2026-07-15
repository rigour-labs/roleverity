import { requireOnboardingComplete } from "@/lib/repository";

export default async function ReadyWorkspaceLayout({children}:{children:React.ReactNode}) {
  await requireOnboardingComplete();
  return children;
}
