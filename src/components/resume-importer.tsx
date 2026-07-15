"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, BrainCircuit, FileText, LoaderCircle, Search, UploadCloud } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { parseResumeEvidence, type ResumeEvidenceCandidate } from "@/lib/resume-parser";

type Candidate=ResumeEvidenceCandidate;

async function extractFile(file:File):Promise<string>{
  if(file.name.toLowerCase().endsWith(".docx")){const mammoth=await import("mammoth");return (await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;}
  if(file.name.toLowerCase().endsWith(".pdf")){
    const pdfjs=await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    const document=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    const pages:string[]=[];
    for(let index=1;index<=document.numPages;index++){
      const page=await document.getPage(index);
      const content=await page.getTextContent();
      const rows:Array<{y:number;items:Array<{x:number;text:string}>}>=[];
      for(const item of content.items){
        if(!("str" in item)||!item.str.trim())continue;
        const x=item.transform[4];const y=item.transform[5];let row=rows.find(candidate=>Math.abs(candidate.y-y)<2);
        if(!row){row={y,items:[]};rows.push(row);}
        row.items.push({x,text:item.str.trim()});
      }
      const pageText=rows.sort((left,right)=>right.y-left.y).map(row=>row.items.sort((left,right)=>left.x-right.x).map(item=>item.text).join(" ")).join("\n");
      pages.push(`[Page ${index}]\n${pageText}`);
    }
    return pages.join("\n");
  }
  throw new Error("Use a PDF or DOCX file.");
}

export function ResumeImporter({completionHref}:{completionHref?:string}={}){
  const router=useRouter();const {notify}=useToast();const [status,setStatus]=useState<"idle"|"reading"|"structuring"|"starting"|"complete"|"error">("idle");const [message,setMessage]=useState("Upload once. Your agent builds the profile, starts the search, and asks only when something important is unclear.");
  async function onFile(file?:File){if(!file)return;setStatus("reading");setMessage("Reading your resume on this device…");try{const text=await extractFile(file);const parsed=parseResumeEvidence(text);if(!parsed.length)throw new Error("No reliable career history could be located. Try a text-based PDF or DOCX file.");setStatus("structuring");setMessage("Building your career profile and linking achievements to roles…");const response=await fetch("/api/evidence/extract",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text,sourceLabel:file.name}),signal:AbortSignal.timeout(15_000)}).catch(()=>null);const body=response?.ok?await response.json() as {candidates?:Candidate[]}:null;const candidates=body?.candidates?.length?body.candidates:parsed;setStatus("starting");setMessage("Inferring your search direction and starting the next useful work…");const bootstrap=await fetch("/api/career/bootstrap",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({items:candidates.map(candidate=>({...candidate,sourceLabel:file.name})),verify:false})});if(!bootstrap.ok){const error=await bootstrap.json().catch(()=>({}));throw new Error(error.error??"The career agent could not start.");}const result=await bootstrap.json() as {discoveryQueued:boolean;needsTargetRole:boolean;evidenceCount:number;onboardingCompleted:boolean};setStatus("complete");setMessage(result.needsTargetRole?"Your profile is ready. One answer is needed to finish setup.":result.discoveryQueued?"Your career profile is ready and your agent is preparing opportunities.":"Your career profile and search direction are ready.");notify({kind:"success",title:"Career profile created",message:`${result.evidenceCount} career facts organized in one place.`});if(result.onboardingCompleted&&completionHref){router.replace(completionHref);return;}router.refresh();}catch(error){setStatus("error");setMessage(error instanceof Error?error.message:"Unable to read this file.");}}
  const working=status==="reading"||status==="structuring"||status==="starting";
  return <section className="card resume-workbench"><label className="resume-drop"><input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={event=>onFile(event.target.files?.[0])}/><span className="list-icon resume-icon">{working?<LoaderCircle className="spin"/>:status==="complete"?<BadgeCheck/>:status==="error"?<FileText/>:<UploadCloud/>}</span><span><strong>{status==="complete"?"Career agent is running":working?"Setting up your career agent":"Start with your resume"}</strong><small>{message}</small></span><span className="btn btn-secondary btn-sm">{status==="complete"?"Replace resume":"Choose resume"}</span></label>
    {status==="error"&&<div className="inline-alert" role="alert">{message}</div>}
    {working&&<div className="agent-setup-progress" aria-live="polite"><span className={status==="reading"?"is-active":"is-done"}><FileText/><strong>Understand resume</strong></span><span className={status==="structuring"?"is-active":status==="starting"?"is-done":""}><BrainCircuit/><strong>Build career profile</strong></span><span className={status==="starting"?"is-active":""}><Search/><strong>Start opportunity search</strong></span></div>}
  </section>;
}
