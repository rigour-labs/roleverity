import { evaluateHardGates, type EligibilityInput } from "./matching";

export const CAMPAIGN_CANDIDATE_TTL_DAYS = 14;

export interface CampaignRetrievalInput {
  targetRoles: string[];
  locations: string[];
  remotePreference?: string | null;
  workAuthorization?: string | null;
  excludedIndustries: string[];
}

export interface RetrievalJobInput {
  title: string;
  description: string;
  location: string;
  workplaceType?: string | null;
  industry?: string | null;
}

const ignoredTerms = new Set(["and", "the", "for", "with", "senior", "lead", "staff", "principal", "manager"]);

function terms(value:string) {
  return new Set(value.toLowerCase().match(/[a-z0-9+#.]{3,}/g)?.filter(term=>!ignoredTerms.has(term)) ?? []);
}

function overlap(left:Set<string>,right:Set<string>) {
  if (!left.size) return 0;
  return [...left].filter(term=>right.has(term)).length/left.size;
}

export function campaignRetrievalScore(campaign:CampaignRetrievalInput,job:RetrievalJobInput) {
  const titleTerms=terms(job.title);
  const descriptionTerms=terms(job.description);
  const roleScore=Math.max(0,...campaign.targetRoles.map(role=>{
    const roleTerms=terms(role);
    return overlap(roleTerms,titleTerms)*80+overlap(roleTerms,descriptionTerms)*20;
  }));
  const remote=/remote/i.test(`${job.workplaceType ?? ""} ${job.location}`);
  const locationCompatible=remote||!campaign.locations.length||campaign.locations.some(location=>job.location.toLowerCase().includes(location.toLowerCase()));
  return Math.max(0,Math.min(100,Math.round(roleScore+(locationCompatible?10:0))));
}

export function retrieveForCampaign(campaign:CampaignRetrievalInput,job:RetrievalJobInput) {
  const retrievalScore=campaignRetrievalScore(campaign,job);
  const remote=/remote/i.test(`${job.workplaceType ?? ""} ${job.location}`);
  const remoteAllowed=!campaign.remotePreference||!/on.?site only/i.test(campaign.remotePreference);
  const eligibility:EligibilityInput={
    location:{allowed:campaign.locations,jobLocation:job.location,remoteAllowed,jobRemote:remote},
    workAuthorization:/united states only|us only|authorized to work in (the )?u\.?s\.?/i.test(job.description)
      ? {requirement:"us_authorized",candidate:campaign.workAuthorization ?? ""}
      : undefined,
    exclusions:{industries:campaign.excludedIndustries,companyIndustry:job.industry ?? undefined},
  };
  const hardGateFailures=evaluateHardGates(eligibility);
  if (retrievalScore<25) hardGateFailures.unshift("Role is outside the active campaign search direction.");
  return {retrievalScore,hardGateFailures,eligible:hardGateFailures.length===0};
}

export function candidateExpiry(from=new Date()) {
  return new Date(from.getTime()+CAMPAIGN_CANDIDATE_TTL_DAYS*86_400_000);
}
