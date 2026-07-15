import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { load } from "cheerio";
import { z } from "zod";

export type ExecutableSourceKind = "greenhouse" | "lever" | "ashby" | "career_page" | "public_api";

export const BUILT_IN_ATS_POLICIES = Object.freeze({
  greenhouse:{hostname:"boards-api.greenhouse.io",path:/^\/v1\/boards\/[a-zA-Z0-9_-]+\/?$/},
  lever:{hostname:"api.lever.co",path:/^\/v0\/postings\/[a-zA-Z0-9_-]+\/?$/},
  ashby:{hostname:"api.ashbyhq.com",path:/^\/posting-api\/job-board\/[a-zA-Z0-9_-]+\/?$/},
} satisfies Record<"greenhouse"|"lever"|"ashby",{hostname:string;path:RegExp}>);

export function matchesBuiltInAtsPolicy(kind:keyof typeof BUILT_IN_ATS_POLICIES,rawUrl:string) {
  const url=new URL(rawUrl);const policy=BUILT_IN_ATS_POLICIES[kind];
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.hostname===policy.hostname&&policy.path.test(url.pathname);
}

export interface NormalizedJob {
  sourceJobId: string;
  canonicalUrl: string;
  company: string;
  title: string;
  location: string;
  description: string;
  workplaceType?: string;
  publishedAt?: Date;
  fingerprint: string;
}

export interface JobSourceAdapter {
  readonly kind: Extract<ExecutableSourceKind,"greenhouse"|"lever"|"ashby">;
  fetch(company: string): Promise<NormalizedJob[]>;
  ingest(company: string): Promise<NormalizedJob[]>;
  healthCheck(company: string): Promise<{healthy:boolean;checkedAt:Date;jobCount:number}>;
  verify(job: Pick<NormalizedJob,"sourceJobId"|"canonicalUrl">, snapshot:NormalizedJob[]): Promise<{available:boolean;applicationPathValid:boolean;stableRequisitionId:boolean}>;
}

export interface DiscoveryCandidate {sourceId:string;company:string;kind:ExecutableSourceKind;targetCoverage:number;freshnessHours:number;historicalYield:number;consecutiveFailures:number;estimatedRequests:number;expiresSoonCount:number;}

export function discoveryPriority(candidate:DiscoveryCandidate) {
  const coverage=Math.max(0,Math.min(1,candidate.targetCoverage))*40;
  const freshness=Math.max(0,30-Math.min(30,candidate.freshnessHours/8));
  const yieldScore=Math.max(0,Math.min(1,candidate.historicalYield))*20;
  const expiry=Math.min(10,candidate.expiresSoonCount*2);
  const failurePenalty=Math.min(60,candidate.consecutiveFailures*15);
  const requestPenalty=Math.max(0,candidate.estimatedRequests-1)*4;
  return Math.round(coverage+freshness+yieldScore+expiry-failurePenalty-requestPenalty);
}

export function planDiscoveryFrontier(candidates:DiscoveryCandidate[],requestBudget:number) {
  let remaining=Math.max(0,requestBudget);const selected:DiscoveryCandidate[]=[];
  for(const candidate of [...candidates].sort((left,right)=>discoveryPriority(right)-discoveryPriority(left))){
    if(candidate.estimatedRequests>remaining||candidate.consecutiveFailures>=4)continue;
    selected.push(candidate);remaining-=candidate.estimatedRequests;
  }
  return {selected,remaining};
}

