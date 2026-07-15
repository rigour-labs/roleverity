import { describe,expect,it } from "vitest";
import { z } from "zod";
import { agentToolRegistry,defineAgentTool } from "./tools";
describe("agent tool safety",()=>{
  const policy={authorization:{scope:"platform_admin" as const},budget:{requests:1,tokens:0,costCents:0},retryableErrors:[],terminalFailure:"Stop."};
  it("requires approval for external side effects",()=>expect(()=>defineAgentTool({name:"unsafe",description:"unsafe",input:z.object({}),output:z.object({}),risk:"external_side_effect",requiresApproval:false,timeoutMs:1_000,maxAttempts:1,...policy})).toThrow("explicit approval"));
  it("keeps outreach single-attempt and approval-gated",()=>{expect(agentToolRegistry.sendOutreach.requiresApproval).toBe(true);expect(agentToolRegistry.sendOutreach.maxAttempts).toBe(1);expect(agentToolRegistry.sendOutreach.budget.costCents).toBe(0);expect(agentToolRegistry.sendOutreach.authorization.subjectField).toBe("userId");});
  it("rejects missing user ownership subjects",()=>expect(()=>defineAgentTool({name:"unsafe-user-read",description:"unsafe",input:z.object({}),output:z.object({}),risk:"read_only",requiresApproval:false,timeoutMs:1_000,maxAttempts:1,...policy,authorization:{scope:"user_owned"}})).toThrow("authorization subject"));
  it("keeps discovered sources inactive until admin review",()=>{expect(agentToolRegistry.proposeOpportunitySource.output.parse({proposalId:"75d271f4-b167-4fbb-9ec8-9ec59e2c2fb4",status:"proposed",active:false}).active).toBe(false);expect(agentToolRegistry.proposeOpportunitySource.authorization.scope).toBe("platform_admin");});
  it("requires provenance for company intelligence",()=>expect(()=>agentToolRegistry.recordCompanyFact.input.parse({companyId:"75d271f4-b167-4fbb-9ec8-9ec59e2c2fb4",kind:"layoff",summary:"Claim without a source",publisher:"Unknown",observedAt:new Date().toISOString(),confidence:50,licensed:false,idempotencyKey:"company-fact-1"})).toThrow());
});
