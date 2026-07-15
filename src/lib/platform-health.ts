import { getRuntimeConfig, type RuntimeConfig } from "@/lib/config";

export type ResourceTone="healthy"|"neutral"|"warning"|"critical";
export type PlatformResourceStatus={name:string;state:string;detail:string;tone:ResourceTone};
export type ProviderUsageSummary={provider:string;operations:number;quantity:number;costCents:number};

export function formatBytes(bytes:number) {
  if (!Number.isFinite(bytes)||bytes<=0) return "0 B";
  const units=["B","KB","MB","GB","TB"];
  const index=Math.min(Math.floor(Math.log(bytes)/Math.log(1024)),units.length-1);
  const value=bytes/1024**index;
  return `${value>=10||index===0?value.toFixed(0):value.toFixed(1)} ${units[index]}`;
}

function usageDetail(provider:string,usage:ProviderUsageSummary[]) {
  const item=usage.find(row=>row.provider===provider);
  if (!item) return "No metered operations recorded in the last 30 days";
  const cost=(item.costCents/100).toLocaleString("en",{style:"currency",currency:"USD"});
  return `${item.operations} operations · ${item.quantity} units · ${cost} recorded cost in 30 days`;
}

async function ollamaStatus(config:RuntimeConfig,usage:ProviderUsageSummary[],fetcher:typeof fetch):Promise<PlatformResourceStatus> {
  const response=await fetcher(`${config.OLLAMA_BASE_URL}/api/tags`,{signal:AbortSignal.timeout(2500)}).catch(()=>null);
  if (!response?.ok) return {name:"Configured AI provider",state:"Offline",detail:`Ollama did not respond at ${config.OLLAMA_BASE_URL}`,tone:"critical"};
  const payload=await response.json().catch(()=>({})) as {models?:Array<{name?:string;model?:string}>};
  const installed=(payload.models??[]).some(model=>[model.name,model.model].some(name=>name===config.OLLAMA_MODEL||name?.startsWith(`${config.OLLAMA_MODEL}:`)));
  return installed
    ? {name:"Configured AI provider",state:"Ready",detail:`Ollama ${config.OLLAMA_MODEL} · ${usageDetail("ollama",usage)}`,tone:"healthy"}
    : {name:"Configured AI provider",state:"Model missing",detail:`Ollama is online, but ${config.OLLAMA_MODEL} is not installed`,tone:"warning"};
}

export async function getPlatformResourceStatuses(input:{databaseBytes:number;usage:ProviderUsageSummary[];config?:RuntimeConfig;fetcher?:typeof fetch}):Promise<PlatformResourceStatus[]> {
  const config=input.config??getRuntimeConfig();
  const ai=config.AI_PROVIDER==="ollama"
    ? await ollamaStatus(config,input.usage,input.fetcher??fetch)
    : config.AI_PROVIDER==="openai"&&config.MONTHLY_AI_BUDGET_CENTS===0
      ? {name:"Configured AI provider",state:"Budget locked",detail:"OpenAI calls are blocked by the $0 monthly AI budget",tone:"neutral"} as const
      : {name:"Configured AI provider",state:"Configured",detail:`${config.AI_PROVIDER} · ${usageDetail(config.AI_PROVIDER,input.usage)}`,tone:"healthy"} as const;
  const notifications:PlatformResourceStatus=config.NOTIFICATION_PROVIDER==="resend"
    ? config.RESEND_API_KEY&&config.RESEND_FROM
      ? {name:"Email delivery",state:"Configured",detail:`Resend · ${usageDetail("resend",input.usage)}`,tone:"healthy"}
      : {name:"Email delivery",state:"Needs configuration",detail:"Resend requires both RESEND_API_KEY and RESEND_FROM",tone:"warning"}
    : {name:"Email delivery",state:"Not enabled",detail:"In-app notifications are active; external email consumes no quota",tone:"neutral"};
  return [
    {name:"Application runtime",state:"Healthy",detail:`${config.DEPLOYMENT_TARGET} runtime is serving this request`,tone:"healthy"},
    {name:"PostgreSQL",state:"Connected",detail:`${formatBytes(input.databaseBytes)} used by the current database`,tone:"healthy"},
    ai,
    notifications,
  ];
}
