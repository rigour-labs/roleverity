import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { and, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { agentActions, agentRuns, applicationArtifacts, applicationEvents, applications, auditEvents, backgroundJobs, campaignJobCandidates, campaignOutcomes, campaigns, candidateProfiles, careerEvidence, companies, companyFacts, jobObservations, jobRequirements, jobs, jobSources, jobTrustAssessments, matches, notifications, opportunityReports, platformSettings, providerUsage, recruiterContacts, recommendationVersions, requirementEvidenceLinks, sourceProposals, userFeedback, users } from "@/db/schema";
import { getDatabase } from "@/lib/db";
import { createIdentityProvider } from "@/lib/providers/identity";
import type { Application, ApplicationStage, Campaign, JobMatch, RecruiterContact, TodayAction } from "@/lib/types";
import { calculateMatchScore, evaluateHardGates, MATCH_MODEL_VERSION, recommendationFor } from "@/lib/matching";
import { extractPublishedContact } from "@/lib/contact-intelligence";
import { createCampaignGraph, type CampaignSignal } from "@/lib/agents/orchestrator";
import { getAgentCheckpointer } from "@/lib/agents/checkpointer";
import { z } from "zod";
import { extractAtomicRequirements, requirementEvidenceOverlap } from "@/lib/job-intelligence";
import { packetApprovalBlockers } from "@/lib/application-materials";
import { deriveOnboardingState } from "@/lib/onboarding";
import { assessOpportunityTrust, trustRecommendationCap } from "@/lib/opportunity-trust";
import { candidateExpiry, retrieveForCampaign } from "@/lib/opportunity-retrieval";
import { createJobSourceAdapter, matchesBuiltInAtsPolicy } from "@/lib/job-sources";

export async function currentAccount() {
  const identity = await createIdentityProvider().current();
  if (!identity) return null;
  const db = getDatabase();
  if (!db) throw new Error("DATABASE_URL is required.");
  const [user] = await db.select().from(users).where(eq(users.externalId, identity.externalId)).limit(1);
  if (user) {
    const featuresChanged = user.featureKeys.length !== identity.features.length || user.featureKeys.some((feature, index) => feature !== identity.features[index]);
    if (user.fullName !== identity.fullName || user.email !== identity.email || user.role !== identity.role || user.planKey !== identity.plan || featuresChanged) {
      const now = new Date();
      const [updated] = await db.update(users).set({
        fullName:identity.fullName,
        email:identity.email,
        role:identity.role,
        planKey:identity.plan,
        featureKeys:identity.features,
        entitlementsUpdatedAt:now,
        updatedAt:now,
      }).where(eq(users.id,user.id)).returning();
      return { identity, userId: updated.id };
    }
    return { identity, userId: user.id };
  }
  const [created] = await db.insert(users).values({
    externalId:identity.externalId,
    email:identity.email,
    fullName:identity.fullName,
    role:identity.role,
    planKey:identity.plan,
    featureKeys:identity.features,
  }).onConflictDoNothing({ target:users.externalId }).returning();
  if (created) return { identity, userId: created.id };
  const [existing] = await db.select().from(users).where(eq(users.externalId, identity.externalId)).limit(1);
  return { identity, userId: existing.id };
}

export async function requireWorkspaceAccount() {
  const account = await currentAccount();
  if (!account) redirect("/sign-in");
  return account;
}

export async function getOnboardingState() {
  const db = getDatabase();
  const account = await requireWorkspaceAccount();
  if (!db) throw new Error("DATABASE_URL is required.");
  const [profile] = await db.select({
    onboardingCompletedAt:candidateProfiles.onboardingCompletedAt,
    targetRoles:candidateProfiles.targetRoles,
  }).from(candidateProfiles).where(eq(candidateProfiles.userId,account.userId)).limit(1);
  return deriveOnboardingState(profile ?? null);
}

export async function requireOnboardingComplete() {
  const state = await getOnboardingState();
  if (!state.complete) redirect("/onboarding");
  return state;
}

async function notifyPlatformAdminsDiscoveryUnavailable(db:NonNullable<ReturnType<typeof getDatabase>>) {
  const admins=await db.select({id:users.id}).from(users).where(eq(users.role,"platform_admin"));
  if(!admins.length)return;
  await db.insert(notifications).values(admins.map(admin=>({userId:admin.id,kind:"error",title:"Opportunity discovery unavailable",body:"No enabled job sources exist. Configure an approved source, then retry failed discovery work.",dedupeKey:"discovery-unavailable:no-enabled-sources"}))).onConflictDoNothing();
}

function workplace(value: string | null): JobMatch["workplace"] {
  const normalized = value?.toLowerCase();
  if (normalized === "remote") return "Remote";
  if (normalized === "on-site" || normalized === "onsite") return "On-site";
  return "Hybrid";
}

export async function listJobMatches(): Promise<JobMatch[]> {
  const db = getDatabase();
  const account = await requireWorkspaceAccount();
  if (!db || !account.userId) return [];
  const rows = await db.select({ job: jobs, match: matches, source:jobSources })
    .from(matches)
    .innerJoin(jobs, eq(jobs.id, matches.jobId))
    .leftJoin(jobSources,eq(jobSources.id,jobs.sourceId))
    .where(and(eq(matches.userId, account.userId),eq(jobs.status,"active")))
    .orderBy(desc(matches.score));
  if (!rows.length) return [];
  const assessments=await db.select().from(jobTrustAssessments).where(inArray(jobTrustAssessments.jobId,rows.map(({job})=>job.id))).orderBy(desc(jobTrustAssessments.assessedAt));
  const latestAssessment=new Map<string,typeof assessments[number]>();
  for(const assessment of assessments)if(!latestAssessment.has(assessment.jobId))latestAssessment.set(assessment.jobId,assessment);
  const companyIds=rows.map(({job})=>job.companyId).filter((id):id is string=>Boolean(id));
  const facts=companyIds.length?await db.select().from(companyFacts).where(inArray(companyFacts.companyId,companyIds)).orderBy(desc(companyFacts.observedAt)):[];
  const factsByCompany=new Map<string,typeof facts>();for(const fact of facts){const current=factsByCompany.get(fact.companyId)??[];if(current.length<8){current.push(fact);factsByCompany.set(fact.companyId,current);}}
  const contacts = await db.select().from(recruiterContacts)
    .where(and(eq(recruiterContacts.userId, account.userId), inArray(recruiterContacts.jobId, rows.map(({job}) => job.id))))
    .orderBy(desc(recruiterContacts.confidence), desc(recruiterContacts.verifiedAt));
  const bestContactByJob = new Map<string, typeof contacts[number]>();
  for (const contact of contacts) if (!bestContactByJob.has(contact.jobId)) bestContactByJob.set(contact.jobId, contact);
  return rows.map(({ job, match, source }) => {
    const assessment=latestAssessment.get(job.id);
    const recommendation=trustRecommendationCap(job.trustStatus,match.recommendation as JobMatch["recommendation"]);
    return ({
    id: job.id,
    company: job.company,
    companyInitials: job.company.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
    title: job.title,
    location: job.location,
    workplace: workplace(job.workplaceType),
    compensation: String((job.compensation as { display?: string }).display ?? "Not disclosed"),
    source: source?.kind ?? "manual",
    canonicalUrl:job.canonicalUrl,
    publishedLabel: job.publishedAt ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
      -Math.max(0, Math.floor((Date.now() - job.publishedAt.getTime()) / 86_400_000)), "day",
    ) : "Recently added",
    score: match.score,
    fit: match.fit,
    reality: match.reality,
    potential: match.potential,
    effort: match.effort as JobMatch["effort"],
    recommendation,
    reasons: match.reasons,
    trust:{status:job.trustStatus,lastVerifiedAt:job.lastVerifiedAt?.toISOString(),nextVerificationAt:job.nextVerificationAt?.toISOString(),signals:assessment?.signals??[],uncertainties:assessment?.uncertainties??["This opportunity has not completed official-source verification."],sourceLabel:source?.name??"Candidate-submitted URL"},
    companyFacts:(job.companyId?factsByCompany.get(job.companyId):undefined)?.map(fact=>({kind:fact.kind,summary:String((fact.value as {summary?:unknown}).summary??"Sourced company information"),sourceUrl:fact.sourceUrl,publisher:fact.publisher,observedAt:fact.observedAt.toISOString(),confidence:fact.confidence}))??[],
    contactPath: (() => {
      const contact = bestContactByJob.get(job.id);
      if (!contact) return undefined;
      return {
        id:contact.id, name:contact.name, role:contact.role,
        email:contact.email ?? undefined, profileUrl:contact.profileUrl ?? undefined,
        sourceUrl:contact.sourceUrl, sourceLabel:contact.sourceLabel,
        confidence:contact.confidence, verifiedAt:contact.verifiedAt?.toISOString(),
      } satisfies RecruiterContact;
    })(),
  });});
}

