export type ClerkAccessCheck = (requirement: { plan?: string; feature?: string }) => boolean;

function configuredSlugs(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(",").map((slug) => slug.trim()).filter(Boolean))];
}

export interface ClerkEntitlements {
  plan: string | null;
  features: string[];
}

export function resolveClerkEntitlements(
  has: ClerkAccessCheck,
  planPriority = process.env.CLERK_PLAN_PRIORITY,
  featureSlugs = process.env.CLERK_FEATURE_SLUGS,
): ClerkEntitlements {
  const plans = configuredSlugs(planPriority);
  const features = configuredSlugs(featureSlugs).filter((feature) => has({ feature }));
  return {
    plan: plans.find((plan) => has({ plan })) ?? null,
    features,
  };
}
