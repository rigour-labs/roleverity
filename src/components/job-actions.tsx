"use client";
import { useState } from "react";
import { Link2, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";

export function JobActions({initialOpen=false}:{initialOpen?:boolean}) {
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setBusy(true); setMessage("");
    const response = await fetch("/api/matches/refresh", { method:"POST" }).catch(() => null);
    const body = response ? await response.json().catch(() => ({})) : {};
    setBusy(false);
    if (!response?.ok) setMessage(body.error ?? "Matches could not be refreshed.");
    else { setMessage(`${body.count} active jobs rescored from verified evidence.`); router.refresh(); }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const input = Object.fromEntries(data.entries());
    const response = await fetch("/api/jobs/import", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify(input) }).catch(() => null);
    const body = response ? await response.json().catch(() => ({})) : {};
    setBusy(false);
    if (!response?.ok) setMessage(body.error ?? "The job could not be imported.");
    else { setOpen(false); setMessage("Job imported and scored. Original page content was not stored beyond the pasted description."); router.refresh(); }
  }
  return <div className="job-actions"><div style={{ display:"flex", gap:9 }}><button className="btn btn-secondary" onClick={() => { setOpen(true); setMessage(""); }}><Link2 size={15}/>Analyze a job URL</button><button className="btn btn-primary" onClick={refresh} disabled={busy}><RefreshCw size={15}/>{busy ? "Working…" : "Refresh matches"}</button></div>{message && <div className="capacity-notice" role="status">{message}</div>}{open && <div className="modal-backdrop" role="presentation"><section className="card modal-panel" role="dialog" aria-modal="true" aria-labelledby="import-title"><div className="section-head"><div><div className="eyebrow">Analyze one opportunity</div><h2 id="import-title">Add a real job</h2></div><button className="topbar-button" onClick={() => setOpen(false)} aria-label="Close"><X size={17}/></button></div><p className="card-subtitle">Copy the public job URL and description. The product detects a hiring email only when that exact address appears in the supplied text. It never guesses one.</p><form className="form-stack" onSubmit={submit}><label>Public job URL<input name="url" type="url" required placeholder="https://company.example/jobs/123"/></label><div className="form-grid"><label>Company<input name="company" required/></label><label>Role title<input name="title" required/></label></div><label>Location<input name="location" required placeholder="Remote, London, Bengaluru…"/></label><label>Public job description<textarea name="description" required minLength={80} rows={8} placeholder="Paste the complete public description, including any published recruiting contact…"/></label><div className="hero-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Adding…" : "Add and analyze"}</button><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button></div></form></section></div>}</div>;
}