export async function listApplications(): Promise<Application[]> {
  const db = getDatabase();
  const account = await requireWorkspaceAccount();
  if (!db || !account.userId) return [];
  const rows = await db.select({ application: applications, job: jobs, match: matches })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .leftJoin(matches, and(eq(matches.jobId, jobs.id), eq(matches.userId, account.userId)))
    .where(eq(applications.userId, account.userId))
    .orderBy(desc(applications.updatedAt));
  return rows.map(({ application, job, match }) => ({
    id: application.id,
    company: job.company,
    title: job.title,
    stage: application.stage,
    nextAction: application.nextAction ?? "Choose next action",
    dueLabel: application.dueAt ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(application.dueAt) : "No deadline",
    matchScore: match?.score ?? 0,
  }));
}

export async function getApplicationWorkspace(id:string){const db=getDatabase();const account=await requireWorkspaceAccount();if(!db)throw new Error("DATABASE_URL is required.");const [row]=await db.select({application:applications,job:jobs,match:matches}).from(applications).innerJoin(jobs,eq(jobs.id,applications.jobId)).leftJoin(matches,and(eq(matches.jobId,jobs.id),eq(matches.userId,account.userId))).where(and(eq(applications.id,id),eq(applications.userId,account.userId))).limit(1);if(!row)return null;const [evidence,artifacts,contacts]=await Promise.all([db.select().from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.verificationStatus,"verified"))).orderBy(desc(careerEvidence.updatedAt)),db.select().from(applicationArtifacts).where(and(eq(applicationArtifacts.userId,account.userId),eq(applicationArtifacts.applicationId,id))).orderBy(desc(applicationArtifacts.updatedAt)),db.select().from(recruiterContacts).where(and(eq(recruiterContacts.userId,account.userId),eq(recruiterContacts.jobId,row.job.id))).orderBy(desc(recruiterContacts.confidence))]);return {...row,evidence,artifacts,contacts};}

export const applicationPacketSchema=z.object({resumeSummary:z.string().trim().min(20).max(4_000),coverLetter:z.string().trim().min(20).max(8_000),outreachNote:z.string().trim().min(10).max(2_000),unsupportedClaims:z.array(z.string()).max(30).default([])});
export async function saveApplicationPacket(applicationId:string,content:z.infer<typeof applicationPacketSchema>,evidenceRefs:string[]){const value=applicationPacketSchema.parse(content);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [owned]=await db.select({id:applications.id}).from(applications).where(and(eq(applications.id,applicationId),eq(applications.userId,account.userId))).limit(1);if(!owned)throw new Error("Application not found.");const inputHash=createHash("sha256").update(JSON.stringify({content:value,evidenceRefs:[...evidenceRefs].sort()})).digest("hex");const [artifact]=await db.insert(applicationArtifacts).values({userId:account.userId,applicationId,kind:"application_packet",content:value,evidenceRefs,inputHash,status:"draft"}).onConflictDoUpdate({target:[applicationArtifacts.userId,applicationArtifacts.applicationId,applicationArtifacts.kind,applicationArtifacts.inputHash],set:{updatedAt:new Date()}}).returning();await db.update(applications).set({stage:"preparing",nextAction:"Review and approve the evidence-grounded application packet",updatedAt:new Date()}).where(and(eq(applications.id,applicationId),eq(applications.userId,account.userId)));return artifact;}

export async function updateApplicationArtifact(id:string,input:{content?:unknown;status?:"draft"|"approved"|"rejected"}){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const content=input.content?applicationPacketSchema.parse(input.content):undefined;const [existing]=await db.select().from(applicationArtifacts).where(and(eq(applicationArtifacts.id,id),eq(applicationArtifacts.userId,account.userId))).limit(1);if(!existing)return null;const effective=applicationPacketSchema.parse(content??existing.content);const blockers=packetApprovalBlockers(effective,existing.evidenceRefs);if(input.status==="approved"&&blockers.length)throw new Error(blockers[0]);const [artifact]=await db.update(applicationArtifacts).set({...(content?{content,userEdited:true}:{}),...(input.status?{status:input.status}:{}),updatedAt:new Date()}).where(and(eq(applicationArtifacts.id,id),eq(applicationArtifacts.userId,account.userId))).returning();if(artifact&&input.status==="approved"){await db.update(applications).set({nextAction:"Submit on the official employer application page",updatedAt:new Date()}).where(and(eq(applications.id,artifact.applicationId),eq(applications.userId,account.userId)));await db.insert(userFeedback).values({userId:account.userId,entityType:"application_artifact",entityId:id,signal:"approved",metadata:{userEdited:artifact.userEdited}});}return artifact??null;}

export async function getCareerWorkspace() {
  const db = getDatabase();
  const account = await requireWorkspaceAccount();
  if (!db || !account.userId) return { evidence:[], profile:null };
  const [evidenceRows, profileRows] = await Promise.all([
    db.select().from(careerEvidence).where(eq(careerEvidence.userId, account.userId)).orderBy(desc(careerEvidence.createdAt)),
    db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, account.userId)).limit(1),
  ]);
  return { evidence:evidenceRows, profile:profileRows[0] ?? null };
}

export const evidenceInputSchema=z.object({
  kind:z.enum(["achievement","role","skill","education","certification"]), title:z.string().trim().min(2).max(180), detail:z.string().trim().min(4).max(2_000),
  sourceLabel:z.string().trim().min(2).max(180), sourceLocation:z.string().trim().max(180).optional(), organization:z.string().trim().max(180).optional(),
  roleTitle:z.string().trim().max(180).optional(), confidence:z.number().int().min(0).max(100),
});
export const evidenceBatchInputSchema=z.object({items:z.array(evidenceInputSchema).min(1).max(60),verify:z.boolean().default(false)});

export async function addCareerEvidence(input:z.infer<typeof evidenceInputSchema>) {
  const value=evidenceInputSchema.parse(input); const db=getDatabase(); const account=await currentAccount(); if(!db||!account)throw new Error("Database persistence is not configured.");
  const sourceHash=createHash("sha256").update(`${value.sourceLabel}|${value.title}|${value.detail}`.toLowerCase()).digest("hex");
  const [existing]=await db.select().from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.sourceHash,sourceHash))).limit(1);
  if(existing)return existing;
  const [created]=await db.insert(careerEvidence).values({...value,userId:account.userId,sourceHash,verificationStatus:"pending",verified:false}).returning();
  return created;
}

export async function addCareerEvidenceBatch(input:z.infer<typeof evidenceBatchInputSchema>) {
  const value=evidenceBatchInputSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");
  return db.transaction(async transaction=>{
    const saved=[];
    for(const item of value.items){
      const sourceHash=createHash("sha256").update(`${item.sourceLabel}|${item.title}|${item.detail}`.toLowerCase()).digest("hex");
      const [existing]=await transaction.select().from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.sourceHash,sourceHash))).limit(1);
      const verificationStatus=value.verify?"verified":"pending";const verified=value.verify;
      const [evidence]=existing
        ? await transaction.update(careerEvidence).set({...item,...(existing.verified?{}:{verificationStatus,verified}),updatedAt:new Date()}).where(and(eq(careerEvidence.id,existing.id),eq(careerEvidence.userId,account.userId))).returning()
        : await transaction.insert(careerEvidence).values({...item,userId:account.userId,sourceHash,verificationStatus,verified}).returning();
      if(evidence){saved.push(evidence);if(value.verify)await transaction.insert(userFeedback).values({userId:account.userId,entityType:"career_evidence",entityId:evidence.id,signal:"verified",metadata:{source:"profile_confirmation"}});}
    }
    return saved;
  });
}

