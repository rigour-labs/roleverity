"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useToast } from "@/components/toast-provider";

export function AdminDiscoveryHealth({enabledSources,deadLetters}:{enabledSources:number;deadLetters:number}) {
  const {notify}=useToast();const [busy,setBusy]=useState(false);
  async function retry(){setBusy(true);const response=await fetch("/api/admin/discovery/retry",{method:"POST"}).catch(()=>null);const body=response?await response.json().catch(()=>({})):{};setBusy(false);if(!response?.ok){notify({kind:"error",title:"Discovery retry failed",message:body.error});return;}notify({kind:"success",title:"Discovery retry queued",message:`${body.retried} failed job${body.retried===1?"":"s"} reset.`});}
  return <section className={`card card-pad admin-health ${enabledSources===0?"is-critical":""}`}><div><div className="eyebrow">Discovery health</div><div className="card-title">{enabledSources===0?"Unavailable: zero enabled sources":"Discovery inputs available"}</div><div className="card-subtitle">{enabledSources===0?"Normal users receive a job-URL fallback. Configure an approved source below before retrying.":`${enabledSources} enabled source${enabledSources===1?"":"s"}; ${deadLetters} failed job${deadLetters===1?"":"s"} awaiting review.`}</div></div><button className="btn btn-secondary" disabled={busy||enabledSources===0||deadLetters===0} onClick={retry}><RefreshCw/>{busy?"Retrying…":"Retry failed jobs"}</button></section>;
}
