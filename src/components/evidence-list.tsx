"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, CircleX, FileQuestion } from "lucide-react";
import { useToast } from "@/components/toast-provider";

type Evidence={id:string;title:string;detail:string;sourceLabel:string;sourceLocation:string|null;confidence:number;verificationStatus:"pending"|"verified"|"rejected"};
export function EvidenceList({items}:{items:Evidence[]}){
  const router=useRouter();const {notify}=useToast();const [busy,setBusy]=useState<string|null>(null);const visible=items.filter(item=>item.verificationStatus!=="rejected");
  async function review(id:string,status:"verified"|"rejected"){
    setBusy(id);const response=await fetch(`/api/evidence/${id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status})}).catch(()=>null);setBusy(null);
    if(!response?.ok){notify({kind:"error",title:"Review was not saved"});return;}notify({kind:"success",title:status==="verified"?"Evidence verified":"Evidence rejected"});router.refresh();
  }
  if(!visible.length)return <div className="empty-state"><FileQuestion/><strong>No career evidence yet</strong><span>Import a resume or add evidence. Nothing becomes reusable until you verify it.</span></div>;
  return <div className="evidence-list">{visible.map(item=><article className="evidence" key={item.id}><span className="list-icon">{item.verificationStatus==="verified"?<BadgeCheck/>:<FileQuestion/>}</span><span className="evidence-copy"><h3>{item.title}</h3><p>{item.detail}</p><small>Source: {item.sourceLabel}{item.sourceLocation?` · ${item.sourceLocation}`:""} · extraction confidence {item.confidence}%</small></span><span className="evidence-controls"><span className={`pill ${item.verificationStatus==="verified"?"pill-green":"pill-amber"}`}>{item.verificationStatus}</span>{item.verificationStatus==="pending"&&<><button className="btn btn-primary btn-sm" disabled={busy===item.id} onClick={()=>review(item.id,"verified")}>Verify</button><button className="btn btn-ghost btn-sm" disabled={busy===item.id} onClick={()=>review(item.id,"rejected")}><CircleX/>Reject</button></>}</span></article>)}</div>;
}