function plainText(value: string) {
  return value.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function normalized(input: Omit<NormalizedJob, "fingerprint">): NormalizedJob {
  return {
    ...input,
    fingerprint: createHash("sha256")
      .update(`${input.company}|${input.title}|${input.location}|${input.canonicalUrl}`.toLowerCase())
      .digest("hex"),
  };
}

export class GreenhouseAdapter implements JobSourceAdapter {
  readonly kind = "greenhouse" as const;
  async fetch(company: string) {
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(company)}/jobs?content=true`);
    if (!response.ok) throw new Error(`Greenhouse returned ${response.status}.`);
    const data = z.object({ jobs: z.array(z.object({
      id: z.number(), title: z.string(), absolute_url: z.string(), content: z.string(),
      location: z.object({ name: z.string() }), updated_at: z.string().optional(),
    })) }).parse(await response.json());
    return data.jobs.map((job) => normalized({
      sourceJobId: String(job.id), canonicalUrl: job.absolute_url, company, title: job.title,
      location: job.location.name, description: plainText(job.content),
      publishedAt: job.updated_at ? new Date(job.updated_at) : undefined,
    }));
  }
  ingest(company:string){return this.fetch(company);}
  async healthCheck(company:string){const jobs=await this.fetch(company);return {healthy:true,checkedAt:new Date(),jobCount:jobs.length};}
  async verify(job:Pick<NormalizedJob,"sourceJobId"|"canonicalUrl">,snapshot:NormalizedJob[]){return verifyFromSnapshot(job,snapshot);}
}

export class LeverAdapter implements JobSourceAdapter {
  readonly kind = "lever" as const;
  async fetch(company: string) {
    const response = await fetch(`https://api.lever.co/v0/postings/${encodeURIComponent(company)}?mode=json`);
    if (!response.ok) throw new Error(`Lever returned ${response.status}.`);
    const data = z.array(z.object({
      id: z.string(), text: z.string(), hostedUrl: z.string(), descriptionPlain: z.string(),
      categories: z.object({ location: z.string().optional(), workplaceType: z.string().optional() }),
      createdAt: z.number().optional(),
    })).parse(await response.json());
    return data.map((job) => normalized({
      sourceJobId: job.id, canonicalUrl: job.hostedUrl, company, title: job.text,
      location: job.categories.location ?? "Not specified", description: job.descriptionPlain,
      workplaceType: job.categories.workplaceType,
      publishedAt: job.createdAt ? new Date(job.createdAt) : undefined,
    }));
  }
  ingest(company:string){return this.fetch(company);}
  async healthCheck(company:string){const jobs=await this.fetch(company);return {healthy:true,checkedAt:new Date(),jobCount:jobs.length};}
  async verify(job:Pick<NormalizedJob,"sourceJobId"|"canonicalUrl">,snapshot:NormalizedJob[]){return verifyFromSnapshot(job,snapshot);}
}