export async function bootstrapCareerFromResume(input:z.infer<typeof evidenceBatchInputSchema>){
  const evidence=await addCareerEvidenceBatch({...input,verify:false});const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");
  const targetRoles=[...new Set(evidence.filter(item=>item.kind==="role").map(item=>item.roleTitle||item.title).filter(title=>title.length<=100))].slice(0,4);
  const headline=targetRoles[0]??evidence.find(item=>item.kind==="achievement")?.title??null;
  const onboardingCompletedAt=targetRoles.length?new Date():null;
  await db.insert(candidateProfiles).values({userId:account.userId,headline,targetRoles,profileStrength:Math.min(95,40+Math.min(evidence.length,20)*2),onboardingCompletedAt}).onConflictDoUpdate({target:candidateProfiles.userId,set:{headline,targetRoles,profileStrength:Math.min(95,40+Math.min(evidence.length,20)*2),...(onboardingCompletedAt?{onboardingCompletedAt}:{}),updatedAt:new Date()}});
  let [campaign]=await db.select().from(campaigns).where(and(eq(campaigns.userId,account.userId),or(eq(campaigns.status,"active"),eq(campaigns.status,"draft")))).orderBy(desc(campaigns.updatedAt)).limit(1);
  if(!campaign&&targetRoles.length)[campaign]=await db.insert(campaigns).values({userId:account.userId,name:"Agent-inferred search",status:"active",targetRoles,seniority:[],locations:[],remotePreference:"flexible",preferredIndustries:[],excludedIndustries:[],searchIntensity:"focused",weeklyMinutes:180,aggregateLearningOptIn:false}).returning();
  const [{value:enabledSources}]=await db.select({value:count()}).from(jobSources).where(and(eq(jobSources.enabled,true),eq(jobSources.approvalStatus,"approved")));
  let discoveryQueued=false;
  if(campaign?.status==="active"&&enabledSources>0){
    const [queued]=await db.select({id:backgroundJobs.id}).from(backgroundJobs).where(and(eq(backgroundJobs.kind,"discover_campaign"),or(eq(backgroundJobs.status,"queued"),eq(backgroundJobs.status,"running")),sql`${backgroundJobs.payload}->>'userId' = ${account.userId}`)).limit(1);
    if(!queued){await db.insert(backgroundJobs).values({kind:"discover_campaign",payload:{campaignId:campaign.id,userId:account.userId,requestBudget:3}});discoveryQueued=true;}
  }
  if(enabledSources===0)await notifyPlatformAdminsDiscoveryUnavailable(db);
  await db.insert(notifications).values({userId:account.userId,kind:"success",title:"Career profile created",body:discoveryQueued?"Your agent is preparing opportunity discovery.":targetRoles.length?"Your profile and search direction are ready.":"Add one target role to finish setup.",dedupeKey:`resume-profile:${account.userId}:${evidence.length}`}).onConflictDoNothing();
  return {evidenceCount:evidence.length,targetRoles,discoveryQueued,needsTargetRole:!targetRoles.length,onboardingCompleted:Boolean(onboardingCompletedAt)};
}

export async function getDiscoveryExperience(){const db=getDatabase();const account=await requireWorkspaceAccount();if(!db)throw new Error("DATABASE_URL is required.");const [[sources],[running]] = await Promise.all([db.select({value:count()}).from(jobSources).where(and(eq(jobSources.enabled,true),eq(jobSources.approvalStatus,"approved"))),db.select({value:count()}).from(backgroundJobs).where(and(or(eq(backgroundJobs.status,"queued"),eq(backgroundJobs.status,"running")),sql`${backgroundJobs.payload}->>'userId' = ${account.userId}`))]);return {status:running.value>0?"working":sources.value>0?"ready":"unavailable" as "working"|"ready"|"unavailable"};}

export async function confirmCareerProfile(){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");return db.transaction(async transaction=>{const pending=await transaction.select({id:careerEvidence.id}).from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.verificationStatus,"pending")));if(pending.length){await transaction.update(careerEvidence).set({verificationStatus:"verified",verified:true,updatedAt:new Date()}).where(and(eq(careerEvidence.userId,account.userId),inArray(careerEvidence.id,pending.map(item=>item.id))));for(const item of pending)await transaction.insert(userFeedback).values({userId:account.userId,entityType:"career_evidence",entityId:item.id,signal:"verified",metadata:{source:"profile_confirmation"}});}return {verified:pending.length};});}

const profileEditSchema=z.object({items:z.array(z.object({id:z.uuid(),title:z.string().trim().min(2).max(180),detail:z.string().trim().min(4).max(2_000)})).min(1).max(60)});
export async function updateCareerProfile(input:z.infer<typeof profileEditSchema>){const value=profileEditSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");return db.transaction(async transaction=>{const updated=[];for(const item of value.items){const [row]=await transaction.update(careerEvidence).set({title:item.title,detail:item.detail,version:sql`${careerEvidence.version}+1`,verificationStatus:"verified",verified:true,updatedAt:new Date()}).where(and(eq(careerEvidence.id,item.id),eq(careerEvidence.userId,account.userId))).returning();if(row)updated.push(row);}return updated;});}

export async function reviewCareerEvidence(id:string,status:"verified"|"rejected") {
  const db=getDatabase(); const account=await currentAccount(); if(!db||!account)throw new Error("Database persistence is not configured.");
  const [updated]=await db.update(careerEvidence).set({verificationStatus:status,verified:status==="verified",updatedAt:new Date()}).where(and(eq(careerEvidence.id,id),eq(careerEvidence.userId,account.userId))).returning();
  if(updated)await db.insert(userFeedback).values({userId:account.userId,entityType:"career_evidence",entityId:id,signal:status});
  return updated??null;
}

function toCampaign(row:typeof campaigns.$inferSelect):Campaign {
  return {
    id:row.id, name:row.name, status:row.status, targetRoles:row.targetRoles, seniority:row.seniority,
    locations:row.locations, remotePreference:row.remotePreference ?? undefined, workAuthorization:row.workAuthorization ?? undefined,
    preferredIndustries:row.preferredIndustries, excludedIndustries:row.excludedIndustries,
    searchIntensity:row.searchIntensity, weeklyMinutes:row.weeklyMinutes, aggregateLearningOptIn:row.aggregateLearningOptIn,
  };
}

export async function getActiveCampaign():Promise<Campaign|null> {
  const db=getDatabase(); const account=await requireWorkspaceAccount();
  if(!db) throw new Error("DATABASE_URL is required.");
  const [row]=await db.select().from(campaigns).where(and(eq(campaigns.userId,account.userId),or(eq(campaigns.status,"active"),eq(campaigns.status,"draft")))).orderBy(desc(campaigns.updatedAt)).limit(1);
  return row ? toCampaign(row) : null;
}

export const campaignInputSchema=z.object({
  name:z.string().trim().min(2).max(80), targetRoles:z.array(z.string().trim().min(2).max(100)).min(1).max(12),
  seniority:z.array(z.string().trim().min(2).max(60)).max(8).default([]), locations:z.array(z.string().trim().min(2).max(100)).max(12).default([]),
  remotePreference:z.enum(["remote","hybrid","on_site","flexible"]), workAuthorization:z.string().trim().max(160).optional(),
  preferredIndustries:z.array(z.string().trim().min(2).max(100)).max(12).default([]), excludedIndustries:z.array(z.string().trim().min(2).max(100)).max(12).default([]),
  searchIntensity:z.enum(["light","focused","intensive"]), weeklyMinutes:z.number().int().min(30).max(2_400), aggregateLearningOptIn:z.boolean().default(false),
});

export async function saveCampaign(input:z.infer<typeof campaignInputSchema>):Promise<Campaign> {
  const value=campaignInputSchema.parse(input); const db=getDatabase(); const account=await currentAccount();
  if(!db||!account) throw new Error("Database persistence is not configured.");
  const [existing]=await db.select().from(campaigns).where(and(eq(campaigns.userId,account.userId),or(eq(campaigns.status,"active"),eq(campaigns.status,"draft")))).orderBy(desc(campaigns.updatedAt)).limit(1);
  const [row]=existing
    ? await db.update(campaigns).set({...value,status:"active",updatedAt:new Date()}).where(and(eq(campaigns.id,existing.id),eq(campaigns.userId,account.userId))).returning()
    : await db.insert(campaigns).values({...value,userId:account.userId,status:"active"}).returning();
  const [{value:evidenceCount}]=await db.select({value:count()}).from(careerEvidence).where(eq(careerEvidence.userId,account.userId));
  const onboardingCompletedAt=evidenceCount>0?new Date():null;
  await db.insert(candidateProfiles).values({userId:account.userId,targetRoles:value.targetRoles,onboardingCompletedAt}).onConflictDoUpdate({target:candidateProfiles.userId,set:{targetRoles:value.targetRoles,...(onboardingCompletedAt?{onboardingCompletedAt}:{}),updatedAt:new Date()}});
  await db.insert(notifications).values({userId:account.userId,kind:"success",title:"Campaign activated",body:`Discovery and matching will prioritize ${value.targetRoles.join(", ")}.`,dedupeKey:`campaign-activated:${row.id}:${row.updatedAt.toISOString()}`}).onConflictDoNothing();
  return toCampaign(row);
}

function actionProjection(row:typeof agentActions.$inferSelect,supportingEvidence:TodayAction["supportingEvidence"]=[]):TodayAction {
  return {id:row.id,title:row.title,reason:row.reason,evidenceRefs:row.evidenceRefs,supportingEvidence,expectedImpact:row.expectedImpact as TodayAction["expectedImpact"],confidence:row.confidence/100,effortMinutes:row.effortMinutes,uncertainties:row.uncertainties,href:row.href,status:row.status};
}

export async function getTodayWorkspace() {
  const db=getDatabase(); const account=await requireWorkspaceAccount();
  if(!db) throw new Error("DATABASE_URL is required.");
  const [campaignRows,evidenceRows,pendingEvidenceRows,applicationRows,matchRows,actionRows,discovery]=await Promise.all([
    db.select().from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).orderBy(desc(campaigns.updatedAt)).limit(1),
    db.select().from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.verificationStatus,"verified"))),
    db.select({value:count()}).from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.verificationStatus,"pending"))),
    db.select({application:applications,job:jobs}).from(applications).innerJoin(jobs,eq(jobs.id,applications.jobId)).where(eq(applications.userId,account.userId)).orderBy(desc(applications.updatedAt)),
    db.select({match:matches,job:jobs}).from(matches).innerJoin(jobs,eq(jobs.id,matches.jobId)).where(eq(matches.userId,account.userId)).orderBy(desc(matches.score)).limit(10),
    db.select().from(agentActions).where(and(eq(agentActions.userId,account.userId),eq(agentActions.status,"proposed"))).orderBy(desc(agentActions.createdAt)).limit(1),
    getDiscoveryExperience(),
  ]);
  const action=actionRows[0];
  const supportingEvidence=action?action.evidenceRefs.flatMap(ref=>{
    const careerItem=evidenceRows.find(item=>item.id===ref);
    if(careerItem)return [{id:careerItem.id,title:careerItem.title,detail:careerItem.detail,context:[careerItem.roleTitle,careerItem.organization].filter(Boolean).join(" · ")||undefined}];
    const applicationItem=applicationRows.find(item=>item.application.id===ref);
    if(applicationItem)return [{id:applicationItem.application.id,title:`${applicationItem.job.title} at ${applicationItem.job.company}`,detail:`Currently ${applicationItem.application.stage} in your pipeline.`,context:applicationItem.job.location}];
    return [];
  }):[];
  return {campaign:campaignRows[0]?toCampaign(campaignRows[0]):null,evidenceCount:evidenceRows.length,pendingEvidenceCount:pendingEvidenceRows[0]?.value??0,applications:applicationRows,matches:matchRows,action:action?actionProjection(action,supportingEvidence):null,discovery};
}

