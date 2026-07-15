"use client";
import { useState } from "react";
import { AtSign, ChevronDown, ExternalLink, Mail, ShieldCheck, UserRoundPlus, X } from "lucide-react";
import type { RecruiterContact } from "@/lib/types";

export function ContactPath({jobId,company,title,initial}:{jobId:string;company:string;title:string;initial?:RecruiterContact}) {
  const [contact,setContact]=useState(initial);
  const [expanded,setExpanded]=useState(false);
  const [adding,setAdding]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");const input=Object.fromEntries(new FormData(event.currentTarget).entries());const response=await fetch(`/api/jobs/${jobId}/contacts`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)}).catch(()=>null);const body=response?await response.json().catch(()=>({})):{};setBusy(false);if(!response?.ok){setError(body.error??"The contact could not be saved.");return;}setContact(body.contact);setAdding(false);setExpanded(true);}
  return <div className="contact-path">
    <button className="contact-summary" onClick={()=>setExpanded(value=>!value)} aria-expanded={expanded}>
      <span className="contact-icon">{contact?.email?<Mail size={15}/>:<AtSign size={15}/>}</span>
      <span><strong>{contact?contact.email??contact.name:"No verified recruiter contact yet"}</strong><small>{contact?`${contact.role} · ${contact.confidence}% source confidence`:"Add a public or personally known contact"}</small></span>
      <ChevronDown size={15} className={expanded?"rotate":""}/>
    </button>
    {expanded&&<div className="contact-details">
      {contact?<><div className="contact-proof"><ShieldCheck size={15}/><span><strong>Source-backed contact</strong><small>{contact.sourceLabel}{contact.verifiedAt?` · checked ${new Intl.DateTimeFormat("en",{month:"short",day:"numeric"}).format(new Date(contact.verifiedAt))}`:""}</small></span></div><div className="contact-actions">{contact.email&&<a className="btn btn-primary btn-sm" href={`mailto:${contact.email}?subject=${encodeURIComponent(`Interest in ${title} at ${company}`)}`}>Draft email</a>}{contact.profileUrl&&<a className="btn btn-secondary btn-sm" href={contact.profileUrl} target="_blank" rel="noreferrer">Public profile <ExternalLink size={12}/></a>}<a className="btn btn-ghost btn-sm" href={contact.sourceUrl} target="_blank" rel="noreferrer">View source</a></div></>:<div className="contact-empty"><p>The most useful path may be a published recruiter, hiring manager, or recruiting inbox. The product will not guess a personal email.</p><button className="btn btn-secondary btn-sm" onClick={()=>setAdding(true)}><UserRoundPlus size={13}/>Add known contact</button></div>}
      {contact&&<button className="btn btn-ghost btn-sm" onClick={()=>setAdding(true)}><UserRoundPlus size={13}/>Update contact</button>}
    </div>}
    {adding&&<div className="modal-backdrop"><section className="card modal-panel contact-modal" role="dialog" aria-modal="true" aria-labelledby={`contact-${jobId}`}><div className="section-head"><div><div className="eyebrow">Contact intelligence</div><h2 id={`contact-${jobId}`}>Add a source-backed contact</h2></div><button className="topbar-button" onClick={()=>setAdding(false)} aria-label="Close contact form"><X size={17}/></button></div><p className="card-subtitle">Use information published on a job/careers page or a contact you personally know. A source is required.</p><form className="form-stack" onSubmit={submit}><div className="form-grid"><label>Name<input name="name" required defaultValue={contact?.name}/></label><label>Role<input name="role" required defaultValue={contact?.role} placeholder="Technical recruiter"/></label></div><div className="form-grid"><label>Public email<input name="email" type="email" defaultValue={contact?.email}/></label><label>Public profile URL<input name="profileUrl" type="url" defaultValue={contact?.profileUrl}/></label></div><label>Source page URL<input name="sourceUrl" type="url" required defaultValue={contact?.sourceUrl} placeholder="https://company.example/careers/…"/></label><label>Source label<input name="sourceLabel" required defaultValue={contact?.sourceLabel} placeholder="Published on job posting"/></label>{error&&<div className="capacity-notice" role="alert">{error}</div>}<div className="hero-actions"><button className="btn btn-primary" disabled={busy}>{busy?"Verifying…":"Save contact path"}</button><button type="button" className="btn btn-secondary" onClick={()=>setAdding(false)}>Cancel</button></div></form></section></div>}
  </div>;
}
