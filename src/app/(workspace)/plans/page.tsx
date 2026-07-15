import { PricingTable } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { requireWorkspaceAccount } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function PlansPage() {
  await requireWorkspaceAccount();
  return <div className="page">
    <div className="page-header"><div><div className="eyebrow">Plans and features</div><h1>Choose the access you need.</h1><p className="lede">Plans, checkout, subscription changes, and feature access are managed securely by Clerk Billing.</p></div></div>
    <PricingTable for="user" newSubscriptionRedirectUrl="/settings" appearance={clerkAppearance} checkoutProps={{ appearance:clerkAppearance }} />
  </div>;
}
