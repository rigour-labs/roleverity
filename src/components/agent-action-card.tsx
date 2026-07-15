"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BrainCircuit, Check, Clock3, HelpCircle, RotateCcw, X } from "lucide-react";
import type { TodayAction } from "@/lib/types";
import { useToast } from "@/components/toast-provider";

export function AgentActionCard({action}:{action:TodayAction}){
  const router=useRouter();const {notify}=useToast();const [busy,setBusy]=useState(false);const [rejecting,setRejecting]=useState(false);const [reason,setReason]=useState("");const [error,setError]=useState("");
  const supportingEvidence=action.supportingEvidence??[];
  async function decide(decision:"approved"|"rejected"|"deferred"){
    setBusy(true);setError("");const response=await fetch(`/api/agent/actions/${action.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({decision,reason:reason||undefined})}).catch(()=>null);setBusy(false);
    if(!response?.ok){const body=response?await response.json().catch(()=>({})):{};setError(body.error??"Your decision was not saved.");return;}
    if(decision==="approved"){notify({kind:"success",title:"Action approved",message:"Opening the workspace with your evidence preserved."});router.push(action.href);return;}
    notify({kind:"success",title:decision==="deferred"?"Action deferred":"Feedback recorded",message:decision==="deferred"?"The agent will reconsider it in 12 hours.":"The learning agent will use your reason."});router.refresh();
  }
  return <section className="card agent-action"><div className="agent-action-head"><span className="hero-kicker"><BrainCircuit/> Career agent recommendation</span><span className={`impact impact-${action.expectedImpact}`}>{action.expectedImpact} impact</span></div><h2>{action.title}</h2><p>{action.reason}</p><div className="action-facts"><span><Clock3/>{action.effortMinutes} minutes</span><span><Check/>{Math.round(action.confidence*100)}% confidence</span><span><HelpCircle/>{action.uncertainties.length?`${action.uncertainties.length} uncertainty`:"No known uncertainty"}</span></div>
    {supportingEvidence.length>0&&<details className="evidence-disclosure"><summary>Why your agent recommends this ({supportingEvidence.length})</summary><ul>{supportingEvidence.map(item=><li key={item.id}><strong>{item.title}</strong>{item.context&&<small>{item.context}</small>}<span>{item.detail}</span></li>)}</ul></details>}
    {action.uncertainties.length>0&&<div className="uncertainty"><strong>Before you act</strong>{action.uncertainties.map(item=><span key={item}>{item}</span>)}</div>}
    {rejecting&&<div className="decision-reason"><label htmlFor="decision-reason">Why is this not useful?</label><textarea id="decision-reason" value={reason} onChange={event=>setReason(event.target.value)} placeholder="Wrong role, timing, constraint, or recommendation…" maxLength={500}/></div>}
    {error&&<div className="inline-alert" role="alert">{error}</div>}<div className="hero-actions"><button className="btn btn-primary" disabled={busy} onClick={()=>decide("approved")}>Start action <ArrowRight/></button><button className="btn btn-secondary" disabled={busy} onClick={()=>decide("deferred")}><RotateCcw/>Defer 12 hours</button>{rejecting?<button className="btn btn-danger" disabled={busy||!reason.trim()} onClick={()=>decide("rejected")}><X/>Reject with reason</button>:<button className="btn btn-ghost" disabled={busy} onClick={()=>setRejecting(true)}>Not useful</button>}</div>
  </section>;
}
