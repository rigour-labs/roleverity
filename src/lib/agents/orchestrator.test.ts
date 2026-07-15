import { describe,expect,it } from "vitest";
import { createCampaignGraph,decideNextAction } from "./orchestrator";

describe("campaign orchestrator",()=>{
  const signals=[{id:"job",kind:"application" as const,title:"Review role",reason:"Strong match",evidenceRefs:["e1"],score:95,href:"/opportunities",effortMinutes:10},{id:"interview",kind:"interview" as const,title:"Prepare interview",reason:"Interview is scheduled",evidenceRefs:["e1"],href:"/pipeline",effortMinutes:35}];
  it("prioritizes interview work over application volume",()=>expect(decideNextAction("Reach an interview",signals).proposedActions[0]?.title).toBe("Prepare interview"));
  it("returns an explicit stop state without evidence or pipeline signals",()=>expect(decideNextAction("Reach an interview",[]).stopReason).toContain("add career evidence"));
  it("runs through a checkpointed LangGraph thread",async()=>{const graph=createCampaignGraph();const result=await graph.invoke({objective:"Reach an interview",signals,decision:null},{configurable:{thread_id:"test-thread"}});expect(result.decision?.proposedActions[0]?.title).toBe("Prepare interview");});
});