export async function refreshTodayAction():Promise<TodayAction|null> {
  const db=getDatabase(); const account=await currentAccount();
  if(!db||!account) throw new Error("Database persistence is not configured.");
  const [activeDeferral]=await db.select({id:agentActions.id}).from(agentActions).where(and(eq(agentActions.userId,account.userId),eq(agentActions.status,"deferred"),gte(agentActions.deferredUntil,new Date()))).limit(1);
  if(activeDeferral)return null;
  const [campaign]=await db.select().from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).orderBy(desc(campaigns.updatedAt)).limit(1);
  if(!campaign) return null;
  const [applicationRows,matchRows,evidenceRows]=await Promise.all([
    db.select({application:applications,job:jobs}).from(applications).innerJoin(jobs,eq(jobs.id,applications.jobId)).where(eq(applications.userId,account.userId)),
    db.select({match:matches,job:jobs}).from(matches).innerJoin(jobs,eq(jobs.id,matches.jobId)).where(eq(matches.userId,account.userId)).orderBy(desc(matches.score)).limit(10),
    db.select().from(careerEvidence).where(and(eq(careerEvidence.userId,account.userId),eq(careerEvidence.verificationStatus,"verified"))),
  ]);
  const signals:CampaignSignal[]=[];
  for(const {application,job} of applicationRows){
    if(application.stage==="interviewing") signals.push({id:application.id,kind:"interview",title:`Prepare evidence for your ${job.company} interview`,reason:"Interview preparation is the highest-leverage action in the active pipeline.",evidenceRefs:evidenceRows.slice(0,5).map(item=>item.id),dueAt:application.dueAt?.toISOString(),href:"/pipeline",effortMinutes:35});
    else if(application.dueAt&&application.dueAt.getTime()<Date.now()+48*3_600_000) signals.push({id:application.id,kind:"deadline",title:`Complete the next step for ${job.company}`,reason:"This application has a deadline within 48 hours.",evidenceRefs:[application.id],dueAt:application.dueAt.toISOString(),href:"/pipeline",effortMinutes:20});
    else if(application.stage==="applied"&&Date.now()-application.updatedAt.getTime()>5*86_400_000) signals.push({id:application.id,kind:"follow_up",title:`Follow up on ${job.company}`,reason:"The application has had no recorded movement for five days.",evidenceRefs:[application.id],href:"/pipeline",effortMinutes:8});
  }
  for(const {match,job} of matchRows.slice(0,5)) if(match.recommendation!=="Skip") signals.push({id:job.id,kind:"application",title:`Review ${job.title} at ${job.company}`,reason:`The ${MATCH_MODEL_VERSION} recommendation scored this opportunity ${match.score}/100.`,evidenceRefs:evidenceRows.slice(0,5).map(item=>item.id),score:match.score,href:"/opportunities",effortMinutes:12,uncertainties:match.reasons.filter(reason=>/confirm|unknown|missing/i.test(reason))});
  if(!evidenceRows.length) signals.push({id:campaign.id,kind:"evidence_gap",title:"Confirm your career profile",reason:"Application and interview materials need your approval before the agent can use them externally.",evidenceRefs:[],href:"/settings/profile",effortMinutes:10,uncertainties:["Your career profile has not been confirmed."]});
  if(!matchRows.length&&evidenceRows.length) signals.push({id:campaign.id,kind:"discovery",title:"Discover opportunities for this campaign",reason:"The campaign has verified evidence but no analyzed opportunities yet.",evidenceRefs:evidenceRows.slice(0,5).map(item=>item.id),href:"/opportunities",effortMinutes:5});
  const threadId=`campaign:${campaign.id}:${crypto.randomUUID()}`;
  const [run]=await db.insert(agentRuns).values({userId:account.userId,campaignId:campaign.id,kind:"campaign_orchestrator",objective:"Advance the user's campaign toward a qualified interview.",status:"running",threadId,input:{signalCount:signals.length},startedAt:new Date()}).returning();
  try{
    const graph=createCampaignGraph(getAgentCheckpointer());
    const result=await graph.invoke({objective:run.objective,signals,decision:null},{configurable:{thread_id:threadId}});
    const decision=result.decision;
    if(!decision){throw new Error("Campaign orchestrator returned no decision.");}
    const action=decision.proposedActions[0];
    if(!action){await db.update(agentRuns).set({status:"succeeded",output:decision,completedAt:new Date(),updatedAt:new Date()}).where(eq(agentRuns.id,run.id));return null;}
    const [saved]=await db.insert(agentActions).values({runId:run.id,userId:account.userId,specialist:action.specialist,title:action.title,reason:action.reason,evidenceRefs:action.evidenceRefs,expectedImpact:action.expectedImpact,confidence:Math.round(action.confidence*100),effortMinutes:action.effortMinutes,uncertainties:action.uncertainties,risk:action.risk,status:"proposed",href:action.href,idempotencyKey:`${account.userId}:${action.idempotencyKey}`}).onConflictDoUpdate({target:agentActions.idempotencyKey,set:{reason:action.reason,evidenceRefs:action.evidenceRefs,confidence:Math.round(action.confidence*100),uncertainties:action.uncertainties,status:"proposed",updatedAt:new Date()}}).returning();
    await db.update(agentRuns).set({status:"waiting_for_approval",output:decision,updatedAt:new Date()}).where(eq(agentRuns.id,run.id));
    return actionProjection(saved);
  }catch(error){await db.update(agentRuns).set({status:"failed",lastError:error instanceof Error?error.message:"Unknown agent failure",completedAt:new Date(),updatedAt:new Date()}).where(eq(agentRuns.id,run.id));throw error;}
}

export async function decideAgentAction(id:string,decision:"approved"|"rejected"|"deferred",reason?:string):Promise<TodayAction|null> {
  const db=getDatabase(); const account=await currentAccount(); if(!db||!account) throw new Error("Database persistence is not configured.");
  const deferredUntil=decision==="deferred"?new Date(Date.now()+12*3_600_000):null;
  const [updated]=await db.update(agentActions).set({status:decision,deferredUntil,decisionReason:reason?.trim()||null,updatedAt:new Date()}).where(and(eq(agentActions.id,id),eq(agentActions.userId,account.userId),eq(agentActions.status,"proposed"))).returning();
  if(!updated)return null;
  await db.insert(userFeedback).values({userId:account.userId,entityType:"agent_action",entityId:id,signal:decision,reason:reason?.trim()||null,metadata:{specialist:updated.specialist}});
  return actionProjection(updated);
}

