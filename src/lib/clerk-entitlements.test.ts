import { describe, expect, it, vi } from "vitest";
import { resolveClerkEntitlements } from "./clerk-entitlements";
import { platformRole } from "./providers/identity";

describe("Clerk authorization mapping", () => {
  it("selects the highest-priority active plan and active features", () => {
    const has = vi.fn(({ plan, feature }: { plan?: string; feature?: string }) => plan === "pro" || feature === "interview-prep");

    expect(resolveClerkEntitlements(has, "enterprise,pro,free", "ai-copilot,interview-prep")).toEqual({
      plan:"pro",
      features:["interview-prep"],
    });
  });

  it("does not invent a free plan when Clerk has no matching entitlement", () => {
    expect(resolveClerkEntitlements(() => false, "pro,free", "ai-copilot")).toEqual({ plan:null, features:[] });
  });

  it("maps the configured Clerk organization role and permissions", () => {
    expect(platformRole("org:admin")).toBe("platform_admin");
    expect(platformRole("org:member", ["org:platform:manage"], "org:platform:manage")).toBe("platform_admin");
    expect(platformRole("org:member", [], "org:platform:manage")).toBe("user");
    expect(platformRole("platform_admin")).toBe("user");
  });
});
