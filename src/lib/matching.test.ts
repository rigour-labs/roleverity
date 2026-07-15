import { describe, expect, it } from "vitest";
import { calculateMatchScore, evaluateHardGates, rankJobs, recommendationFor } from "./matching";
const jobs = [{ id:"job", company:"Example", companyInitials:"EX", title:"Engineer", location:"Remote", workplace:"Remote" as const, compensation:"Not disclosed", source:"manual" as const, canonicalUrl:"https://example.com/jobs/1",publishedLabel:"Today", score:90, fit:91, reality:88, potential:92, effort:"Low" as const, recommendation:"Apply" as const, reasons:[],trust:{status:"confirmed_active" as const,signals:[],uncertainties:[],sourceLabel:"Example careers"},companyFacts:[] }];

describe("explainable matching", () => {
  it("uses the versioned evidence weighting and explicit penalties", () => {
    const factors={evidenceFit:90,feasibility:80,preference:70,growth:60,recruiterReachability:50};
    expect(calculateMatchScore(factors)).toBe(77);
    expect(calculateMatchScore({...factors,effortPenalty:8})).toBe(69);
  });

  it("filters impossible and skipped roles before ranking", () => {
    const impossible = { ...jobs[0], id:"blocked", reality:20, score:99 };
    expect(rankJobs([impossible, ...jobs]).map((job) => job.id)).not.toContain("blocked");
  });

  it("ranks trust before fit score",()=>{const uncertain={...jobs[0],id:"uncertain",score:99,trust:{...jobs[0].trust,status:"uncertain" as const}};expect(rankJobs([uncertain,...jobs])[0].id).toBe("job");});

  it("never recommends applying when a hard reality gate fails", () => {
    expect(recommendationFor(99, 35)).toBe("Skip");
    expect(recommendationFor(86, 90,["Authorization unknown"])).toBe("Skip");
    expect(recommendationFor(86, 90)).toBe("Apply");
  });

  it("applies hard gates before recommendation scoring",()=>expect(evaluateHardGates({compensation:{minimum:150_000,maximum:120_000},exclusions:{industries:["Gambling"],companyIndustry:"Gambling"}})).toEqual(["Published compensation is below the campaign minimum.","The company is in an excluded industry."]));
});