export async function getPlatformStats() {
  const db = getDatabase();
  const account = await requireWorkspaceAccount();
  if (account.identity.role !== "platform_admin") throw new Error("Platform admin access is required.");
  if (!db) throw new Error("DATABASE_URL is required.");
  const [[userTotal], [jobTotal], [activeJobTotal], [applicationTotal], [sourceTotal],[agentTotal],[failedJobs],[usageTotal],[candidateTotal],[matchedCandidateTotal],[gatedCandidateTotal],[observationTotal],[linkedJobTotal]] = await Promise.all([
    db.select({ value:count() }).from(users), db.select({ value:count() }).from(jobs),
    db.select({value:count()}).from(jobs).where(eq(jobs.status,"active")),
    db.select({ value:count() }).from(applications), db.select({ value:count() }).from(jobSources),
    db.select({value:count()}).from(agentRuns),db.select({value:count()}).from(backgroundJobs).where(eq(backgroundJobs.status,"dead_letter")),db.select({value:count()}).from(providerUsage),
    db.select({value:count()}).from(campaignJobCandidates),
    db.select({value:count()}).from(campaignJobCandidates).where(eq(campaignJobCandidates.stage,"matched")),
    db.select({value:count()}).from(campaignJobCandidates).where(eq(campaignJobCandidates.stage,"gated_out")),
    db.select({value:count()}).from(jobObservations),
    db.select({value:sql<number>`count(distinct ${applications.jobId})`}).from(applications),
  ]);
  const usageSince=new Date(Date.now()-30*24*60*60*1000);
  const [settings,sourceRecords,proposalRecords,openReports,databaseSizeRows,usageByProvider]=await Promise.all([
    db.select().from(platformSettings),
    db.select().from(jobSources).orderBy(desc(jobSources.createdAt)),
    db.select().from(sourceProposals).orderBy(desc(sourceProposals.createdAt)),
    db.select().from(opportunityReports).where(or(eq(opportunityReports.status,"open"),eq(opportunityReports.status,"reviewing"))).orderBy(desc(opportunityReports.createdAt)),
    db.execute<{bytes:string}>(sql`select pg_database_size(current_database())::text as bytes`),
    db.select({provider:providerUsage.provider,operations:count(),quantity:sql<number>`coalesce(sum(${providerUsage.quantity}),0)`,costCents:sql<number>`coalesce(sum(${providerUsage.costCents}),0)`}).from(providerUsage).where(gte(providerUsage.occurredAt,usageSince)).groupBy(providerUsage.provider),
  ]);
  return { users:userTotal.value, jobs:jobTotal.value,activeJobs:activeJobTotal.value,applicationLinkedJobs:Number(linkedJobTotal.value),campaignCandidates:candidateTotal.value,matchedCandidates:matchedCandidateTotal.value,gatedCandidates:gatedCandidateTotal.value,observations:observationTotal.value, applications:applicationTotal.value, sources:sourceTotal.value,agentRuns:agentTotal.value,deadLetters:failedJobs.value,usageRecords:usageTotal.value,databaseBytes:Number(databaseSizeRows[0]?.bytes??0),usageByProvider,settings:Object.fromEntries(settings.map(item=>[item.key,item.value===true])),sourceRecords,proposalRecords,openReports };
}

