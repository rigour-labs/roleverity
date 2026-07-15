export type OnboardingRecord = {
  onboardingCompletedAt: Date | null;
  targetRoles: string[];
} | null;

export type OnboardingState = {
  complete: boolean;
  hasProfile: boolean;
  targetRoles: string[];
  needsTargetRole: boolean;
};

export function deriveOnboardingState(profile: OnboardingRecord): OnboardingState {
  const targetRoles = profile?.targetRoles.filter((role) => role.trim().length > 1) ?? [];
  return {
    complete: Boolean(profile?.onboardingCompletedAt),
    hasProfile: Boolean(profile),
    targetRoles,
    needsTargetRole: Boolean(profile) && targetRoles.length === 0,
  };
}
