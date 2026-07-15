export const TRUST_POLICY_VERSION = "opportunity-trust-v1";

export type OpportunityTrustStatus = "confirmed_active" | "likely_active" | "uncertain" | "closed";
export type TrustSignalOutcome = "supports" | "conflicts" | "unknown";

export interface TrustSignal {
  kind: string;
  outcome: TrustSignalOutcome;
  sourceUrl: string;
  observedAt: string;
  confidence: number;
  detail: string;
}

export interface TrustObservation {
  available: boolean;
  observedAt: Date;
  sourceUrl: string;
  responseStatus?: number;
  official: boolean;
  stableRequisitionId: boolean;
  applicationPathValid: boolean;
  explicitClosed?: boolean;
}

export interface OpportunityTrustAssessment {
  status: OpportunityTrustStatus;
  signals: TrustSignal[];
  uncertainties: string[];
  assessedAt: Date;
  nextCheckAt: Date;
  policyVersion: string;
}

const HOUR = 3_600_000;

export function assessOpportunityTrust(input: {
  observations: TrustObservation[];
  now?: Date;
  sourceHealthy: boolean;
  previousStatus?: OpportunityTrustStatus;
}): OpportunityTrustAssessment {
  const now = input.now ?? new Date();
  const observations = [...input.observations].sort((left, right) => right.observedAt.getTime() - left.observedAt.getTime());
  const latest = observations[0];
  const latestAvailable = observations.find((observation) => observation.available);
  const unavailable = observations.filter((observation) => !observation.available);
  const separatedAbsences = unavailable.some((observation, index) => unavailable.slice(index + 1).some((other) => Math.abs(observation.observedAt.getTime() - other.observedAt.getTime()) >= 6 * HOUR));
  const explicitClosed = observations.some((observation) => observation.explicitClosed);
  const signals: TrustSignal[] = [];
  const uncertainties: string[] = [];

  if (!input.sourceHealthy) {
    uncertainties.push("The official source is temporarily unavailable, so verification is paused.");
    return {
      status: input.previousStatus === "closed" ? "closed" : input.previousStatus ?? "uncertain",
      signals,
      uncertainties,
      assessedAt: now,
      nextCheckAt: new Date(now.getTime() + 6 * HOUR),
      policyVersion: TRUST_POLICY_VERSION,
    };
  }

  if (explicitClosed || separatedAbsences) {
    const evidence = observations.find((observation) => observation.explicitClosed) ?? unavailable[0];
    signals.push({kind:"listing_availability", outcome:"conflicts", sourceUrl:evidence?.sourceUrl ?? "", observedAt:(evidence?.observedAt ?? now).toISOString(), confidence:95, detail:explicitClosed ? "The official source reports this listing as closed." : "The listing was absent in two healthy-source checks at least six hours apart."});
    return {status:"closed", signals, uncertainties, assessedAt:now, nextCheckAt:new Date(now.getTime() + 7 * 24 * HOUR), policyVersion:TRUST_POLICY_VERSION};
  }

  if (!latestAvailable?.official) {
    uncertainties.push("The listing has not yet been confirmed on an approved official employer or ATS source.");
    return {status:"uncertain", signals, uncertainties, assessedAt:now, nextCheckAt:new Date(now.getTime() + 6 * HOUR), policyVersion:TRUST_POLICY_VERSION};
  }

  const ageHours = Math.max(0, (now.getTime() - latestAvailable.observedAt.getTime()) / HOUR);
  signals.push({kind:"official_source", outcome:"supports", sourceUrl:latestAvailable.sourceUrl, observedAt:latestAvailable.observedAt.toISOString(), confidence:98, detail:"The listing was found on an approved official employer or ATS source."});
  signals.push({kind:"requisition_identity", outcome:latestAvailable.stableRequisitionId?"supports":"unknown", sourceUrl:latestAvailable.sourceUrl, observedAt:latestAvailable.observedAt.toISOString(), confidence:latestAvailable.stableRequisitionId?95:45, detail:latestAvailable.stableRequisitionId?"The source provides a stable requisition identifier.":"A stable requisition identifier was not available."});
  signals.push({kind:"application_path", outcome:latestAvailable.applicationPathValid?"supports":"conflicts", sourceUrl:latestAvailable.sourceUrl, observedAt:latestAvailable.observedAt.toISOString(), confidence:latestAvailable.applicationPathValid?95:80, detail:latestAvailable.applicationPathValid?"The official application path is valid.":"The application path could not be validated."});

  if (!latestAvailable.applicationPathValid) uncertainties.push("The official application path needs another check.");
  if (!latestAvailable.stableRequisitionId) uncertainties.push("The listing does not expose a stable requisition identifier.");
  if (latest && !latest.available) uncertainties.push("The most recent check did not find the listing; one more healthy-source check is required before closure.");

  if (ageHours <= 24 && latestAvailable.stableRequisitionId && latestAvailable.applicationPathValid && latest?.available) {
    return {status:"confirmed_active", signals, uncertainties, assessedAt:now, nextCheckAt:new Date(now.getTime() + 24 * HOUR), policyVersion:TRUST_POLICY_VERSION};
  }
  if (ageHours <= 72 && latest?.available) {
    return {status:"likely_active", signals, uncertainties, assessedAt:now, nextCheckAt:new Date(now.getTime() + 12 * HOUR), policyVersion:TRUST_POLICY_VERSION};
  }
  uncertainties.push("The official confirmation is older than the current verification window.");
  return {status:"uncertain", signals, uncertainties, assessedAt:now, nextCheckAt:new Date(now.getTime() + 6 * HOUR), policyVersion:TRUST_POLICY_VERSION};
}

export function trustRecommendationCap(status: OpportunityTrustStatus, recommendation: "Apply" | "Investigate" | "Stretch" | "Skip") {
  if (status === "closed") return "Skip" as const;
  if (status === "uncertain" && recommendation === "Apply") return "Investigate" as const;
  return recommendation;
}

export function trustRank(status: OpportunityTrustStatus) {
  return {confirmed_active:4, likely_active:3, uncertain:2, closed:0}[status];
}