export const reviewedSourceSchema=z.object({kind:z.enum(["greenhouse","lever","ashby"]),name:z.string().trim().min(2).max(120),company:z.string().trim().regex(/^[a-zA-Z0-9_-]{2,80}$/,"Use the ATS board slug, not a URL.")});
function reviewedSourceLocation(value:z.infer<typeof reviewedSourceSchema>){const baseUrl=value.kind==="greenhouse"?`https://boards-api.greenhouse.io/v1/boards/${value.company}`:value.kind==="lever"?`https://api.lever.co/v0/postings/${value.company}`:`https://api.ashbyhq.com/posting-api/job-board/${value.company}`;return {baseUrl,domain:new URL(baseUrl).hostname};}
export async function addReviewedJobSource(input:z.infer<typeof reviewedSourceSchema>){const value=reviewedSourceSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");if(account.identity.role!=="platform_admin")throw new Error("Platform admin access is required.");const {baseUrl,domain}=reviewedSourceLocation(value);if(!matchesBuiltInAtsPolicy(value.kind,baseUrl))throw new Error("Source does not match the built-in ATS activation policy.");const health=await createJobSourceAdapter(value.kind).healthCheck(value.company);if(!health.healthy)throw new Error("Official ATS board did not pass its activation health check.");const [source]=await db.insert(jobSources).values({kind:value.kind,name:value.name,baseUrl,configuration:{company:value.company,targetCoverage:.5,historicalYield:0,consecutiveFailures:0,lastJobCount:health.jobCount},enabled:true,approvalStatus:"approved",accessMethod:"official_api",approvedDomains:[domain],authorizationEvidence:["Versioned built-in official ATS policy"],rateBudget:3,termsReviewedAt:new Date(),lastSucceededAt:health.checkedAt}).onConflictDoUpdate({target:[jobSources.kind,jobSources.baseUrl],set:{name:value.name,enabled:true,approvalStatus:"approved",approvedDomains:[domain],authorizationEvidence:["Versioned built-in official ATS policy"],configuration:{company:value.company,targetCoverage:.5,historicalYield:0,consecutiveFailures:0,lastJobCount:health.jobCount},lastSucceededAt:health.checkedAt}}).returning();const activeCampaigns=await db.select({id:campaigns.id,userId:campaigns.userId}).from(campaigns).where(eq(campaigns.status,"active"));let queuedCampaigns=0;for(const campaign of activeCampaigns){const [existing]=await db.select({id:backgroundJobs.id}).from(backgroundJobs).where(and(eq(backgroundJobs.kind,"discover_campaign"),or(eq(backgroundJobs.status,"queued"),eq(backgroundJobs.status,"running")),sql`${backgroundJobs.payload}->>'campaignId' = ${campaign.id}`)).limit(1);if(existing)continue;await db.insert(backgroundJobs).values({kind:"discover_campaign",payload:{campaignId:campaign.id,userId:campaign.userId,requestBudget:3}});queuedCampaigns++;}await db.insert(auditEvents).values({actorUserId:account.userId,action:"job_source.auto_activated",targetType:"job_source",targetId:source.id,reason:"Matched versioned built-in ATS policy and passed health check",metadata:{kind:value.kind,company:value.company,domain,jobCount:health.jobCount,checkedAt:health.checkedAt.toISOString(),queuedCampaigns}});return {source,queuedCampaigns,active:true as const};}

export const sourceProposalInputSchema=reviewedSourceSchema.extend({authorizationEvidence:z.string().trim().min(8).max(500),rateBudget:z.number().int().min(1).max(20).default(3)});
export async function proposeReviewedJobSource(input:z.infer<typeof sourceProposalInputSchema>){const value=sourceProposalInputSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");if(account.identity.role!=="platform_admin")throw new Error("Platform admin access is required.");const {baseUrl,domain}=reviewedSourceLocation(value);const [proposal]=await db.insert(sourceProposals).values({sourceType:"official_api",name:value.name,baseUrl,domains:[domain],authorizationEvidence:[value.authorizationEvidence],proposedRateBudget:value.rateBudget,configuration:{kind:value.kind,company:value.company},status:"proposed"}).onConflictDoUpdate({target:sourceProposals.baseUrl,set:{name:value.name,domains:[domain],authorizationEvidence:[value.authorizationEvidence],proposedRateBudget:value.rateBudget,configuration:{kind:value.kind,company:value.company},status:"proposed",reviewedBy:null,reviewedAt:null,reviewReason:null,updatedAt:new Date()}}).returning();await db.insert(auditEvents).values({actorUserId:account.userId,action:"source_proposal.created",targetType:"source_proposal",targetId:proposal.id,reason:"Official source submitted for compliance review",metadata:{kind:value.kind,company:value.company,domain}});return proposal;}

const pathSchema=z.string().trim().regex(/^[a-zA-Z0-9_.-]{1,120}$/,"Use a dot-separated JSON field path.");
const selectorSchema=z.string().trim().min(1).max(160);
export const configuredSourceProposalSchema=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("public_api"),name:z.string().trim().min(2).max(120),baseUrl:z.url().refine(value=>new URL(value).protocol==="https:","Use HTTPS."),authorizationEvidence:z.string().trim().min(8).max(500),rateBudget:z.number().int().min(1).max(20).default(3),credentialEnv:z.string().trim().regex(/^[A-Z][A-Z0-9_]{2,80}$/).optional().or(z.literal("")),itemsPath:pathSchema,idPath:pathSchema,titlePath:pathSchema,companyNamePath:pathSchema.optional().or(z.literal("")),locationPath:pathSchema,descriptionPath:pathSchema,urlPath:pathSchema,publishedAtPath:pathSchema.optional().or(z.literal(""))}),
  z.object({kind:z.literal("career_page"),name:z.string().trim().min(2).max(120),baseUrl:z.url().refine(value=>new URL(value).protocol==="https:","Use HTTPS."),authorizationEvidence:z.string().trim().min(8).max(500),rateBudget:z.number().int().min(1).max(20).default(2),itemSelector:selectorSchema,titleSelector:selectorSchema,linkSelector:selectorSchema,locationSelector:selectorSchema,descriptionSelector:selectorSchema,idAttribute:selectorSchema.optional().or(z.literal(""))}),
]);
export async function proposeConfiguredJobSource(input:z.infer<typeof configuredSourceProposalSchema>){const value=configuredSourceProposalSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");if(account.identity.role!=="platform_admin")throw new Error("Platform admin access is required.");const url=new URL(value.baseUrl);if(["localhost","127.0.0.1","::1"].includes(url.hostname))throw new Error("Source must use a public hostname.");const {kind,name,baseUrl,authorizationEvidence,rateBudget,...configuration}=value;const sourceType=kind==="public_api"?"public_feed":"reviewed_html";const [proposal]=await db.insert(sourceProposals).values({sourceType,name,baseUrl,domains:[url.hostname],authorizationEvidence:[authorizationEvidence],proposedRateBudget:rateBudget,configuration:{kind,...configuration},status:"proposed"}).onConflictDoUpdate({target:sourceProposals.baseUrl,set:{name,domains:[url.hostname],authorizationEvidence:[authorizationEvidence],proposedRateBudget:rateBudget,configuration:{kind,...configuration},status:"proposed",reviewedBy:null,reviewedAt:null,reviewReason:null,updatedAt:new Date()}}).returning();await db.insert(auditEvents).values({actorUserId:account.userId,action:"source_proposal.created",targetType:"source_proposal",targetId:proposal.id,reason:"Configured source submitted for compliance review",metadata:{kind,domain:url.hostname}});return proposal;}

export const sourceProposalDecisionSchema=z.object({proposalId:z.string().uuid(),decision:z.enum(["approved","rejected"]),reason:z.string().trim().min(4).max(500)});
export async function reviewSourceProposal(input:z.infer<typeof sourceProposalDecisionSchema>){const value=sourceProposalDecisionSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");if(account.identity.role!=="platform_admin")throw new Error("Platform admin access is required.");const [proposal]=await db.select().from(sourceProposals).where(and(eq(sourceProposals.id,value.proposalId),eq(sourceProposals.status,"proposed"))).limit(1);if(!proposal)throw new Error("Pending source proposal not found.");let sourceId:string|null=null;let queuedCampaigns=0;if(value.decision==="approved"){const config=proposal.configuration as {kind?:unknown;company?:unknown};if(["greenhouse","lever","ashby"].includes(String(config.kind))){const activation=await addReviewedJobSource(reviewedSourceSchema.parse({kind:config.kind,company:config.company,name:proposal.name}));sourceId=activation.source.id;queuedCampaigns=activation.queuedCampaigns;}else{const kind=z.enum(["career_page","public_api"]).parse(config.kind);const [source]=await db.insert(jobSources).values({kind,name:proposal.name,baseUrl:proposal.baseUrl,configuration:{...config,targetCoverage:.5,historicalYield:0,consecutiveFailures:0},enabled:true,approvalStatus:"approved",accessMethod:proposal.sourceType,approvedDomains:proposal.domains,authorizationEvidence:proposal.authorizationEvidence,rateBudget:proposal.proposedRateBudget,termsReviewedAt:new Date()}).onConflictDoUpdate({target:[jobSources.kind,jobSources.baseUrl],set:{name:proposal.name,configuration:{...config,targetCoverage:.5,historicalYield:0,consecutiveFailures:0},enabled:true,approvalStatus:"approved",accessMethod:proposal.sourceType,approvedDomains:proposal.domains,authorizationEvidence:proposal.authorizationEvidence,rateBudget:proposal.proposedRateBudget,termsReviewedAt:new Date()}}).returning();sourceId=source.id;const activeCampaigns=await db.select({id:campaigns.id,userId:campaigns.userId}).from(campaigns).where(eq(campaigns.status,"active"));for(const campaign of activeCampaigns){await db.insert(backgroundJobs).values({kind:"discover_campaign",payload:{campaignId:campaign.id,userId:campaign.userId,requestBudget:3}});queuedCampaigns++;}}}await db.update(sourceProposals).set({status:value.decision,reviewedBy:account.userId,reviewedAt:new Date(),reviewReason:value.reason,updatedAt:new Date()}).where(eq(sourceProposals.id,proposal.id));await db.insert(auditEvents).values({actorUserId:account.userId,action:`source_proposal.${value.decision}`,targetType:"source_proposal",targetId:proposal.id,reason:value.reason,metadata:{sourceId}});return {proposalId:proposal.id,status:value.decision,queuedCampaigns};}

export const opportunityReportInputSchema=z.object({kind:z.enum(["incorrect_status","broken_application_path","suspicious_listing","company_information","other"]),detail:z.string().trim().max(1_000).optional()});
export async function reportOpportunity(jobId:string,input:z.infer<typeof opportunityReportInputSchema>){const value=opportunityReportInputSchema.parse(input);const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [job]=await db.select({id:jobs.id,title:jobs.title,company:jobs.company}).from(jobs).where(eq(jobs.id,jobId)).limit(1);if(!job)throw new Error("Opportunity not found.");const [report]=await db.insert(opportunityReports).values({userId:account.userId,jobId,kind:value.kind,detail:value.detail||null}).returning();await db.insert(backgroundJobs).values({kind:"verify_job",payload:{jobId,userId:account.userId,reason:"candidate_report"},maxAttempts:3});await db.insert(notifications).values({userId:account.userId,kind:"info",title:"Opportunity review requested",body:`We will recheck ${job.title} at ${job.company} against its available sources.`,dedupeKey:`opportunity-report:${report.id}`});return report;}

export async function requestOpportunityRecheck(jobId:string){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [job]=await db.select({id:jobs.id}).from(jobs).where(eq(jobs.id,jobId)).limit(1);if(!job)throw new Error("Opportunity not found.");const [existing]=await db.select({id:backgroundJobs.id}).from(backgroundJobs).where(and(eq(backgroundJobs.kind,"verify_job"),or(eq(backgroundJobs.status,"queued"),eq(backgroundJobs.status,"running")),sql`${backgroundJobs.payload}->>'jobId'=${jobId}`)).limit(1);if(existing)return {queued:false};await db.insert(backgroundJobs).values({kind:"verify_job",payload:{jobId,userId:account.userId,reason:"candidate_recheck"},maxAttempts:3});return {queued:true};}

export async function enqueueCampaignDiscovery(){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [campaign]=await db.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).limit(1);if(!campaign)throw new Error("Set a target role before starting opportunity discovery.");const [[sourceCount],broadIngestionRows]=await Promise.all([db.select({value:count()}).from(jobSources).where(and(eq(jobSources.enabled,true),eq(jobSources.approvalStatus,"approved"))),db.select().from(platformSettings).where(eq(platformSettings.key,"broad_ingestion")).limit(1)]);if(sourceCount.value===0){await notifyPlatformAdminsDiscoveryUnavailable(db);throw new Error("Automatic discovery is temporarily unavailable. Analyze a job URL instead.");}if(broadIngestionRows[0]?.value===false)throw new Error("Automatic discovery is temporarily unavailable. Analyze a job URL instead.");const [existing]=await db.select().from(backgroundJobs).where(and(eq(backgroundJobs.kind,"discover_campaign"),or(eq(backgroundJobs.status,"queued"),eq(backgroundJobs.status,"running")),sql`${backgroundJobs.payload}->>'userId' = ${account.userId}`)).limit(1);if(existing)return existing;const [job]=await db.insert(backgroundJobs).values({kind:"discover_campaign",payload:{campaignId:campaign.id,userId:account.userId,requestBudget:3}}).returning();return job;}

export async function retryFailedDiscoveryJobs(){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");if(account.identity.role!=="platform_admin")throw new Error("Platform admin access is required.");const [{value:sourceCount}]=await db.select({value:count()}).from(jobSources).where(and(eq(jobSources.enabled,true),eq(jobSources.approvalStatus,"approved")));if(sourceCount===0)throw new Error("Cannot retry: zero approved job sources.");const retried=await db.update(backgroundJobs).set({status:"queued",attempts:0,lastError:null,lockedAt:null,runAfter:new Date(),updatedAt:new Date()}).where(and(eq(backgroundJobs.kind,"discover_campaign"),eq(backgroundJobs.status,"dead_letter"))).returning({id:backgroundJobs.id});await db.insert(auditEvents).values({actorUserId:account.userId,action:"discovery.retry_failed",targetType:"background_job",reason:"Platform admin retry",metadata:{retried:retried.length}});return {retried:retried.length};}

export async function listNotifications(){const db=getDatabase();const account=await requireWorkspaceAccount();if(!db)throw new Error("DATABASE_URL is required.");return db.select().from(notifications).where(eq(notifications.userId,account.userId)).orderBy(desc(notifications.createdAt)).limit(100);}

export async function markNotificationRead(id:string){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [updated]=await db.update(notifications).set({readAt:new Date()}).where(and(eq(notifications.id,id),eq(notifications.userId,account.userId))).returning();return updated??null;}

export async function saveJob(jobId: string) {
  const db = getDatabase();
  const account = await currentAccount();
  if (!db || !account?.userId) throw new Error("Database persistence is not configured.");
  const [campaign]=await db.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).limit(1);
  const [application] = await db.insert(applications).values({ userId: account.userId, jobId, campaignId:campaign?.id, stage: "saved" })
    .onConflictDoNothing({ target: [applications.userId, applications.jobId] }).returning();
  return application ?? null;
}

export async function recordJobFeedback(jobId:string,signal:"relevant"|"not_relevant",reason?:string){const db=getDatabase();const account=await currentAccount();if(!db||!account)throw new Error("Database persistence is not configured.");const [job]=await db.select({id:jobs.id,title:jobs.title,company:jobs.company}).from(jobs).where(eq(jobs.id,jobId)).limit(1);if(!job)throw new Error("Job not found.");const [campaign]=await db.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).limit(1);await db.insert(userFeedback).values({userId:account.userId,campaignId:campaign?.id,entityType:"job",entityId:jobId,signal,reason:reason?.trim()||null,metadata:{title:job.title,company:job.company}});if(campaign)await stageJobForCampaign(jobId,campaign.id,account.userId);return {saved:true};}

