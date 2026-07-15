export type UserRole = "user" | "platform_admin";
export type Plan = "free" | "paid";
export type ApplicationStage = "saved" | "preparing" | "applied" | "interviewing" | "offer" | "closed";
export type JobSourceKind = "greenhouse" | "lever" | "ashby" | "career_page" | "public_api" | "manual";
export type OpportunityTrustStatus = "confirmed_active" | "likely_active" | "uncertain" | "closed";

export interface TrustSignal {
  kind: string;
  outcome: "supports" | "conflicts" | "unknown";
  sourceUrl: string;
  observedAt: string;
  confidence: number;
  detail: string;
}

export interface JobMatch {
  id: string; company: string; companyInitials: string; title: string; location: string;
  workplace: "Remote" | "Hybrid" | "On-site"; compensation: string; source: JobSourceKind;
  publishedLabel: string; score: number; fit: number; reality: number; potential: number;
  effort: "Low" | "Medium" | "High"; recommendation: "Apply" | "Investigate" | "Stretch" | "Skip";
  reasons: string[];
  canonicalUrl: string;
  trust: {
    status: OpportunityTrustStatus;
    lastVerifiedAt?: string;
    nextVerificationAt?: string;
    signals: TrustSignal[];
    uncertainties: string[];
    sourceLabel: string;
  };
  companyFacts: Array<{kind:string;summary:string;sourceUrl:string;publisher:string;observedAt:string;confidence:number}>;
  contactPath?: RecruiterContact;
}

export interface RecruiterContact {
  id: string;
  name: string;
  role: string;
  email?: string;
  profileUrl?: string;
  sourceUrl: string;
  sourceLabel: string;
  confidence: number;
  verifiedAt?: string;
}

export interface Application {
  id: string; company: string; title: string; stage: ApplicationStage; nextAction: string;
  dueLabel: string; matchScore: number;
}

export interface Campaign {
  id: string;
  name: string;
  status: "draft" | "active" | "paused" | "completed";
  targetRoles: string[];
  seniority: string[];
  locations: string[];
  remotePreference?: string;
  workAuthorization?: string;
  preferredIndustries: string[];
  excludedIndustries: string[];
  searchIntensity: string;
  weeklyMinutes: number;
  aggregateLearningOptIn: boolean;
}

export interface TodayAction {
  id: string;
  title: string;
  reason: string;
  evidenceRefs: string[];
  supportingEvidence: Array<{
    id: string;
    title: string;
    detail: string;
    context?: string;
  }>;
  expectedImpact: "low" | "medium" | "high";
  confidence: number;
  effortMinutes: number;
  uncertainties: string[];
  href: string;
  status: "proposed" | "approved" | "rejected" | "deferred" | "running" | "completed" | "failed";
}

export interface CareerEvidence {
  id: string; type: "achievement" | "role" | "skill" | "education" | "certification";
  title: string; detail: string; source: string; verified: boolean;
}

export interface PlatformUsage { workers: number; database: number; ai: number; queue: number; notifications: number; }
