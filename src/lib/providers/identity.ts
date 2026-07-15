import { resolveClerkEntitlements } from "@/lib/clerk-entitlements";
import { getClerkSession } from "@/lib/clerk-session";

export type PlatformRole = "user" | "platform_admin";

export interface Identity {
  externalId: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  plan: string | null;
  features: string[];
  platformPermissions: string[];
}

export interface IdentityProvider { current(): Promise<Identity | null>; }

export function platformRole(
  organizationRole: unknown,
  permissions: readonly string[] = [],
  adminPermission = process.env.CLERK_PLATFORM_ADMIN_PERMISSION?.trim(),
): PlatformRole {
  if (organizationRole === "org:admin") return "platform_admin";
  if (adminPermission && permissions.includes(adminPermission)) return "platform_admin";
  return "user";
}

class ClerkIdentityProvider implements IdentityProvider {
  async current(): Promise<Identity | null> {
    const session = await getClerkSession();
    if (!session) return null;

    const { auth, user, platformMembership } = session;
    const entitlements = resolveClerkEntitlements((requirement) => requirement.feature
      ? auth.has({ feature:requirement.feature })
      : auth.has({ plan:requirement.plan! }));
    return {
      externalId: user.id,
      email: user.primaryEmailAddress?.emailAddress ?? "",
      fullName: user.fullName ?? user.username ?? "Member",
      role: platformRole(platformMembership?.role, platformMembership?.permissions),
      plan: entitlements.plan,
      features: entitlements.features,
      platformPermissions:platformMembership?.permissions ?? [],
    };
  }
}

export function createIdentityProvider(): IdentityProvider { return new ClerkIdentityProvider(); }
