"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BrainCircuit, LoaderCircle } from "lucide-react";
import { useToast } from "@/components/toast-provider";

export function RefreshAgentAction(){const router=useRouter();const {notify}=useToast();const [busy,setBusy]=useState(false);async function refresh(){setBusy(true);const response=await fetch("/api/agent/today",{method:"POST"}).catch(()=>null);setBusy(false);if(!response?.ok){const body=response?await response.json().catch(()=>({})):{};notify({kind:"error",title:"Career agent is unavailable",message:body.error??"Existing work is unchanged."});return;}notify({kind:"success",title:"Today is prioritized"});router.refresh();}return <button className="btn btn-primary" disabled={busy} onClick={refresh}>{busy?<LoaderCircle className="spin"/>:<BrainCircuit/>}{busy?"Prioritizing…":"Prioritize my next action"}</button>}
