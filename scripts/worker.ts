import postgres from "postgres";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import { createJobSourceAdapter, fetchConfiguredJobs, planDiscoveryFrontier, verifyFromSnapshot, type DiscoveryCandidate, type ExecutableSourceKind } from "../src/lib/job-sources";
import { extractAtomicRequirements } from "../src/lib/job-intelligence";
import { assessOpportunityTrust, type OpportunityTrustStatus, type TrustObservation } from "../src/lib/opportunity-trust";
import { stageJobForActiveCampaigns } from "../src/lib/repository";

const url = process.env.DATABASE_URL ?? "postgres://northstar:northstar@127.0.0.1:1151/northstar";
const sql = postgres(url, { max: 2 });
const pollMilliseconds = 2_000;

async function claimJob() {
  const rows = await sql.begin(async (tx) => tx<{
    id: string; kind: string; payload: Record<string, unknown>; attempts: number; max_attempts: number;
  }[]>`with candidate as (
      select id from background_jobs
      where status = 'queued' and run_after <= now()
      order by run_after asc for update skip locked limit 1
    )
    update background_jobs set status = 'running', locked_at = now(), attempts = attempts + 1, updated_at = now()
    where id in (select id from candidate)
    returning id, kind, payload, attempts, max_attempts`);
  return rows[0];
}

async function ingest(payload: Record<string, unknown>) {
  const sourceId = String(payload.sourceId ?? "");
  const kind = String(payload.kind ?? "");
  const company = String(payload.company ?? "");
  if (!sourceId || !company || !["greenhouse", "lever", "ashby", "career_page", "public_api"].includes(kind)) {
    throw new Error("ingest_source requires sourceId, company, and a supported source kind.");
  }
  const [source]=await sql<{approval_status:string;enabled:boolean;name:string;base_url:string;configuration:Record<string,unknown>}[]>`select approval_status,enabled,name,base_url,configuration from job_sources where id=${sourceId}`;
  if(!source?.enabled||source.approval_status!=="approved")throw new Error("Source is not approved and enabled.");
  const adapter=["greenhouse","lever","ashby"].includes(kind)?createJobSourceAdapter(kind as "greenhouse"|"lever"|"ashby"):null;
  const snapshot = adapter?await adapter.ingest(company):await fetchConfiguredJobs({kind:kind as "career_page"|"public_api",name:source.name,baseUrl:source.base_url,configuration:source.configuration});
  const previous=await sql<{id:string;source_job_id:string|null;canonical_url:string;trust_status:OpportunityTrustStatus}[]>`select id,source_job_id,canonical_url,trust_status from jobs where source_id=${sourceId} and status='active'`;
  const observedIds=new Set<string>();
  for (const job of snapshot) {
    const [companyRow]=await sql<{id:string}[]>`insert into companies (name) values (${job.company}) on conflict ((lower(name))) do update set updated_at=now() returning id`;
    const rows=await sql<{id:string}[]>`insert into jobs (source_id, source_job_id, canonical_url, company, title, location, workplace_type, description, fingerprint, published_at)
      values (${sourceId}, ${job.sourceJobId}, ${job.canonicalUrl}, ${job.company}, ${job.title}, ${job.location}, ${job.workplaceType ?? null}, ${job.description}, ${job.fingerprint}, ${job.publishedAt ?? null})
      on conflict (fingerprint) do update set source_id=excluded.source_id,source_job_id=excluded.source_job_id,canonical_url=excluded.canonical_url,company=excluded.company,title=excluded.title,location=excluded.location,workplace_type=excluded.workplace_type,description=excluded.description,status='active',last_observed_at=now(),updated_at=now()
      returning id`;
    await sql`update jobs set company_id=${companyRow.id} where id=${rows[0].id}`;
    await sql`insert into company_facts (company_id,kind,value,source_url,publisher,confidence,licensed,expires_at) values (${companyRow.id},'official_hiring_activity',${sql.json({summary:`${job.title} is listed for ${job.location}.`,title:job.title,location:job.location,requisitionId:job.sourceJobId})},${job.canonicalUrl},${`${kind[0].toUpperCase()}${kind.slice(1)} official job board`},95,false,now()+interval '7 days') on conflict (company_id,kind,source_url) do update set value=excluded.value,publisher=excluded.publisher,confidence=excluded.confidence,observed_at=now(),expires_at=excluded.expires_at`;
    observedIds.add(rows[0].id);
    for(const requirement of extractAtomicRequirements(job.description))await sql`insert into job_requirements (job_id,kind,requirement,required,source_excerpt,fingerprint) values (${rows[0].id},${requirement.kind},${requirement.requirement},${requirement.required},${requirement.sourceExcerpt},${requirement.fingerprint}) on conflict (job_id,fingerprint) do update set requirement=excluded.requirement,required=excluded.required,source_excerpt=excluded.source_excerpt`;
    const verified=adapter?await adapter.verify(job,snapshot):verifyFromSnapshot(job,snapshot);const observedAt=new Date();
    await sql`insert into job_observations (job_id,source_id,check_type,available,response_status,source_url,content_hash,metadata) values (${rows[0].id},${sourceId},'official_snapshot',true,200,${job.canonicalUrl},${job.fingerprint},${sql.json({official:true,stableRequisitionId:verified.stableRequisitionId,applicationPathValid:verified.applicationPathValid})})`;
    const assessment=assessOpportunityTrust({observations:[{available:true,observedAt,sourceUrl:job.canonicalUrl,official:true,stableRequisitionId:verified.stableRequisitionId,applicationPathValid:verified.applicationPathValid}],sourceHealthy:true});
    await persistAssessment(rows[0].id,assessment);
    await stageJobForActiveCampaigns(rows[0].id);
  }
  for(const prior of previous.filter(item=>!observedIds.has(item.id))){
    await sql`insert into job_observations (job_id,source_id,check_type,available,response_status,source_url,metadata) values (${prior.id},${sourceId},'official_snapshot',false,404,${prior.canonical_url},${sql.json({official:true})})`;
    const history=await loadTrustObservations(prior.id);
    const assessment=assessOpportunityTrust({observations:history,sourceHealthy:true,previousStatus:prior.trust_status});
    await persistAssessment(prior.id,assessment);
    await stageJobForActiveCampaigns(prior.id);
  }
  const yieldRate=snapshot.length?Math.min(1,snapshot.length/50):0;
  await sql`update job_sources set checkpoint=${new Date().toISOString()},last_succeeded_at=now(),last_failed_at=null,configuration=configuration||${sql.json({historicalYield:yieldRate,consecutiveFailures:0,lastJobCount:snapshot.length})} where id=${sourceId}`;
}