export async function changeApplicationStage(id: string, stage: ApplicationStage) {
  const db = getDatabase();
  const account = await currentAccount();
  if (!db || !account?.userId) throw new Error("Database persistence is not configured.");
  const [updated] = await db.update(applications).set({ stage, updatedAt: new Date() })
    .where(and(eq(applications.id, id), eq(applications.userId, account.userId))).returning();
  if(updated){
    await db.insert(applicationEvents).values({applicationId:id,actorUserId:account.userId,eventType:"stage_changed",payload:{stage}});
    if((stage==="interviewing"||stage==="offer")&&updated.campaignId){
      await db.insert(campaignOutcomes).values({userId:account.userId,campaignId:updated.campaignId,applicationId:id,kind:stage==="interviewing"?"qualified_interview":"offer"}).onConflictDoNothing();
    }
  }
  return updated ?? null;
}

export async function setPlatformSetting(key: string, value: boolean) {
  const db = getDatabase();
  const account = await currentAccount();
  if (!account || account.identity.role !== "platform_admin") throw new Error("Platform admin access is required.");
  if (!db) throw new Error("Database persistence is not configured.");
  await db.insert(platformSettings).values({ key, value, updatedBy: account.userId })
    .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: account.userId, updatedAt: new Date() } });
}

export interface ManualJobInput {
  url: string;
  company: string;
  title: string;
  location: string;
  description: string;
}

