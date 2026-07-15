import { UserProfile } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { requireWorkspaceAccount } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  await requireWorkspaceAccount();
  return <div className="page">
    <div className="page-header"><div><div className="eyebrow">Clerk account</div><h1>Identity and billing.</h1><p className="lede">Manage your profile, connected sign-in methods, security, and subscription in one place.</p></div></div>
    <UserProfile routing="path" path="/account" appearance={clerkAppearance} />
  </div>;
}
