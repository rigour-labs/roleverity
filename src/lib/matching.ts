import type { JobMatch } from "./types";
import { trustRank } from "./opportunity-trust";

export const MATCH_MODEL_VERSION = "evidence-v2";

export interface MatchFactors {
  evidenceFit: number;
  feasibility: number;
  preference: number;
  growth: number;
  recruiterReachability: number;
  effortPenalty?: number;
  uncertaintyPenalty?: number;
}

export interface EligibilityInput {
  location?: { allowed:string[]; jobLocation:string; remoteAllowed:boolean; jobRemote:boolean };
  workAuthorization?: { requirement?:string; candidate?:string };
  employmentType?: { allowed:string[]; jobType?:string };
  requiredCredentials?: { required:string[]; verified:string[] };
  compensation?: { minimum?:number; maximum?:number };
  exclusions?: { industries:string[]; companyIndustry?:string };
}

function clamp(value:number) {
  return Math.max(0, Math.min(100, value));
}

export function evaluateHardGates(input:EligibilityInput):string[] {
  const failures:string[]=[];
  if (input.location && !input.location.jobRemote && input.location.allowed.length && !input.location.allowed.some((location)=>input.location!.jobLocation.toLowerCase().includes(location.toLowerCase()))) failures.push("Location is outside the campaign's allowed locations.");
  if (input.location && input.location.jobRemote && !input.location.remoteAllowed) failures.push("The role is remote but the campaign excludes remote work.");
  if (input.workAuthorization?.requirement && input.workAuthorization.requirement !== input.workAuthorization.candidate) failures.push("Work-authorization requirements need confirmation.");
  if (input.employmentType?.jobType && input.employmentType.allowed.length && !input.employmentType.allowed.includes(input.employmentType.jobType)) failures.push("Employment type is excluded by the campaign.");
  const verified = new Set(input.requiredCredentials?.verified.map((item)=>item.toLowerCase()) ?? []);
  for (const credential of input.requiredCredentials?.required ?? []) if (!verified.has(credential.toLowerCase())) failures.push(`Required credential is not verified: ${credential}.`);
  if (input.compensation?.minimum && input.compensation.maximum && input.compensation.maximum < input.compensation.minimum) failures.push("Published compensation is below the campaign minimum.");
  if (input.exclusions?.companyIndustry && input.exclusions.industries.some((industry)=>industry.toLowerCase()===input.exclusions!.companyIndustry!.toLowerCase())) failures.push("The company is in an excluded industry.");
  return failures;
}

export function calculateMatchScore(factors:MatchFactors):number {
  const weighted = factors.evidenceFit*.35 + factors.feasibility*.30 + factors.preference*.15 + factors.growth*.10 + factors.recruiterReachability*.10;
  return Math.round(clamp(weighted - (factors.effortPenalty ?? 0) - (factors.uncertaintyPenalty ?? 0)));
}

export function rankJobs(items:JobMatch[]):JobMatch[] {
  return [...items].filter((job)=>job.trust.status!=="closed"&&job.reality>=40&&job.recommendation!=="Skip").sort((a,b)=>trustRank(b.trust.status)-trustRank(a.trust.status)||b.score-a.score||b.potential-a.potential);
}

export function recommendationFor(score:number,feasibility:number,hardGateFailures:string[]=[]):JobMatch["recommendation"] {
  if (hardGateFailures.length || feasibility<40) return "Skip";
  if (score>=80) return "Apply";
  if (score>=65) return "Investigate";
  return "Stretch";
}
