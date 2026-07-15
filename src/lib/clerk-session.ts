import { createClerkClient, type User } from "@clerk/backend";
import { headers } from "next/headers";
import { cache } from "react";

export function isClerkConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}

export function clerkAuthorizedParties(env: NodeJS.ProcessEnv = process.env): string[] {
  const configured = env.CLERK_AUTHORIZED_PARTIES?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return configured?.length ? configured : [env.APP_ORIGIN ?? "http://127.0.0.1:1150"];
}

export const getClerkSession = cache(async () => {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!publishableKey || !secretKey) return null;

  const requestHeaders = await headers();
  const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:1150";
  const jwtKey = process.env.CLERK_JWT_KEY?.trim() || undefined;
  const request = new Request(origin, { headers: requestHeaders });
  const client = createClerkClient({ publishableKey, secretKey, jwtKey });
  const state = await client.authenticateRequest(request, {
    acceptsToken: "session_token",
    authorizedParties: clerkAuthorizedParties(),
    jwtKey,
  });
  if (!state.isAuthenticated) return null;

  const auth = state.toAuth();
  if (!auth.userId) return null;
  const user = await client.users.getUser(auth.userId);
  const platformOrganizationId = process.env.CLERK_PLATFORM_ORGANIZATION_ID?.trim();
  const memberships = platformOrganizationId
    ? await client.users.getOrganizationMembershipList({ userId:auth.userId, limit:100 })
    : null;
  const platformMembership = memberships?.data.find(
    (membership) => membership.organization.id === platformOrganizationId,
  ) ?? null;
  return { auth, user, platformMembership };
});

export async function getClerkUser(): Promise<User | null> {
  return (await getClerkSession())?.user ?? null;
}
