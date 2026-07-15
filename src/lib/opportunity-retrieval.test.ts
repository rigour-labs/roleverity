import { describe,expect,it } from "vitest";
import { candidateExpiry, campaignRetrievalScore, retrieveForCampaign } from "./opportunity-retrieval";

const campaign={targetRoles:["Staff Software Engineer"],locations:["Bengaluru"],remotePreference:"Flexible",workAuthorization:"India citizen",excludedIndustries:["Gambling"]};

describe("campaign opportunity retrieval",()=>{
  it("retrieves an adjacent relevant role without requiring an exact title",()=>{
    const score=campaignRetrievalScore(campaign,{title:"Senior Software Engineer",description:"Build distributed platforms",location:"Remote"});
    expect(score).toBeGreaterThanOrEqual(50);
  });

  it("gates unrelated and excluded opportunities before detailed matching",()=>{
    const unrelated=retrieveForCampaign(campaign,{title:"Retail Store Associate",description:"Operate a shop floor",location:"Bengaluru"});
    expect(unrelated.eligible).toBe(false);
    expect(unrelated.hardGateFailures).toContain("Role is outside the active campaign search direction.");
    const excluded=retrieveForCampaign(campaign,{title:"Software Engineer",description:"Build APIs",location:"Bengaluru",industry:"Gambling"});
    expect(excluded.hardGateFailures).toContain("The company is in an excluded industry.");
  });

  it("expires transient campaign candidates after fourteen days",()=>{
    expect(candidateExpiry(new Date("2026-07-15T00:00:00Z")).toISOString()).toBe("2026-07-29T00:00:00.000Z");
  });
});
