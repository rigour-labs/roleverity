import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, vector } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userRole = pgEnum("user_role", ["user", "platform_admin"]);
export const plan = pgEnum("plan", ["free", "paid"]);
export const applicationStage = pgEnum("application_stage", ["saved", "preparing", "applied", "interviewing", "offer", "closed"]);
export const jobStatus = pgEnum("job_status", ["active", "expired", "removed"]);
export const jobSourceKind = pgEnum("job_source_kind", ["greenhouse", "lever", "ashby", "career_page", "public_api", "manual"]);
export const jobRunStatus = pgEnum("job_run_status", ["queued", "running", "succeeded", "failed", "dead_letter"]);
export const campaignStatus = pgEnum("campaign_status", ["draft", "active", "paused", "completed"]);
export const evidenceStatus = pgEnum("evidence_status", ["pending", "verified", "rejected"]);
export const agentRunStatus = pgEnum("agent_run_status", ["queued", "running", "waiting_for_approval", "succeeded", "failed", "cancelled"]);
export const agentActionStatus = pgEnum("agent_action_status", ["proposed", "approved", "rejected", "deferred", "running", "completed", "failed"]);
export const agentRisk = pgEnum("agent_risk", ["read_only", "reversible", "external_side_effect", "sensitive"]);
export const requirementEvidenceStatus = pgEnum("requirement_evidence_status", ["supporting", "conflicting", "missing"]);
export const connectorKind = pgEnum("connector_kind", ["gmail", "microsoft_mail", "microsoft_calendar"]);
export const artifactStatus = pgEnum("artifact_status", ["draft", "approved", "rejected"]);
export const opportunityTrustStatus = pgEnum("opportunity_trust_status", ["confirmed_active", "likely_active", "uncertain", "closed"]);
export const trustSignalOutcome = pgEnum("trust_signal_outcome", ["supports", "conflicts", "unknown"]);
export const sourceApprovalStatus = pgEnum("source_approval_status", ["proposed", "approved", "paused", "quarantined", "rejected"]);
export const sourceAccessMethod = pgEnum("source_access_method", ["official_api", "public_feed", "reviewed_html", "licensed_api", "manual_url"]);
export const opportunityReportStatus = pgEnum("opportunity_report_status", ["open", "reviewing", "resolved", "dismissed"]);
export const campaignJobStage = pgEnum("campaign_job_stage", ["retrieved", "gated_out", "eligible", "matched"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  externalId: text("external_id").notNull(), email: text("email").notNull(), fullName: text("full_name").notNull(),
  role: userRole("role").notNull().default("user"),
  planKey: text("plan_key"), featureKeys: jsonb("feature_keys").$type<string[]>().notNull().default([]),
  entitlementsUpdatedAt: timestamp("entitlements_updated_at", { withTimezone:true }).notNull().defaultNow(),
  suspended: boolean("suspended").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone:true }).notNull().defaultNow(),
}, table => ({ externalIdIdx: uniqueIndex("users_external_id_idx").on(table.externalId), emailIdx: uniqueIndex("users_email_idx").on(table.email) }));

export const invites = pgTable("invites", {
  id: uuid("id").defaultRandom().primaryKey(), email: text("email").notNull(), tokenHash: text("token_hash").notNull(),
  plan: plan("plan").notNull().default("free"), expiresAt: timestamp("expires_at", {withTimezone:true}).notNull(), acceptedAt: timestamp("accepted_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ tokenIdx: uniqueIndex("invites_token_hash_idx").on(table.tokenHash) }));

export const candidateProfiles = pgTable("candidate_profiles", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  headline: text("headline"), summary: text("summary"), targetRoles: jsonb("target_roles").$type<string[]>().notNull().default([]),
  constraints: jsonb("constraints").$type<Record<string,unknown>>().notNull().default({}), profileStrength: integer("profile_strength").notNull().default(0),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userIdx: uniqueIndex("candidate_profiles_user_idx").on(table.userId) }));

export const careerEvidence = pgTable("career_evidence", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), title: text("title").notNull(), detail: text("detail").notNull(), sourceLabel: text("source_label").notNull(),
  organization: text("organization"), roleTitle: text("role_title"), startedAt: timestamp("started_at", {withTimezone:true}), endedAt: timestamp("ended_at", {withTimezone:true}),
  sourceLocation: text("source_location"), confidence: integer("confidence").notNull().default(0), version: integer("version").notNull().default(1),
  verificationStatus: evidenceStatus("verification_status").notNull().default("pending"), verified: boolean("verified").notNull().default(false),
  sourceHash: text("source_hash"), createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userIdx: index("career_evidence_user_idx").on(table.userId), sourceIdx: index("career_evidence_source_hash_idx").on(table.sourceHash) }));

