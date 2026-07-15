import { z } from "zod";
import { riskSchema } from "@/lib/agents/contracts";

export interface AgentToolDefinition<TInput extends z.ZodType, TOutput extends z.ZodType> {
  name: string;
  description: string;
  input: TInput;
  output: TOutput;
  risk: z.infer<typeof riskSchema>;
  requiresApproval: boolean;
  authorization: {
    scope: "user_owned" | "platform_admin";
    subjectField?: string;
  };
  budget: {
    requests: number;
    tokens: number;
    costCents: number;
  };
  timeoutMs: number;
  maxAttempts: number;
  retryableErrors: readonly string[];
  terminalFailure: string;
}

export function defineAgentTool<TInput extends z.ZodType, TOutput extends z.ZodType>(
  definition: AgentToolDefinition<TInput, TOutput>,
) {
  if (definition.risk === "external_side_effect" || definition.risk === "sensitive") {
    if (!definition.requiresApproval) throw new Error(`${definition.name} must require explicit approval.`);
  }
  if (definition.budget.requests < 1 || definition.budget.tokens < 0 || definition.budget.costCents < 0) {
    throw new Error(`${definition.name} has an invalid execution budget.`);
  }
  if (definition.authorization.scope === "user_owned" && !definition.authorization.subjectField) {
    throw new Error(`${definition.name} must identify its authorization subject.`);
  }
  return Object.freeze(definition);
}

export const agentToolRegistry = {
  inspectCareerEvidence: defineAgentTool({
    name: "inspect_career_evidence",
    description: "Read user-owned, verified career evidence for matching.",
    input: z.object({ userId: z.uuid(), evidenceIds: z.array(z.uuid()).max(100) }),
    output: z.object({ evidence: z.array(z.object({ id:z.uuid(), title:z.string(), detail:z.string(), verified:z.boolean() })) }),
    risk: "read_only", requiresApproval: false,
    authorization: { scope:"user_owned", subjectField:"userId" },
    budget: { requests:1, tokens:0, costCents:0 },
    timeoutMs: 5_000, maxAttempts: 1, retryableErrors:[], terminalFailure:"Return no evidence and stop the dependent decision.",
  }),
  proposeOpportunitySource: defineAgentTool({
    name:"propose_opportunity_source",
    description:"Record a bounded exceptional source for platform-admin compliance review without activating it.",
    input:z.object({name:z.string().min(2).max(120),sourceType:z.enum(["official_api","public_feed","reviewed_html","licensed_api"]),baseUrl:z.url({protocol:/^https$/}),domains:z.array(z.string()).min(1).max(10),authorizationEvidence:z.array(z.string()).min(1).max(10),proposedRateBudget:z.number().int().min(1).max(20),idempotencyKey:z.string().min(12)}),
    output:z.object({proposalId:z.uuid(),status:z.literal("proposed"),active:z.literal(false)}),
    risk:"reversible",requiresApproval:false,
    authorization:{scope:"platform_admin"},budget:{requests:3,tokens:0,costCents:0},timeoutMs:10_000,maxAttempts:2,retryableErrors:["database_unavailable"],terminalFailure:"Record the discovery failure and leave the source inactive.",
  }),
  activatePolicyApprovedAtsSource: defineAgentTool({
    name:"activate_policy_approved_ats_source",
    description:"Activate a discovered Greenhouse, Lever, or Ashby employer board only when its exact endpoint matches the versioned built-in policy and passes a health check.",
    input:z.object({name:z.string().min(2).max(120),kind:z.enum(["greenhouse","lever","ashby"]),companyBoardSlug:z.string().regex(/^[a-zA-Z0-9_-]{2,80}$/),identityEvidence:z.array(z.string()).min(1).max(5),idempotencyKey:z.string().min(12)}),
    output:z.object({sourceId:z.uuid(),active:z.literal(true),policyVersion:z.string(),healthCheckedAt:z.iso.datetime()}),
    risk:"reversible",requiresApproval:false,authorization:{scope:"platform_admin"},budget:{requests:4,tokens:0,costCents:0},timeoutMs:30_000,maxAttempts:2,retryableErrors:["timeout","source_unavailable"],terminalFailure:"Leave the discovered board inactive and record it for administrator review.",
  }),
  verifyOpportunity: defineAgentTool({
    name:"verify_opportunity",
    description:"Recheck an opportunity against approved sources and write an auditable observation.",
    input:z.object({userId:z.uuid(),jobId:z.uuid(),idempotencyKey:z.string().min(12)}),
    output:z.object({jobId:z.uuid(),status:z.enum(["confirmed_active","likely_active","uncertain","closed"]),assessedAt:z.iso.datetime()}),
    risk:"reversible",requiresApproval:false,
    authorization:{scope:"user_owned",subjectField:"userId"},budget:{requests:4,tokens:0,costCents:0},timeoutMs:30_000,maxAttempts:3,retryableErrors:["timeout","source_unavailable"],terminalFailure:"Preserve the previous trust state and expose the source outage as uncertainty.",
  }),
  recordCompanyFact: defineAgentTool({
    name:"record_company_fact",
    description:"Store a decision-relevant company fact only with a public or licensed source and observation date.",
    input:z.object({companyId:z.uuid(),kind:z.string().min(2).max(80),summary:z.string().min(2).max(500),sourceUrl:z.url({protocol:/^https$/}),publisher:z.string().min(2).max(120),observedAt:z.iso.datetime(),confidence:z.number().int().min(0).max(100),licensed:z.boolean(),idempotencyKey:z.string().min(12)}),
    output:z.object({factId:z.uuid(),sourceUrl:z.url()}),risk:"reversible",requiresApproval:false,
    authorization:{scope:"platform_admin"},budget:{requests:2,tokens:0,costCents:0},timeoutMs:10_000,maxAttempts:2,retryableErrors:["database_unavailable"],terminalFailure:"Do not display the unsupported company claim.",
  }),
  proposeApplicationPacket: defineAgentTool({
    name: "propose_application_packet",
    description: "Create a draft application packet using verified evidence only.",
    input: z.object({ userId:z.uuid(), jobId:z.uuid(), evidenceIds:z.array(z.uuid()).min(1).max(30), idempotencyKey:z.string().min(12) }),
    output: z.object({ draftId:z.uuid(), unsupportedClaims:z.array(z.string()) }),
    risk: "reversible", requiresApproval: true,
    authorization: { scope:"user_owned", subjectField:"userId" },
    budget: { requests:2, tokens:8_000, costCents:0 },
    timeoutMs: 60_000, maxAttempts: 2, retryableErrors:["capacity","timeout"], terminalFailure:"Preserve the previous draft and expose a retry action.",
  }),
  sendOutreach: defineAgentTool({
    name: "send_outreach",
    description: "Send an approved message through a separately connected mailbox.",
    input: z.object({ userId:z.uuid(), contactId:z.uuid(), approvedDraftId:z.uuid(), idempotencyKey:z.string().min(12) }),
    output: z.object({ providerMessageId:z.string(), sentAt:z.iso.datetime() }),
    risk: "external_side_effect", requiresApproval: true,
    authorization: { scope:"user_owned", subjectField:"userId" },
    budget: { requests:1, tokens:0, costCents:0 },
    timeoutMs: 30_000, maxAttempts: 1, retryableErrors:[], terminalFailure:"Record the failure without retrying or sending a second message.",
  }),
} as const;