async function loadTrustObservations(jobId:string):Promise<TrustObservation[]>{
  const rows=await sql<{available:boolean;observed_at:Date;source_url:string;response_status:number|null;metadata:Record<string,unknown>}[]>`select available,observed_at,source_url,response_status,metadata from job_observations where job_id=${jobId} order by observed_at desc limit 8`;
  return rows.map(row=>({available:row.available,observedAt:row.observed_at,sourceUrl:row.source_url,responseStatus:row.response_status??undefined,official:row.metadata.official===true,stableRequisitionId:row.metadata.stableRequisitionId===true,applicationPathValid:row.metadata.applicationPathValid===true,explicitClosed:row.metadata.explicitClosed===true}));
}

async function persistAssessment(jobId:string,assessment:ReturnType<typeof assessOpportunityTrust>){
  await sql`insert into job_trust_assessments (job_id,status,signals,uncertainties,assessed_at,next_check_at,policy_version) values (${jobId},${assessment.status}::opportunity_trust_status,${sql.json(JSON.parse(JSON.stringify(assessment.signals)))},${sql.json(JSON.parse(JSON.stringify(assessment.uncertainties)))},${assessment.assessedAt},${assessment.nextCheckAt},${assessment.policyVersion})`;
  await sql`update jobs set trust_status=${assessment.status}::opportunity_trust_status,last_verified_at=${assessment.signals.some(signal=>signal.kind==='official_source')?assessment.assessedAt:null},next_verification_at=${assessment.nextCheckAt},status=${assessment.status==='closed'?'removed':'active'}::job_status,updated_at=now() where id=${jobId}`;
}