export const campaigns = pgTable("campaigns", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  name: text("name").notNull(), status: campaignStatus("status").notNull().default("draft"), targetRoles: jsonb("target_roles").$type<string[]>().notNull().default([]),
  seniority: jsonb("seniority").$type<string[]>().notNull().default([]), locations: jsonb("locations").$type<string[]>().notNull().default([]), remotePreference: text("remote_preference"),
  compensation: jsonb("compensation").$type<Record<string,unknown>>().notNull().default({}), workAuthorization: text("work_authorization"),
  preferredIndustries: jsonb("preferred_industries").$type<string[]>().notNull().default([]), excludedIndustries: jsonb("excluded_industries").$type<string[]>().notNull().default([]),
  companyPreferences: jsonb("company_preferences").$type<Record<string,unknown>>().notNull().default({}), searchIntensity: text("search_intensity").notNull().default("focused"),
  weeklyMinutes: integer("weekly_minutes").notNull().default(180), aggregateLearningOptIn: boolean("aggregate_learning_opt_in").notNull().default(false),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userIdx:index("campaigns_user_status_idx").on(table.userId,table.status) }));

export const companies = pgTable("companies", {
  id: uuid("id").defaultRandom().primaryKey(), name: text("name").notNull(), primaryDomain: text("primary_domain"),
  aliases: jsonb("aliases").$type<string[]>().notNull().default([]), industry: text("industry"),
  locations: jsonb("locations").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ nameIdx:uniqueIndex("companies_normalized_name_idx").on(sql`lower(${table.name})`), domainIdx:uniqueIndex("companies_primary_domain_idx").on(table.primaryDomain) }));

