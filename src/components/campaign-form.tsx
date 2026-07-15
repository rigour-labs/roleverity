"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Target } from "lucide-react";
import type { Campaign } from "@/lib/types";
import { useToast } from "@/components/toast-provider";

function list(value:string){return value.split(",").map(item=>item.trim()).filter(Boolean);}

export function CampaignForm({campaign}:{campaign:Campaign|null}){
  const router=useRouter(); const {notify}=useToast(); const [saving,setSaving]=useState(false); const [error,setError]=useState("");
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");const data=new FormData(event.currentTarget);
    const response=await fetch("/api/campaign",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({
      name:String(data.get("name")),targetRoles:list(String(data.get("targetRoles"))),seniority:list(String(data.get("seniority"))),locations:list(String(data.get("locations"))),
      remotePreference:String(data.get("remotePreference")),workAuthorization:String(data.get("workAuthorization"))||undefined,preferredIndustries:list(String(data.get("preferredIndustries"))),
      excludedIndustries:list(String(data.get("excludedIndustries"))),searchIntensity:String(data.get("searchIntensity")),weeklyMinutes:Number(data.get("weeklyMinutes")),aggregateLearningOptIn:data.get("aggregateLearningOptIn")==="on",
    })}).catch(()=>null);setSaving(false);
    if(!response?.ok){const body=response?await response.json().catch(()=>({})):{};setError(body.error??"Campaign settings could not be saved.");return;}
    notify({kind:"success",title:"Campaign activated",message:"Recommendations will now use these hard constraints."});router.refresh();
  }
  return <form className="card card-pad campaign-form" onSubmit={submit}><div className="section-head"><div><div className="card-title">Active search campaign</div><div className="card-subtitle">These constraints are checked before any AI recommendation.</div></div><Target aria-hidden="true"/></div>
    <div className="form-grid"><label className="field"><span>Campaign name</span><input name="name" defaultValue={campaign?.name??"My next role"} required minLength={2}/></label><label className="field"><span>Target roles <em>comma separated</em></span><input name="targetRoles" defaultValue={campaign?.targetRoles.join(", ")??""} required placeholder="Staff Engineer, Engineering Manager"/></label><label className="field"><span>Seniority</span><input name="seniority" defaultValue={campaign?.seniority.join(", ")??""} placeholder="Staff, Principal, Director"/></label><label className="field"><span>Allowed locations</span><input name="locations" defaultValue={campaign?.locations.join(", ")??""} placeholder="Bengaluru, London"/></label><label className="field"><span>Work arrangement</span><select name="remotePreference" defaultValue={campaign?.remotePreference??"flexible"}><option value="flexible">Flexible</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="on_site">On-site</option></select></label><label className="field"><span>Work authorization</span><input name="workAuthorization" defaultValue={campaign?.workAuthorization??""} placeholder="India citizen; UK sponsorship required"/></label><label className="field"><span>Preferred industries</span><input name="preferredIndustries" defaultValue={campaign?.preferredIndustries.join(", ")??""}/></label><label className="field"><span>Excluded industries</span><input name="excludedIndustries" defaultValue={campaign?.excludedIndustries.join(", ")??""}/></label><label className="field"><span>Search intensity</span><select name="searchIntensity" defaultValue={campaign?.searchIntensity??"focused"}><option value="light">Light</option><option value="focused">Focused</option><option value="intensive">Intensive</option></select></label><label className="field"><span>Weekly time budget</span><input type="number" name="weeklyMinutes" min="30" max="2400" step="30" defaultValue={campaign?.weeklyMinutes??180}/></label></div>
    <label className="check-field"><input type="checkbox" name="aggregateLearningOptIn" defaultChecked={campaign?.aggregateLearningOptIn}/><span><strong>Help improve aggregate recommendations</strong><small>Opt in to de-identified cohort signals. Resume text and direct identifiers are excluded.</small></span></label>
    {error&&<div className="inline-alert" role="alert">{error}</div>}<div className="form-actions"><button className="btn btn-primary" disabled={saving}>{saving?<LoaderCircle className="spin"/>:null}{campaign?"Update campaign":"Activate campaign"}</button></div>
  </form>;
}
