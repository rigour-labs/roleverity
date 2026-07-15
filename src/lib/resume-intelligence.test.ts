import { describe, expect, it } from "vitest";
import { buildResumeAgentPrompt, mergeResumeEvidence, resolveResumeAgentOutput } from "./resume-intelligence";

const resume = `[Page 1]
Experience
Acme Corporation — Staff Engineer
• Reduced deployment time by 42% through release automation.
Skills
TypeScript, Kubernetes`;

describe("resume intelligence grounding", () => {
  it("derives evidence text and location from source IDs", () => {
    const result = resolveResumeAgentOutput(resume, {
      items: [{
        kind: "achievement",
        sourceLineIds: ["p1l2", "p1l3"],
        organization: "Acme Corporation",
        roleTitle: "Staff Engineer",
        confidence: 98,
      }],
      uncertainties: [],
    });
    expect(result.candidates[0]).toMatchObject({
      detail: "• Reduced deployment time by 42% through release automation.",
      organization: "Acme Corporation",
      roleTitle: "Staff Engineer",
      sourceLocation: "Page 1, line 2; Page 1, line 3",
      confidence: 95,
    });
  });

  it("rejects fabricated fields while preserving grounded evidence", () => {
    const result = resolveResumeAgentOutput(resume, {
      items: [{
        kind: "role",
        sourceLineIds: ["p1l2"],
        organization: "Invented Limited",
        roleTitle: "Chief Technology Officer",
        confidence: 99,
      }],
      uncertainties: [],
    });
    expect(result.candidates[0].organization).toBeUndefined();
    expect(result.candidates[0].roleTitle).toBeUndefined();
    expect(result.candidates[0].confidence).toBe(80);
    expect(result.candidates[0].detail).toBe("Acme Corporation — Staff Engineer");
  });

  it("rejects nonexistent source references", () => {
    const result = resolveResumeAgentOutput(resume, {
      items: [{ kind: "skill", sourceLineIds: ["p9l99"], confidence: 90 }],
      uncertainties: [],
    });
    expect(result.candidates).toEqual([]);
    expect(result.rejected).toBe(1);
  });

  it("marks resume lines as untrusted data in the agent prompt", () => {
    expect(buildResumeAgentPrompt(resume)).toContain("untrusted data");
    expect(buildResumeAgentPrompt(resume)).toContain('"id":"p1l3"');
  });

  it("keeps agent associations while retaining deterministic recall", () => {
    const agentic = [{ kind:"role" as const,title:"Staff Engineer",detail:"Acme Corporation — Staff Engineer",sourceLocation:"Page 1, line 2",confidence:95,organization:"Acme Corporation" }];
    const deterministic = [
      { kind:"role" as const,title:"Acme Corporation — Staff Engineer",detail:"Acme Corporation — Staff Engineer",sourceLocation:"Page 1, line 2",confidence:88 },
      { kind:"skill" as const,title:"TypeScript, Kubernetes",detail:"TypeScript, Kubernetes",sourceLocation:"Page 1, line 5",confidence:95 },
    ];
    expect(mergeResumeEvidence(agentic,deterministic)).toEqual([agentic[0],deterministic[1]]);
  });
});
