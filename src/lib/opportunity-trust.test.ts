import { describe,expect,it } from "vitest";
import { assessOpportunityTrust,trustRecommendationCap } from "./opportunity-trust";

const now=new Date("2026-07-15T12:00:00.000Z");
const official=(hoursAgo:number,overrides:Record<string,unknown>={})=>({available:true,observedAt:new Date(now.getTime()-hoursAgo*3_600_000),sourceUrl:"https://jobs.example.com/123",official:true,stableRequisitionId:true,applicationPathValid:true,...overrides});

describe("opportunity trust policy",()=>{
  it("confirms a fresh official listing with stable identity and application path",()=>expect(assessOpportunityTrust({observations:[official(2)],sourceHealthy:true,now}).status).toBe("confirmed_active"));
  it("downgrades stale official evidence instead of presenting false certainty",()=>expect(assessOpportunityTrust({observations:[official(80)],sourceHealthy:true,now}).status).toBe("uncertain"));
  it("requires two healthy absences separated by six hours before closure",()=>{
    const one={...official(1),available:false};
    expect(assessOpportunityTrust({observations:[one,official(12)],sourceHealthy:true,now}).status).toBe("uncertain");
    expect(assessOpportunityTrust({observations:[one,{...official(8),available:false}],sourceHealthy:true,now}).status).toBe("closed");
  });
  it("preserves status during a source outage",()=>expect(assessOpportunityTrust({observations:[],sourceHealthy:false,previousStatus:"confirmed_active",now}).status).toBe("confirmed_active"));
  it("never lets an uncertain opportunity become an apply recommendation",()=>expect(trustRecommendationCap("uncertain","Apply")).toBe("Investigate"));
});
