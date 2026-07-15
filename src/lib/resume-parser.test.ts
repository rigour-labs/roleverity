import { describe,expect,it } from "vitest";
import { parseResumeEvidence } from "./resume-parser";

describe("resume evidence parser",()=>{
  const resume=`[Page 1]\nProfessional Experience\nStaff Software Engineer\nAcme Corp | 2022 - Present\n• Reduced deployment time by 40% using automated release checks.\nSkills\nTypeScript, PostgreSQL, Kubernetes\nEducation\nB.Tech in Computer Science, Example University\nCertifications\nAWS Solutions Architect`;

  it("returns exact source text without inventing claims",()=>{
    const candidates=parseResumeEvidence(resume);
    expect(candidates.map(item=>item.detail)).toEqual(expect.arrayContaining([
      "Staff Software Engineer",
      "• Reduced deployment time by 40% using automated release checks.",
      "TypeScript, PostgreSQL, Kubernetes",
      "B.Tech in Computer Science, Example University",
      "AWS Solutions Architect",
    ]));
    expect(candidates.every(item=>resume.includes(item.detail))).toBe(true);
  });

  it("preserves page and line provenance",()=>{
    const achievement=parseResumeEvidence(resume).find(item=>item.kind==="achievement");
    expect(achievement?.sourceLocation).toBe("Page 1, line 4");
  });

  it("bounds output for hostile or oversized input",()=>{
    const input=`Skills\n${Array.from({length:100},(_,index)=>`Skill ${index}`).join("\n")}`;
    expect(parseResumeEvidence(input)).toHaveLength(40);
  });
});
