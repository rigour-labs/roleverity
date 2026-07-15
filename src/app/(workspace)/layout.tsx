import { AppShell } from "@/components/app-shell";
import { getClerkUser } from "@/lib/clerk-session";
import { requireWorkspaceAccount } from "@/lib/repository";

export default async function WorkspaceLayout({children}:{children:React.ReactNode}) {
  const account=await requireWorkspaceAccount();
  const user=await getClerkUser();
  return <AppShell user={{name:user?.fullName??user?.username??"Member"}} account={{role:account.identity.role,plan:account.identity.plan,features:account.identity.features}}>{children}</AppShell>;
}
