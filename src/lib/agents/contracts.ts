import { z } from "zod";

export const impactSchema = z.enum(["low", "medium", "high"]);
export const riskSchema = z.enum(["read_only", "reversible", "external_side_effect", "sensitive"]);
export const specialistSchema = z.enum([
  "career_evidence",
  "market_scout",
  "job_intelligence",
  "match",
  "portfolio_recommender",
  "application_strategy",
  "material",
  "contact_intelligence",
  "tracking",
  "interview_offer",
  "learning",
]);

export const proposedActionSchema = z.object({
  specialist: specialistSchema,
  title: z.string().min(1).max(180),
  reason: z.string().min(1).max(1_000),
  evidenceRefs: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  expectedImpact: impactSchema,
  effortMinutes: z.number().int().min(1).max(480),
  uncertainties: z.array(z.string()).default([]),
  risk: riskSchema,
  href: z.string().startsWith("/"),
  idempotencyKey: z.string().min(12).max(200),
});

export const agentDecisionSchema = z.object({
  objective: z.string().min(1),
  evidenceRefs: z.array(z.string()).default([]),
  proposedActions: z.array(proposedActionSchema),
  confidence: z.number().min(0).max(1),
  expectedImpact: impactSchema,
  uncertainties: z.array(z.string()).default([]),
  stopReason: z.string().optional(),
});

export type ProposedAction = z.infer<typeof proposedActionSchema>;
export type AgentDecision = z.infer<typeof agentDecisionSchema>;

export type Specialist = z.infer<typeof specialistSchema>;