function privateAddress(address:string){if(isIP(address)===4){const parts=address.split('.').map(Number);return parts[0]===10||parts[0]===127||(parts[0]===169&&parts[1]===254)||(parts[0]===172&&parts[1]>=16&&parts[1]<=31)||(parts[0]===192&&parts[1]===168);}return address==='::1'||address.startsWith('fc')||address.startsWith('fd')||address.startsWith('fe80');}
async function safePublicUrl(raw:string){const url=new URL(raw);if(url.protocol!=="https:")throw new Error("Only HTTPS opportunity URLs can be verified.");if(url.username||url.password||url.port)throw new Error("Opportunity URL contains unsupported authority data.");const addresses=await lookup(url.hostname,{all:true});if(!addresses.length||addresses.some(item=>privateAddress(item.address)))throw new Error("Opportunity URL resolves to a private address.");return url;}

async function verifyJob(payload:Record<string,unknown>){
  const jobId=String(payload.jobId??"");if(!jobId)throw new Error("verify_job requires jobId.");
  const [job]=await sql<{id:string;canonical_url:string;source_id:string|null;source_job_id:string|null;trust_status:OpportunityTrustStatus}[]>`select id,canonical_url,source_id,source_job_id,trust_status from jobs where id=${jobId}`;if(!job)throw new Error("Job not found.");
  let url=await safePublicUrl(job.canonical_url);let response:Response|undefined;
  for(let redirects=0;redirects<4;redirects++){response=await fetch(url,{method:"GET",redirect:"manual",headers:{"user-agent":"CareerOpportunityVerifier/1.0"}});if(![301,302,303,307,308].includes(response.status))break;const location=response.headers.get("location");if(!location)break;url=await safePublicUrl(new URL(location,url).toString());}
  if(!response)throw new Error("Opportunity URL did not return a response.");
  const hostname=url.hostname.toLowerCase();
  const approvedSources=await sql<{base_url:string;approved_domains:string[]}[]>`select base_url,approved_domains from job_sources where approval_status='approved' and enabled=true`;
  const official=approvedSources.some(source=>source.approved_domains.map(domain=>domain.toLowerCase()).includes(hostname)||new URL(source.base_url).hostname.toLowerCase()===hostname);
  const available=response.ok;
  await sql`insert into job_observations (job_id,source_id,check_type,available,response_status,source_url,metadata) values (${jobId},${job.source_id},'url_verification',${available},${response.status},${url.toString()},${sql.json({official,stableRequisitionId:Boolean(job.source_job_id),applicationPathValid:available,explicitClosed:[404,410].includes(response.status)})})`;
  const assessment=assessOpportunityTrust({observations:await loadTrustObservations(jobId),sourceHealthy:response.status<500,previousStatus:job.trust_status});await persistAssessment(jobId,assessment);
  await stageJobForActiveCampaigns(jobId);
}

async function scheduleDueVerifications(){await sql`insert into background_jobs (kind,status,payload,max_attempts) select 'verify_job','queued',jsonb_build_object('jobId',j.id),3 from jobs j where j.status='active' and j.next_verification_at<=now() and not exists (select 1 from background_jobs b where b.kind='verify_job' and b.status in ('queued','running') and b.payload->>'jobId'=j.id::text) limit 25`;}

async function enforceRetention(){
  const [expiredCandidates]=await sql<{count:number}[]>`with removed as (delete from campaign_job_candidates where expires_at<now() returning 1) select count(*)::int as count from removed`;
  const [oldObservations]=await sql<{count:number}[]>`with ranked as (select id,row_number() over(partition by job_id order by observed_at desc) as position from job_observations where observed_at<now()-interval '30 days'), removed as (delete from job_observations where id in (select id from ranked where position>1) returning 1) select count(*)::int as count from removed`;
  const [expiredFacts]=await sql<{count:number}[]>`with removed as (delete from company_facts where expires_at is not null and expires_at<now() returning 1) select count(*)::int as count from removed`;
  await sql`update jobs set embedding=null where status<>'active' and embedding is not null`;
  const [jobsRemoved]=await sql<{count:number}[]>`with removed as (
    delete from jobs j where j.updated_at<now()-interval '14 days'
      and not exists (select 1 from applications a where a.job_id=j.id)
      and not exists (select 1 from campaign_job_candidates c where c.job_id=j.id and c.expires_at>=now())
    returning 1
  ) select count(*)::int as count from removed`;
  await sql`delete from companies c where not exists (select 1 from jobs j where j.company_id=c.id) and not exists (select 1 from company_facts f where f.company_id=c.id)`;
  console.log("worker.retention.completed",{expiredCandidates:expiredCandidates?.count??0,oldObservations:oldObservations?.count??0,expiredFacts:expiredFacts?.count??0,jobsRemoved:jobsRemoved?.count??0});
}