export const jobSources = pgTable("job_sources", {
  id: uuid("id").defaultRandom().primaryKey(), kind: jobSourceKind("kind").notNull(), name: text("name").notNull(), baseUrl: text("base_url").notNull(),
  configuration: jsonb("configuration").$type<Record<string,unknown>>().notNull().default({}), enabled: boolean("enabled").notNull().default(true), checkpoint: text("checkpoint"),
  approvalStatus: sourceApprovalStatus("approval_status").notNull().default("proposed"), accessMethod: sourceAccessMethod("access_method").notNull().default("official_api"),
  approvedDomains: jsonb("approved_domains").$type<string[]>().notNull().default([]), authorizationEvidence: jsonb("authorization_evidence").$type<string[]>().notNull().default([]),
  rateBudget: integer("rate_budget").notNull().default(3), termsReviewedAt: timestamp("terms_reviewed_at", {withTimezone:true}),
  lastSucceededAt: timestamp("last_succeeded_at", {withTimezone:true}), lastFailedAt: timestamp("last_failed_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ sourceIdx: uniqueIndex("job_sources_kind_url_idx").on(table.kind,table.baseUrl) }));

export const sourceProposals = pgTable("source_proposals", {
  id: uuid("id").defaultRandom().primaryKey(), employerId: uuid("employer_id").references(()=>companies.id,{onDelete:"set null"}),
  sourceType: sourceAccessMethod("source_type").notNull(), name: text("name").notNull(), baseUrl: text("base_url").notNull(),
  domains: jsonb("domains").$type<string[]>().notNull().default([]), authorizationEvidence: jsonb("authorization_evidence").$type<string[]>().notNull().default([]),
  configuration: jsonb("configuration").$type<Record<string,unknown>>().notNull().default({}),
  proposedRateBudget: integer("proposed_rate_budget").notNull().default(3), status: sourceApprovalStatus("status").notNull().default("proposed"),
  discoveredByRunId: uuid("discovered_by_run_id"), reviewedBy: uuid("reviewed_by").references(()=>users.id,{onDelete:"set null"}),
  reviewedAt: timestamp("reviewed_at", {withTimezone:true}), reviewReason: text("review_reason"),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ statusIdx:index("source_proposals_status_created_idx").on(table.status,table.createdAt), urlIdx:uniqueIndex("source_proposals_base_url_idx").on(table.baseUrl) }));

export const jobs = pgTable("jobs", {
  id: uuid("id").defaultRandom().primaryKey(), sourceId: uuid("source_id").references(()=>jobSources.id,{onDelete:"set null"}), companyId: uuid("company_id").references(()=>companies.id,{onDelete:"set null"}), sourceJobId: text("source_job_id"),
  canonicalUrl: text("canonical_url").notNull(), company: text("company").notNull(), title: text("title").notNull(), location: text("location").notNull(),
  workplaceType: text("workplace_type"), description: text("description").notNull(), compensation: jsonb("compensation").$type<Record<string,unknown>>().notNull().default({}),
  status: jobStatus("status").notNull().default("active"), fingerprint: text("fingerprint").notNull(), embedding: vector("embedding",{dimensions:384}),
  trustStatus: opportunityTrustStatus("trust_status").notNull().default("uncertain"), lastVerifiedAt: timestamp("last_verified_at", {withTimezone:true}), nextVerificationAt: timestamp("next_verification_at", {withTimezone:true}),
  lastObservedAt: timestamp("last_observed_at", {withTimezone:true}).notNull().defaultNow(),
  publishedAt: timestamp("published_at", {withTimezone:true}), expiresAt: timestamp("expires_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ fingerprintIdx: uniqueIndex("jobs_fingerprint_idx").on(table.fingerprint), activeIdx: index("jobs_status_published_idx").on(table.status,table.publishedAt) }));

export const campaignJobCandidates = pgTable("campaign_job_candidates", {
  id: uuid("id").defaultRandom().primaryKey(),
  campaignId: uuid("campaign_id").notNull().references(()=>campaigns.id,{onDelete:"cascade"}),
  jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  stage: campaignJobStage("stage").notNull().default("retrieved"),
  retrievalScore: integer("retrieval_score").notNull(),
  hardGateFailures: jsonb("hard_gate_failures").$type<string[]>().notNull().default([]),
  firstConsideredAt: timestamp("first_considered_at", {withTimezone:true}).notNull().defaultNow(),
  lastConsideredAt: timestamp("last_considered_at", {withTimezone:true}).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", {withTimezone:true}).notNull(),
}, table => ({
  campaignJobIdx: uniqueIndex("campaign_job_candidates_campaign_job_idx").on(table.campaignId,table.jobId),
  campaignStageIdx: index("campaign_job_candidates_campaign_stage_idx").on(table.campaignId,table.stage,table.retrievalScore),
  expiryIdx: index("campaign_job_candidates_expiry_idx").on(table.expiresAt),
}));

export const jobObservations = pgTable("job_observations", {
  id: uuid("id").defaultRandom().primaryKey(), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}), sourceId: uuid("source_id").references(()=>jobSources.id,{onDelete:"set null"}),
  checkType: text("check_type").notNull(), available: boolean("available").notNull(), responseStatus: integer("response_status"),
  sourceUrl: text("source_url").notNull(), contentHash: text("content_hash"), metadata: jsonb("metadata").$type<Record<string,unknown>>().notNull().default({}),
  observedAt: timestamp("observed_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ jobTimeIdx:index("job_observations_job_time_idx").on(table.jobId,table.observedAt), sourceTimeIdx:index("job_observations_source_time_idx").on(table.sourceId,table.observedAt) }));

export const jobTrustAssessments = pgTable("job_trust_assessments", {
  id: uuid("id").defaultRandom().primaryKey(), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  status: opportunityTrustStatus("status").notNull(), signals: jsonb("signals").$type<Array<{kind:string;outcome:"supports"|"conflicts"|"unknown";sourceUrl:string;observedAt:string;confidence:number;detail:string}>>().notNull().default([]),
  uncertainties: jsonb("uncertainties").$type<string[]>().notNull().default([]), assessedAt: timestamp("assessed_at", {withTimezone:true}).notNull().defaultNow(),
  nextCheckAt: timestamp("next_check_at", {withTimezone:true}).notNull(), policyVersion: text("policy_version").notNull(),
}, table => ({ jobTimeIdx:index("job_trust_assessments_job_time_idx").on(table.jobId,table.assessedAt) }));

export const companyFacts = pgTable("company_facts", {
  id: uuid("id").defaultRandom().primaryKey(), companyId: uuid("company_id").notNull().references(()=>companies.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), value: jsonb("value").$type<Record<string,unknown>>().notNull(), sourceUrl: text("source_url").notNull(), publisher: text("publisher").notNull(),
  confidence: integer("confidence").notNull(), licensed: boolean("licensed").notNull().default(false), observedAt: timestamp("observed_at", {withTimezone:true}).notNull().defaultNow(), expiresAt: timestamp("expires_at", {withTimezone:true}),
}, table => ({ companyKindIdx:index("company_facts_company_kind_idx").on(table.companyId,table.kind,table.observedAt), sourceIdx:uniqueIndex("company_facts_company_kind_source_idx").on(table.companyId,table.kind,table.sourceUrl) }));

export const opportunityReports = pgTable("opportunity_reports", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), detail: text("detail"), status: opportunityReportStatus("status").notNull().default("open"),
  resolvedBy: uuid("resolved_by").references(()=>users.id,{onDelete:"set null"}), resolvedAt: timestamp("resolved_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ jobStatusIdx:index("opportunity_reports_job_status_idx").on(table.jobId,table.status), userTimeIdx:index("opportunity_reports_user_time_idx").on(table.userId,table.createdAt) }));

export const recruiterContacts = pgTable("recruiter_contacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  name: text("name").notNull(),
  role: text("role").notNull(),
  email: text("email"),
  profileUrl: text("profile_url"),
  sourceUrl: text("source_url").notNull(),
  sourceLabel: text("source_label").notNull(),
  confidence: integer("confidence").notNull().default(50),
  verifiedAt: timestamp("verified_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({
  userJobIdx: index("recruiter_contacts_user_job_idx").on(table.userId,table.jobId),
  uniqueContactIdx: uniqueIndex("recruiter_contacts_user_job_source_idx").on(table.userId,table.jobId,table.sourceUrl),
}));

export const matches = pgTable("matches", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  score: integer("score").notNull(), fit: integer("fit").notNull(), reality: integer("reality").notNull(), potential: integer("potential").notNull(), effort: text("effort").notNull(),
  recommendation: text("recommendation").notNull(), reasons: jsonb("reasons").$type<string[]>().notNull().default([]), userFeedback: text("user_feedback"),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userJobIdx: uniqueIndex("matches_user_job_idx").on(table.userId,table.jobId), scoreIdx:index("matches_user_score_idx").on(table.userId,table.score) }));

export const jobRequirements = pgTable("job_requirements", {
  id: uuid("id").defaultRandom().primaryKey(), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), requirement: text("requirement").notNull(), required: boolean("required").notNull().default(true),
  sourceExcerpt: text("source_excerpt").notNull(), fingerprint: text("fingerprint").notNull(), createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ jobIdx:index("job_requirements_job_idx").on(table.jobId), uniqueIdx:uniqueIndex("job_requirements_job_fingerprint_idx").on(table.jobId,table.fingerprint) }));

export const requirementEvidenceLinks = pgTable("requirement_evidence_links", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  requirementId: uuid("requirement_id").notNull().references(()=>jobRequirements.id,{onDelete:"cascade"}), evidenceId: uuid("evidence_id").references(()=>careerEvidence.id,{onDelete:"cascade"}),
  status: requirementEvidenceStatus("status").notNull(), explanation: text("explanation").notNull(), confidence: integer("confidence").notNull(),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userRequirementIdx:index("requirement_evidence_user_idx").on(table.userId,table.requirementId) }));

