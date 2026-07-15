"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, ExternalLink, FileWarning, RefreshCw, ShieldCheck } from "lucide-react";
import type { JobMatch, OpportunityTrustStatus } from "@/lib/types";
import { useToast } from "@/components/toast-provider";

const presentation:Record<OpportunityTrustStatus,{label:string;summary:string;className:string;icon:typeof ShieldCheck}>={
  confirmed_active:{label:"Confirmed active",summary:"Recently verified on an approved official source.",className:"trust-confirmed",icon:ShieldCheck},
  likely_active:{label:"Likely active",summary:"Official evidence exists, but one freshness or identity check remains.",className:"trust-likely",icon:CheckCircle2},
  uncertain:{label:"Needs investigation",summary:"Important authenticity or freshness checks are incomplete.",className:"trust-uncertain",icon:AlertTriangle},
  closed:{label:"Closed",summary:"Available evidence indicates that this listing is no longer active.",className:"trust-closed",icon:FileWarning},
};

function observedLabel(value?:string){if(!value)return "Not yet officially verified";return `Checked ${new Intl.RelativeTimeFormat("en",{numeric:"auto"}).format(-Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/3_600_000)),"hour")}`;}

export function OpportunityTrustPanel({job}:{job:JobMatch}){
  const [working,setWorking]=useState(false);const [reported,setReported]=useState(false);const {notify}=useToast();const item=presentation[job.trust.status];const Icon=item.icon;
  async function recheck(){setWorking(true);const response=await fetch(`/api/jobs/${job.id}/trust`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"recheck"})}).catch(()=>null);setWorking(false);if(!response?.ok)return notify({kind:"error",title:"Recheck not queued",message:"Your existing opportunity data is unchanged."});notify({kind:"success",title:"Verification queued",message:"The trust status will update after the official sources are checked."});}
  async function report(){setWorking(true);const response=await fetch(`/api/jobs/${job.id}/trust`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"report",kind:"incorrect_status",detail:"Candidate requested a review from the opportunity dossier."})}).catch(()=>null);setWorking(false);if(!response?.ok)return notify({kind:"error",title:"Report not saved",message:"Please try again; no other data changed."});setReported(true);notify({kind:"success",title:"Report received",message:"The opportunity was queued for another verification."});}
  return <details className={`trust-panel ${item.className}`}>
    <summary><span className="trust-icon"><Icon/></span><span><strong>{item.label}</strong><small>{item.summary}</small></span><span className="trust-freshness"><Clock3/>{observedLabel(job.trust.lastVerifiedAt)}</span></summary>
    <div className="trust-dossier">
      <section><h3>Why we show this status</h3>{job.trust.signals.length?<ul className="trust-signals">{job.trust.signals.map((signal,index)=><li key={`${signal.kind}-${index}`} data-outcome={signal.outcome}><span>{signal.detail}</span><a href={signal.sourceUrl} target="_blank" rel="noreferrer">View source <ExternalLink/></a><small>{new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"short"}).format(new Date(signal.observedAt))} · {signal.confidence}% confidence</small></li>)}</ul>:<p className="unknown-copy">Official-source evidence is not available yet. The agent will not treat this listing as confirmed.</p>}</section>
      <section><h3>Unknowns and contradictions</h3>{job.trust.uncertainties.length?<ul className="trust-unknowns">{job.trust.uncertainties.map(item=><li key={item}>{item}</li>)}</ul>:<p className="known-copy"><CheckCircle2/>No material contradiction is currently known.</p>}</section>
      <section><h3>Company reality</h3>{job.companyFacts.length?<ul className="company-facts">{job.companyFacts.map((fact,index)=><li key={`${fact.kind}-${index}`}><span>{fact.summary}</span><a href={fact.sourceUrl} target="_blank" rel="noreferrer">{fact.publisher} <ExternalLink/></a><small>Observed {new Intl.DateTimeFormat("en",{dateStyle:"medium"}).format(new Date(fact.observedAt))} · {fact.confidence}% confidence</small></li>)}</ul>:<p className="unknown-copy">Decision-grade company facts have not been collected for this employer yet. Unknown information is never filled with an AI assumption.</p>}</section>
      <div className="trust-actions"><a className="btn btn-secondary" href={job.canonicalUrl} target="_blank" rel="noreferrer">Open official listing <ExternalLink/></a><button className="btn btn-ghost" disabled={working} onClick={recheck}><RefreshCw className={working?"spin":""}/>Request recheck</button><button className="btn btn-ghost" disabled={working||reported} onClick={report}>{reported?"Reported for review":"Report a problem"}</button></div>
    </div>
  </details>;
}
