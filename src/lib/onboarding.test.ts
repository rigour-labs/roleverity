import { describe, expect, it } from "vitest";
import { deriveOnboardingState } from "./onboarding";

describe("deriveOnboardingState", () => {
  it("requires focused onboarding when no profile exists", () => {
    expect(deriveOnboardingState(null)).toEqual({
      complete:false,
      hasProfile:false,
      targetRoles:[],
      needsTargetRole:false,
    });
  });

  it("asks exactly for a target role after resume extraction cannot infer one", () => {
    expect(deriveOnboardingState({onboardingCompletedAt:null,targetRoles:[]})).toMatchObject({
      complete:false,
      hasProfile:true,
      needsTargetRole:true,
    });
  });

  it("uses the persisted completion timestamp instead of evidence counts", () => {
    const completedAt=new Date("2026-07-15T00:00:00.000Z");
    expect(deriveOnboardingState({onboardingCompletedAt:completedAt,targetRoles:["Staff Engineer"]})).toEqual({
      complete:true,
      hasProfile:true,
      targetRoles:["Staff Engineer"],
      needsTargetRole:false,
    });
  });
});