export const recommendationVersions = pgTable("recommendation_versions", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  campaignId: uuid("campaign_id").references(()=>campaigns.id,{onDelete:"set null"}), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"cascade"}),
  modelVersion: text("model_version").notNull(), factors: jsonb("factors").$type<Record<string,number>>().notNull(), score: integer("score").notNull(),
  hardGateFailures: jsonb("hard_gate_failures").$type<string[]>().notNull().default([]), explanation: jsonb("explanation").$type<Record<string,unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userJobIdx:index("recommendation_versions_user_job_idx").on(table.userId,table.jobId,table.createdAt) }));

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  campaignId: uuid("campaign_id").references(()=>campaigns.id,{onDelete:"set null"}), kind: text("kind").notNull(), objective: text("objective").notNull(),
  status: agentRunStatus("status").notNull().default("queued"), threadId: text("thread_id").notNull(), input: jsonb("input").$type<Record<string,unknown>>().notNull().default({}),
  output: jsonb("output").$type<Record<string,unknown>>(), lastError: text("last_error"), startedAt: timestamp("started_at", {withTimezone:true}), completedAt: timestamp("completed_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ threadIdx:uniqueIndex("agent_runs_thread_idx").on(table.threadId), userStatusIdx:index("agent_runs_user_status_idx").on(table.userId,table.status) }));

export const agentActions = pgTable("agent_actions", {
  id: uuid("id").defaultRandom().primaryKey(), runId: uuid("run_id").notNull().references(()=>agentRuns.id,{onDelete:"cascade"}), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  specialist: text("specialist").notNull(), title: text("title").notNull(), reason: text("reason").notNull(), evidenceRefs: jsonb("evidence_refs").$type<string[]>().notNull().default([]),
  expectedImpact: text("expected_impact").notNull(), confidence: integer("confidence").notNull(), effortMinutes: integer("effort_minutes").notNull(),
  uncertainties: jsonb("uncertainties").$type<string[]>().notNull().default([]), risk: agentRisk("risk").notNull(), status: agentActionStatus("status").notNull().default("proposed"),
  href: text("href").notNull(), idempotencyKey: text("idempotency_key").notNull(), deferredUntil: timestamp("deferred_until", {withTimezone:true}), decisionReason: text("decision_reason"),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ idempotencyIdx:uniqueIndex("agent_actions_idempotency_idx").on(table.idempotencyKey), userStatusIdx:index("agent_actions_user_status_idx").on(table.userId,table.status,table.createdAt) }));