async function planDiscovery(payload:Record<string,unknown>){
  const campaignId=String(payload.campaignId??"");const requestBudget=Math.max(1,Math.min(20,Number(payload.requestBudget??3)));
  if(!campaignId)throw new Error("discover_campaign requires campaignId.");
  const campaignRows=await sql<{target_roles:string[];locations:string[]}[]>`select target_roles,locations from campaigns where id=${campaignId} and status='active'`;
  if(!campaignRows[0])throw new Error("Active campaign not found.");
  const sources=await sql<{id:string;kind:ExecutableSourceKind;name:string;configuration:Record<string,unknown>;last_succeeded_at:Date|null}[]>`select id,kind,name,configuration,last_succeeded_at from job_sources where enabled=true and approval_status='approved' and kind in ('greenhouse','lever','ashby','career_page','public_api')`;
  const candidates:DiscoveryCandidate[]=sources.map(source=>({sourceId:source.id,company:String(source.configuration.company??source.name),kind:source.kind,targetCoverage:Number(source.configuration.targetCoverage??0.5),freshnessHours:source.last_succeeded_at?Math.max(0,(Date.now()-source.last_succeeded_at.getTime())/3_600_000):720,historicalYield:Number(source.configuration.historicalYield??0),consecutiveFailures:Number(source.configuration.consecutiveFailures??0),estimatedRequests:1,expiresSoonCount:Number(source.configuration.expiresSoonCount??0)}));
  const frontier=planDiscoveryFrontier(candidates,requestBudget);
  for(const candidate of frontier.selected)await sql`insert into background_jobs (kind,status,payload,max_attempts) select 'ingest_source','queued',${sql.json({sourceId:candidate.sourceId,kind:candidate.kind,company:candidate.company,campaignId})},4 where not exists (select 1 from background_jobs where kind='ingest_source' and status in ('queued','running') and payload->>'sourceId'=${candidate.sourceId})`;
  console.log("worker.discovery.planned",{campaignId,selected:frontier.selected.length,remaining:frontier.remaining});
}

async function run(job: Awaited<ReturnType<typeof claimJob>>) {
  if (!job) return;
  try {
    if (job.kind === "ingest_source") await ingest(job.payload);
    else if(job.kind==="discover_campaign")await planDiscovery(job.payload);
    else if(job.kind==="verify_job")await verifyJob(job.payload);
    else throw new Error(`Unknown background job kind: ${job.kind}`);
    await sql`update background_jobs set status = 'succeeded', locked_at = null, updated_at = now() where id = ${job.id}`;
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 2_000) : "Unknown worker error";
    const exhausted = job.attempts >= job.max_attempts;
    await sql`update background_jobs set status = ${exhausted ? "dead_letter" : "queued"}::job_run_status,
      last_error = ${message}, locked_at = null,
      run_after = now() + (${Math.min(60, 2 ** job.attempts)} || ' minutes')::interval, updated_at = now()
      where id = ${job.id}`;
    if(job.kind==="ingest_source"&&job.payload.sourceId)await sql`update job_sources set last_failed_at=now(),configuration=configuration||${sql.json({consecutiveFailures:job.attempts})} where id=${String(job.payload.sourceId)}`;
    console.error("worker.job.failed", { id: job.id, exhausted, message });
  }
}

async function main() {
  console.log("Career Agent worker started.");
  let lastScheduled=0;
  let lastRetention=0;
  while (true) {
    if(Date.now()-lastScheduled>30_000){await scheduleDueVerifications();lastScheduled=Date.now();}
    if(Date.now()-lastRetention>6*60*60*1000){await enforceRetention();lastRetention=Date.now();}
    await run(await claimJob());
    await new Promise((resolve) => setTimeout(resolve, pollMilliseconds));
  }
}

main().catch(async (error) => {
  console.error("worker.fatal", error);
  await sql.end();
  process.exitCode = 1;
});