export async function importManualJob(input: ManualJobInput) {
  const db = getDatabase();
  const account = await currentAccount();
  if (!db || !account?.userId) throw new Error("Database persistence is not configured.");
  const [source] = await db.insert(jobSources).values({ kind:"manual", name:"User-submitted jobs", baseUrl:"local://manual" })
    .onConflictDoUpdate({ target:[jobSources.kind, jobSources.baseUrl], set:{ enabled:true } }).returning();
  const fingerprint = createHash("sha256").update(`${input.url}|${input.company}|${input.title}`.toLowerCase()).digest("hex");
  const [job] = await db.insert(jobs).values({
    sourceId:source.id, sourceJobId:fingerprint.slice(0, 20), canonicalUrl:input.url,
    company:input.company, title:input.title, location:input.location,
    workplaceType:/remote/i.test(input.location) ? "Remote" : "Hybrid",
    description:input.description, fingerprint,
  }).onConflictDoUpdate({ target:jobs.fingerprint, set:{ description:input.description, status:"active", updatedAt:new Date() } }).returning();
  const observedAt=new Date();
  await db.insert(jobObservations).values({jobId:job.id,sourceId:source.id,checkType:"candidate_submission",available:true,sourceUrl:input.url,contentHash:fingerprint,metadata:{official:false}});
  const assessment=assessOpportunityTrust({observations:[{available:true,observedAt,sourceUrl:input.url,official:false,stableRequisitionId:false,applicationPathValid:/^https:\/\//i.test(input.url)}],sourceHealthy:true});
  await db.insert(jobTrustAssessments).values({jobId:job.id,status:assessment.status,signals:assessment.signals,uncertainties:assessment.uncertainties,assessedAt:assessment.assessedAt,nextCheckAt:assessment.nextCheckAt,policyVersion:assessment.policyVersion});
  await db.update(jobs).set({trustStatus:assessment.status,lastVerifiedAt:null,nextVerificationAt:assessment.nextCheckAt}).where(eq(jobs.id,job.id));
  await db.insert(backgroundJobs).values({kind:"verify_job",payload:{jobId:job.id,userId:account.userId},maxAttempts:3});
  for(const requirement of extractAtomicRequirements(input.description))await db.insert(jobRequirements).values({jobId:job.id,kind:requirement.kind,requirement:requirement.requirement,required:requirement.required,sourceExcerpt:requirement.sourceExcerpt,fingerprint:requirement.fingerprint}).onConflictDoUpdate({target:[jobRequirements.jobId,jobRequirements.fingerprint],set:{requirement:requirement.requirement,required:requirement.required,sourceExcerpt:requirement.sourceExcerpt}});
  const [campaign]=await db.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).limit(1);
  if(campaign)await stageJobForCampaign(job.id,campaign.id,account.userId);
  const publishedContact=extractPublishedContact(input.description);
  if(publishedContact) await db.insert(recruiterContacts).values({
    userId:account.userId, jobId:job.id, ...publishedContact,
    sourceUrl:input.url, sourceLabel:"Published in job description", confidence:95, verifiedAt:new Date(),
  }).onConflictDoUpdate({ target:[recruiterContacts.userId,recruiterContacts.jobId,recruiterContacts.sourceUrl], set:{...publishedContact,sourceLabel:"Published in job description",confidence:95,verifiedAt:new Date(),updatedAt:new Date()} });
  return job;
}

export async function stageJobForCampaign(jobId:string,campaignId:string,userId:string) {
  const db=getDatabase();
  if(!db)throw new Error("Database persistence is not configured.");
  const [row]=await db.select({job:jobs,industry:companies.industry,campaign:campaigns})
    .from(jobs).innerJoin(campaigns,eq(campaigns.id,campaignId)).leftJoin(companies,eq(companies.id,jobs.companyId))
    .where(and(eq(jobs.id,jobId),eq(campaigns.userId,userId),eq(campaigns.status,"active"))).limit(1);
  if(!row)return {eligible:false,retrievalScore:0,hardGateFailures:["Active campaign or opportunity was not found."]};
  const retrieval=retrieveForCampaign({targetRoles:row.campaign.targetRoles,locations:row.campaign.locations,remotePreference:row.campaign.remotePreference,workAuthorization:row.campaign.workAuthorization,excludedIndustries:row.campaign.excludedIndustries},{title:row.job.title,description:row.job.description,location:row.job.location,workplaceType:row.job.workplaceType,industry:row.industry});
  const stage=retrieval.eligible?"eligible":"gated_out";
  await db.insert(campaignJobCandidates).values({campaignId,jobId,stage,retrievalScore:retrieval.retrievalScore,hardGateFailures:retrieval.hardGateFailures,expiresAt:candidateExpiry()})
    .onConflictDoUpdate({target:[campaignJobCandidates.campaignId,campaignJobCandidates.jobId],set:{stage,retrievalScore:retrieval.retrievalScore,hardGateFailures:retrieval.hardGateFailures,lastConsideredAt:new Date(),expiresAt:candidateExpiry()}});
  if(!retrieval.eligible){await db.delete(matches).where(and(eq(matches.userId,userId),eq(matches.jobId,jobId)));return retrieval;}
  await scoreJobForUser(jobId,userId,campaignId,retrieval.hardGateFailures);
  await db.update(campaignJobCandidates).set({stage:"matched",lastConsideredAt:new Date(),expiresAt:candidateExpiry()}).where(and(eq(campaignJobCandidates.campaignId,campaignId),eq(campaignJobCandidates.jobId,jobId)));
  return retrieval;
}

export async function stageJobForActiveCampaigns(jobId:string) {
  const db=getDatabase();
  if(!db)throw new Error("Database persistence is not configured.");
  const active=await db.select({id:campaigns.id,userId:campaigns.userId}).from(campaigns).where(eq(campaigns.status,"active"));
  let matched=0;
  for(const campaign of active){const result=await stageJobForCampaign(jobId,campaign.id,campaign.userId);if(result.eligible)matched++;}
  return {campaignsConsidered:active.length,matched};
}

export async function scoreJobForUser(jobId: string, userId: string, campaignId?:string, retrievalGateFailures:string[]=[]):Promise<void> {
  const db = getDatabase();
  if (!db) throw new Error("Database persistence is not configured.");
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  const profile = (await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1))[0];
  const campaign = campaignId
    ? (await db.select().from(campaigns).where(and(eq(campaigns.id,campaignId),eq(campaigns.userId,userId))).limit(1))[0]
    : (await db.select().from(campaigns).where(and(eq(campaigns.userId,userId),eq(campaigns.status,"active"))).limit(1))[0];
  const evidence = await db.select().from(careerEvidence).where(and(eq(careerEvidence.userId, userId),eq(careerEvidence.verificationStatus,"verified")));
  if (!job) return;
  const requirements=await db.select().from(jobRequirements).where(eq(jobRequirements.jobId,jobId));
  if(requirements.length){
    await db.delete(requirementEvidenceLinks).where(and(eq(requirementEvidenceLinks.userId,userId),inArray(requirementEvidenceLinks.requirementId,requirements.map(item=>item.id))));
    for(const requirement of requirements){
      const ranked=evidence.map(item=>({item,overlap:requirementEvidenceOverlap(requirement.requirement,`${item.title} ${item.detail}`)})).sort((left,right)=>right.overlap-left.overlap);
      const best=ranked[0];const supporting=Boolean(best&&best.overlap>=.2);
      await db.insert(requirementEvidenceLinks).values({userId,requirementId:requirement.id,evidenceId:supporting?best.item.id:null,status:supporting?"supporting":"missing",explanation:supporting?`Verified evidence overlaps ${Math.round(best.overlap*100)}% of the requirement terms.`:"No verified evidence currently supports this requirement.",confidence:Math.round((best?.overlap??0)*100)});
    }
  }
  const terms = new Set(`${profile?.headline ?? ""} ${(profile?.targetRoles ?? []).join(" ")} ${evidence.map((item) => `${item.title} ${item.detail}`).join(" ")}`.toLowerCase().match(/[a-z0-9+#.]{3,}/g) ?? []);
  const jobTerms = new Set(`${job.title} ${job.description}`.toLowerCase().match(/[a-z0-9+#.]{3,}/g) ?? []);
  const overlap = [...jobTerms].filter((term) => terms.has(term)).length;
  const supported=requirements.filter(requirement=>evidence.some(item=>requirementEvidenceOverlap(requirement.requirement,`${item.title} ${item.detail}`)>=.2)).length;
  const fit = requirements.length?Math.round(supported/requirements.length*100):Math.min(90,30+overlap*4);
  const hardGateFailures=[...retrievalGateFailures,...evaluateHardGates({workAuthorization:/united states only|us only/i.test(job.description)?{requirement:"us_authorized",candidate:campaign?.workAuthorization??String((profile?.constraints as {workAuthorization?:string}|undefined)?.workAuthorization??"")}:undefined})];
  const feasibility = hardGateFailures.length ? 30 : 82;
  const potential = Math.min(95, fit + 4);
  const preferenceSignals=await db.select().from(userFeedback).where(and(eq(userFeedback.userId,userId),eq(userFeedback.entityType,"job"))).orderBy(desc(userFeedback.createdAt)).limit(100);
  const outcomeSignals=campaign?await db.select({kind:campaignOutcomes.kind,title:jobs.title,company:jobs.company}).from(campaignOutcomes).innerJoin(applications,eq(applications.id,campaignOutcomes.applicationId)).innerJoin(jobs,eq(jobs.id,applications.jobId)).where(and(eq(campaignOutcomes.userId,userId),eq(campaignOutcomes.campaignId,campaign.id))).orderBy(desc(campaignOutcomes.occurredAt)).limit(100):[];
  const titleTerms=new Set(job.title.toLowerCase().match(/[a-z0-9+#.]{4,}/g)??[]);
  const learningAdjustment=preferenceSignals.reduce((total,item)=>{const metadata=item.metadata as {title?:string;company?:string};const related=metadata.company?.toLowerCase()===job.company.toLowerCase()||(metadata.title?.toLowerCase().match(/[a-z0-9+#.]{4,}/g)??[]).some(term=>titleTerms.has(term));return related?total+(item.signal==="relevant"?4:item.signal==="not_relevant"?-6:0):total;},0);
  const outcomeAdjustment=outcomeSignals.reduce((total,item)=>{const related=item.company.toLowerCase()===job.company.toLowerCase()||(item.title.toLowerCase().match(/[a-z0-9+#.]{4,}/g)??[]).some(term=>titleTerms.has(term));if(!related)return total;return total+(item.kind==="offer"?8:item.kind==="qualified_interview"?6:0);},0);
  const targetRoles=campaign?.targetRoles.length?campaign.targetRoles:(profile?.targetRoles??[]);
  const preference=Math.max(20,Math.min(100,(targetRoles.some(role=>job.title.toLowerCase().includes(role.toLowerCase()))?90:55)+learningAdjustment+outcomeAdjustment));
  const reachability=(await db.select({id:recruiterContacts.id}).from(recruiterContacts).where(and(eq(recruiterContacts.userId,userId),eq(recruiterContacts.jobId,jobId))).limit(1)).length?90:25;
  const effort = feasibility < 50 ? "High" : overlap >= 8 ? "Low" : "Medium";
  const trustPenalty=job.trustStatus==="uncertain"?8:job.trustStatus==="closed"?100:0;
  const score = calculateMatchScore({evidenceFit:fit,feasibility,preference,growth:potential,recruiterReachability:reachability,effortPenalty:effort==="High"?8:effort==="Medium"?3:0,uncertaintyPenalty:(evidence.filter(item=>item.verificationStatus!=="verified").length?4:0)+trustPenalty});
  const recommendation=trustRecommendationCap(job.trustStatus,recommendationFor(score,feasibility,hardGateFailures));
  const reasons=[requirements.length?`${supported} of ${requirements.length} extracted requirements have supporting verified evidence`:`${overlap} role terms overlap with verified career evidence`,hardGateFailures[0]??"No blocking hard constraint was detected",`Opportunity trust is ${job.trustStatus.replaceAll("_"," ")}; trust and candidate fit are evaluated separately.`,learningAdjustment?`Preference score adjusted ${learningAdjustment>0?"up":"down"} from your prior opportunity feedback`:`No related personal preference feedback yet`,outcomeAdjustment?`Similar prior applications produced interview or offer outcomes; preference increased by ${outcomeAdjustment} points.`:"No related interview outcome has calibrated this recommendation yet.",`${MATCH_MODEL_VERSION} · evidence ${fit} · feasibility ${feasibility} · preference ${preference} · growth ${potential} · reachability ${reachability}`];
  await db.insert(matches).values({ userId, jobId, score, fit, reality:feasibility, potential, effort, recommendation, reasons:[
    ...reasons,
  ] }).onConflictDoUpdate({ target:[matches.userId, matches.jobId], set:{ score, fit, reality:feasibility, potential, effort, recommendation, reasons, createdAt:new Date() } });
  await db.insert(recommendationVersions).values({userId,campaignId:campaign?.id??null,jobId,modelVersion:MATCH_MODEL_VERSION,factors:{evidenceFit:fit,feasibility,preference,growth:potential,recruiterReachability:reachability,trust:job.trustStatus==="confirmed_active"?100:job.trustStatus==="likely_active"?75:job.trustStatus==="uncertain"?35:0},score,hardGateFailures,explanation:{reasons,trustStatus:job.trustStatus}});
}

export async function refreshUserMatches() {
  const db = getDatabase();
  const account = await currentAccount();
  if (!db || !account?.userId) throw new Error("Database persistence is not configured.");
  const [campaign]=await db.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.userId,account.userId),eq(campaigns.status,"active"))).limit(1);
  if(!campaign)return 0;
  const activeJobs = await db.select({ id:jobs.id }).from(jobs).where(eq(jobs.status, "active"));
  for (const job of activeJobs) await stageJobForCampaign(job.id,campaign.id,account.userId);
  return activeJobs.length;
}

export interface RecruiterContactInput {
  name: string;
  role: string;
  email?: string;
  profileUrl?: string;
  sourceUrl: string;
  sourceLabel: string;
}

export async function addRecruiterContact(jobId: string, input: RecruiterContactInput): Promise<RecruiterContact> {
  const db = getDatabase();
  const account = await currentAccount();
  if (!db || !account?.userId) throw new Error("Database persistence is not configured.");
  const [job] = await db.select({id:jobs.id}).from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) throw new Error("Job not found.");
  const confidence = input.email ? 90 : input.profileUrl ? 80 : 60;
  const [contact] = await db.insert(recruiterContacts).values({
    userId:account.userId, jobId, name:input.name, role:input.role,
    email:input.email || null, profileUrl:input.profileUrl || null,
    sourceUrl:input.sourceUrl, sourceLabel:input.sourceLabel,
    confidence, verifiedAt:new Date(),
  }).onConflictDoUpdate({
    target:[recruiterContacts.userId,recruiterContacts.jobId,recruiterContacts.sourceUrl],
    set:{ name:input.name, role:input.role, email:input.email || null, profileUrl:input.profileUrl || null, sourceLabel:input.sourceLabel, confidence, verifiedAt:new Date(), updatedAt:new Date() },
  }).returning();
  return {
    id:contact.id, name:contact.name, role:contact.role,
    email:contact.email ?? undefined, profileUrl:contact.profileUrl ?? undefined,
    sourceUrl:contact.sourceUrl, sourceLabel:contact.sourceLabel,
    confidence:contact.confidence, verifiedAt:contact.verifiedAt?.toISOString(),
  };
}