export const agentObservations = pgTable("agent_observations", {
  id: uuid("id").defaultRandom().primaryKey(), runId: uuid("run_id").notNull().references(()=>agentRuns.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), sourceRef: text("source_ref"), payload: jsonb("payload").$type<Record<string,unknown>>().notNull(),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ runIdx:index("agent_observations_run_idx").on(table.runId,table.createdAt) }));

export const userFeedback = pgTable("user_feedback", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  campaignId: uuid("campaign_id").references(()=>campaigns.id,{onDelete:"set null"}), entityType: text("entity_type").notNull(), entityId: text("entity_id").notNull(),
  signal: text("signal").notNull(), reason: text("reason"), metadata: jsonb("metadata").$type<Record<string,unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userTimeIdx:index("user_feedback_user_time_idx").on(table.userId,table.createdAt) }));

export const connectorAccounts = pgTable("connector_accounts", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), kind: connectorKind("kind").notNull(),
  externalAccountId: text("external_account_id").notNull(), scopes: jsonb("scopes").$type<string[]>().notNull().default([]), status: text("status").notNull().default("active"),
  cursor: text("cursor"), lastSyncedAt: timestamp("last_synced_at", {withTimezone:true}), revokedAt: timestamp("revoked_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userKindIdx:uniqueIndex("connector_accounts_user_kind_idx").on(table.userId,table.kind) }));

export const applications = pgTable("applications", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), jobId: uuid("job_id").notNull().references(()=>jobs.id,{onDelete:"restrict"}),
  campaignId: uuid("campaign_id").references(()=>campaigns.id,{onDelete:"set null"}),
  stage: applicationStage("stage").notNull().default("saved"), nextAction: text("next_action"), dueAt: timestamp("due_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ userJobIdx: uniqueIndex("applications_user_job_idx").on(table.userId,table.jobId), stageIdx:index("applications_user_stage_idx").on(table.userId,table.stage) }));

export const applicationEvents = pgTable("application_events", {
  id: uuid("id").defaultRandom().primaryKey(), applicationId: uuid("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
  actorUserId: uuid("actor_user_id").notNull().references(()=>users.id,{onDelete:"restrict"}), eventType: text("event_type").notNull(), payload: jsonb("payload").$type<Record<string,unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ applicationIdx:index("application_events_application_idx").on(table.applicationId,table.createdAt) }));

export const applicationArtifacts = pgTable("application_artifacts", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), applicationId: uuid("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), content: jsonb("content").$type<Record<string,unknown>>().notNull(), evidenceRefs: jsonb("evidence_refs").$type<string[]>().notNull().default([]),
  inputHash: text("input_hash").notNull(), status: artifactStatus("status").notNull().default("draft"), userEdited: boolean("user_edited").notNull().default(false),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table=>({applicationIdx:index("application_artifacts_application_idx").on(table.userId,table.applicationId,table.createdAt),inputIdx:uniqueIndex("application_artifacts_input_idx").on(table.userId,table.applicationId,table.kind,table.inputHash)}));

export const campaignOutcomes = pgTable("campaign_outcomes", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}), campaignId: uuid("campaign_id").notNull().references(()=>campaigns.id,{onDelete:"cascade"}),
  applicationId: uuid("application_id").references(()=>applications.id,{onDelete:"set null"}), kind: text("kind").notNull(), value: integer("value").notNull().default(1),
  occurredAt: timestamp("occurred_at", {withTimezone:true}).notNull().defaultNow(), metadata: jsonb("metadata").$type<Record<string,unknown>>().notNull().default({}),
}, table => ({ campaignTimeIdx:index("campaign_outcomes_campaign_time_idx").on(table.campaignId,table.occurredAt), applicationKindIdx:uniqueIndex("campaign_outcomes_application_kind_idx").on(table.applicationId,table.kind) }));

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").notNull().references(()=>users.id,{onDelete:"cascade"}),
  kind: text("kind").notNull(), title: text("title").notNull(), body: text("body").notNull(), dedupeKey: text("dedupe_key").notNull(), readAt: timestamp("read_at", {withTimezone:true}),
  createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ dedupeIdx: uniqueIndex("notifications_user_dedupe_idx").on(table.userId,table.dedupeKey), userIdx:index("notifications_user_created_idx").on(table.userId,table.createdAt) }));