export class AshbyAdapter implements JobSourceAdapter {
  readonly kind = "ashby" as const;
  async fetch(company: string) {
    const response = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(company)}?includeCompensation=true`);
    if (!response.ok) throw new Error(`Ashby returned ${response.status}.`);
    const data = z.object({ jobs: z.array(z.object({
      id: z.string(), title: z.string(), jobUrl: z.string(), location: z.string(),
      descriptionPlain: z.string(), isRemote: z.boolean().optional(), publishedAt: z.string().optional(),
    })) }).parse(await response.json());
    return data.jobs.map((job) => normalized({
      sourceJobId: job.id, canonicalUrl: job.jobUrl, company, title: job.title,
      location: job.location, description: job.descriptionPlain,
      workplaceType: job.isRemote ? "Remote" : undefined,
      publishedAt: job.publishedAt ? new Date(job.publishedAt) : undefined,
    }));
  }
  ingest(company:string){return this.fetch(company);}
  async healthCheck(company:string){const jobs=await this.fetch(company);return {healthy:true,checkedAt:new Date(),jobCount:jobs.length};}
  async verify(job:Pick<NormalizedJob,"sourceJobId"|"canonicalUrl">,snapshot:NormalizedJob[]){return verifyFromSnapshot(job,snapshot);}
}

export function verifyFromSnapshot(job:Pick<NormalizedJob,"sourceJobId"|"canonicalUrl">,snapshot:NormalizedJob[]){
  const found=snapshot.find(candidate=>candidate.sourceJobId===job.sourceJobId||candidate.canonicalUrl===job.canonicalUrl);
  return {available:Boolean(found),applicationPathValid:Boolean(found&&/^https:\/\//i.test(found.canonicalUrl)),stableRequisitionId:Boolean(found?.sourceJobId)};
}

export function createJobSourceAdapter(kind: JobSourceAdapter["kind"]): JobSourceAdapter {
  if (kind === "greenhouse") return new GreenhouseAdapter();
  if (kind === "lever") return new LeverAdapter();
  return new AshbyAdapter();
}

function privateAddress(address:string){if(isIP(address)===4){const parts=address.split(".").map(Number);return parts[0]===10||parts[0]===127||(parts[0]===169&&parts[1]===254)||(parts[0]===172&&parts[1]>=16&&parts[1]<=31)||(parts[0]===192&&parts[1]===168);}return address==="::1"||address.startsWith("fc")||address.startsWith("fd")||address.startsWith("fe80");}

export async function validatePublicSourceUrl(raw:string){const url=new URL(raw);if(url.protocol!=="https:"||url.username||url.password||url.port)throw new Error("Configured sources must use a standard public HTTPS URL.");const addresses=await lookup(url.hostname,{all:true});if(!addresses.length||addresses.some(item=>privateAddress(item.address)))throw new Error("Configured source resolves to a private address.");return url;}

async function boundedSourceText(url:URL,credentialEnv?:string){const credential=credentialEnv?process.env[credentialEnv]:undefined;if(credentialEnv&&!credential)throw new Error(`Credential environment variable ${credentialEnv} is not configured.`);const response=await fetch(url,{redirect:"error",headers:{"user-agent":"CareerOpportunityScout/1.0",accept:"application/json,text/html;q=0.9",...(credential?{authorization:`Bearer ${credential}`}:{})}});if(!response.ok)throw new Error(`Configured source returned ${response.status}.`);const announced=Number(response.headers.get("content-length")??0);if(announced>2_000_000)throw new Error("Configured source response exceeds the 2 MB limit.");const text=await response.text();if(text.length>2_000_000)throw new Error("Configured source response exceeds the 2 MB limit.");return text;}

function valueAt(input:unknown,path:string){return path.split(".").filter(Boolean).reduce<unknown>((value,key)=>{if(Array.isArray(value)&&/^\d+$/.test(key))return value[Number(key)];if(value&&typeof value==="object")return (value as Record<string,unknown>)[key];return undefined;},input);}
function requiredString(input:unknown,path:string,label:string){const value=valueAt(input,path);if(typeof value!=="string"&&typeof value!=="number")throw new Error(`Public API item is missing ${label} at ${path}.`);return String(value).trim();}

export async function fetchConfiguredJobs(input:{kind:"career_page"|"public_api";name:string;baseUrl:string;configuration:Record<string,unknown>}):Promise<NormalizedJob[]>{
  const baseUrl=await validatePublicSourceUrl(input.baseUrl);const credentialEnv=typeof input.configuration.credentialEnv==="string"?input.configuration.credentialEnv:undefined;const text=await boundedSourceText(baseUrl,credentialEnv);
  if(input.kind==="public_api"){
    return parsePublicApiJobs(input.name,baseUrl,input.configuration,JSON.parse(text) as unknown);
  }
  return parseCareerPageJobs(input.name,baseUrl,input.configuration,text);
}

export function parsePublicApiJobs(name:string,baseUrl:URL,configuration:Record<string,unknown>,parsed:unknown){const items=valueAt(parsed,String(configuration.itemsPath??""));if(!Array.isArray(items))throw new Error("Configured items path did not resolve to an array.");return items.slice(0,200).map(item=>{const rawUrl=requiredString(item,String(configuration.urlPath),"job URL");const canonicalUrl=new URL(rawUrl,baseUrl);if(canonicalUrl.protocol!=="https:")throw new Error("Public API returned a non-HTTPS job URL.");return normalized({sourceJobId:requiredString(item,String(configuration.idPath),"job ID"),canonicalUrl:canonicalUrl.toString(),company:String(configuration.companyNamePath?requiredString(item,String(configuration.companyNamePath),"company"):name),title:requiredString(item,String(configuration.titlePath),"title"),location:requiredString(item,String(configuration.locationPath),"location"),description:requiredString(item,String(configuration.descriptionPath),"description"),publishedAt:configuration.publishedAtPath?new Date(requiredString(item,String(configuration.publishedAtPath),"published date")):undefined});});}

export function parseCareerPageJobs(name:string,baseUrl:URL,configuration:Record<string,unknown>,html:string){const selectors=configuration as Record<string,string>;const $=load(html);const nodes=$(selectors.itemSelector).toArray().slice(0,200);if(!nodes.length)throw new Error("Reviewed career-page selector returned no jobs.");return nodes.map((element,index)=>{const item=$(element);const anchor=item.find(selectors.linkSelector);const rawUrl=anchor.attr("href");if(!rawUrl)throw new Error("Career-page link selector did not produce a URL.");const canonicalUrl=new URL(rawUrl,baseUrl);if(canonicalUrl.hostname!==baseUrl.hostname||canonicalUrl.protocol!=="https:")throw new Error("Career-page job link left the approved domain.");const title=item.find(selectors.titleSelector).first().text().trim();if(!title)throw new Error("Career-page title selector returned an empty title.");const location=item.find(selectors.locationSelector).first().text().trim()||"Not specified";const description=item.find(selectors.descriptionSelector).first().text().trim()||title;const sourceJobId=item.attr(selectors.idAttribute||"data-job-id")||canonicalUrl.pathname||String(index);return normalized({sourceJobId,canonicalUrl:canonicalUrl.toString(),company:name,title,location,description});});}