export const aiCache = pgTable("ai_cache", {
  key: text("key").primaryKey(), task: text("task").notNull(), provider: text("provider").notNull(), output: jsonb("output").notNull(), inputTokens: integer("input_tokens").notNull().default(0), outputTokens: integer("output_tokens").notNull().default(0),
  expiresAt: timestamp("expires_at", {withTimezone:true}), createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
});

export const providerUsage = pgTable("provider_usage", {
  id: uuid("id").defaultRandom().primaryKey(), userId: uuid("user_id").references(()=>users.id,{onDelete:"set null"}), provider: text("provider").notNull(), capability: text("capability").notNull(),
  unit: text("unit").notNull(), quantity: integer("quantity").notNull(), costCents: integer("cost_cents").notNull().default(0), occurredAt: timestamp("occurred_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ providerTimeIdx:index("provider_usage_provider_time_idx").on(table.provider,table.occurredAt) }));

export const backgroundJobs = pgTable("background_jobs", {
  id: uuid("id").defaultRandom().primaryKey(), kind: text("kind").notNull(), status: jobRunStatus("status").notNull().default("queued"), payload: jsonb("payload").$type<Record<string,unknown>>().notNull(),
  attempts: integer("attempts").notNull().default(0), maxAttempts: integer("max_attempts").notNull().default(4), runAfter: timestamp("run_after", {withTimezone:true}).notNull().defaultNow(),
  lockedAt: timestamp("locked_at", {withTimezone:true}), lastError: text("last_error"), createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ runnableIdx:index("background_jobs_runnable_idx").on(table.status,table.runAfter) }));

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(), value: jsonb("value").notNull(), updatedBy: uuid("updated_by").references(()=>users.id,{onDelete:"set null"}), updatedAt: timestamp("updated_at", {withTimezone:true}).notNull().defaultNow(),
});

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").defaultRandom().primaryKey(), actorUserId: uuid("actor_user_id").references(()=>users.id,{onDelete:"set null"}), action: text("action").notNull(), targetType: text("target_type").notNull(), targetId: text("target_id"), reason: text("reason"), metadata: jsonb("metadata").$type<Record<string,unknown>>().notNull().default({}), createdAt: timestamp("created_at", {withTimezone:true}).notNull().defaultNow(),
}, table => ({ createdIdx:index("audit_events_created_idx").on(table.createdAt) }));
