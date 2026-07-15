"use client";
import { useMemo, useState } from "react";
import { Bookmark, Check, Search, SlidersHorizontal, ThumbsDown, ThumbsUp } from "lucide-react";
import type { JobMatch } from "@/lib/types";
import { ContactPath } from "@/components/contact-path";
import { OpportunityTrustPanel } from "@/components/opportunity-trust-panel";

export function JobExplorer({ jobs }: { jobs: JobMatch[] }) {
  const [query, setQuery] = useState("");
  const [workplace, setWorkplace] = useState("All");
  const [showMore, setShowMore] = useState(false);
  const [minimumScore, setMinimumScore] = useState(0);
  const [recommendation, setRecommendation] = useState("All");
  const [saved, setSaved] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [feedback,setFeedback]=useState<Record<string,"relevant"|"not_relevant">>({});
  const filtered = useMemo(() => jobs.filter((job) =>
    `${job.title} ${job.company} ${job.location}`.toLowerCase().includes(query.toLowerCase()) &&
    (workplace === "All" || job.workplace === workplace) &&
    job.score >= minimumScore &&
    (recommendation === "All" || job.recommendation === recommendation)), [jobs, query, workplace, minimumScore, recommendation]);

  async function toggleSaved(id: string) {
    if (saved.includes(id)) {
      setSaved((current) => current.filter((item) => item !== id));
      return;
    }
    setSaved((current) => [...current, id]);
    setError("");
    const response = await fetch(`/api/jobs/${id}/save`, { method: "POST" }).catch(() => null);
    if (!response?.ok) {
      setSaved((current) => current.filter((item) => item !== id));
      const body = response ? await response.json().catch(() => ({})) : {};
      setError(body.error ?? "This job could not be saved. Nothing else changed.");
    }
  }

  async function sendFeedback(id:string,signal:"relevant"|"not_relevant"){const previous=feedback;setFeedback(current=>({...current,[id]:signal}));setError("");const response=await fetch(`/api/jobs/${id}/feedback`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({signal})}).catch(()=>null);if(!response?.ok){setFeedback(previous);setError("Opportunity feedback was not saved.");}}

  if (!jobs.length) return <div className="card empty-state job-empty"><Search size={26}/><strong>Your opportunity portfolio is being prepared</strong><span>The agent discovers and verifies official listings before recommending them. You can still analyze a job URL when you need an immediate second opinion.</span></div>;
  return <>
    <div className="job-toolbar">
      <div className="search-wrap"><Search aria-hidden="true"/><input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles, companies, locations, or skills" aria-label="Search jobs"/></div>
      <select className="select" value={workplace} onChange={(event) => setWorkplace(event.target.value)} aria-label="Workplace type"><option>All</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select>
      <button className="btn btn-secondary" onClick={() => setShowMore((value) => !value)} aria-expanded={showMore}><SlidersHorizontal size={15}/>{showMore ? "Hide filters" : "More filters"}</button>
    </div>
    {showMore && <div className="card advanced-filters"><label>Minimum match<strong>{minimumScore}%</strong><input type="range" min="0" max="95" step="5" value={minimumScore} onChange={(event) => setMinimumScore(Number(event.target.value))}/></label><label>Recommendation<select className="select" value={recommendation} onChange={(event) => setRecommendation(event.target.value)}><option>All</option><option>Apply</option><option>Investigate</option><option>Stretch</option></select></label><button className="btn btn-ghost btn-sm" onClick={() => { setMinimumScore(0); setRecommendation("All"); setWorkplace("All"); setQuery(""); }}>Clear all</button></div>}
    {error && <div className="capacity-notice" role="alert">{error}</div>}
    <div className="job-list" aria-live="polite">
      {filtered.map((job) => <article className="card job-card" key={job.id}>
        <div className="company-mark">{job.companyInitials}</div>
        <div><div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}><span className="job-title">{job.title}</span><span className={`pill ${job.recommendation === "Apply" ? "pill-green" : "pill-amber"}`}>{job.recommendation}</span></div><div className="job-company">{job.company} · {job.location} · {job.compensation}</div><div className="job-tags"><span className={`pill trust-pill trust-${job.trust.status}`}>{job.trust.status==="confirmed_active"?"Confirmed active":job.trust.status==="likely_active"?"Likely active":job.trust.status==="closed"?"Closed":"Needs investigation"}</span><span className="pill">{job.workplace}</span><span className="pill">{job.effort} effort</span><span className="pill">{job.publishedLabel}</span><button className="btn btn-ghost btn-sm" onClick={() => toggleSaved(job.id)}>{saved.includes(job.id) ? <Check size={13}/> : <Bookmark size={13}/>} {saved.includes(job.id) ? "Saved" : "Save"}</button></div><OpportunityTrustPanel job={job}/><details className="match-explanation"><summary>Why this role fits you</summary><ul>{job.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul><div className="feedback-actions"><span>Was this opportunity relevant?</span><button className={`btn btn-ghost btn-sm ${feedback[job.id]==="relevant"?"selected":""}`} onClick={()=>sendFeedback(job.id,"relevant")}><ThumbsUp/>Yes</button><button className={`btn btn-ghost btn-sm ${feedback[job.id]==="not_relevant"?"selected":""}`} onClick={()=>sendFeedback(job.id,"not_relevant")}><ThumbsDown/>No</button></div></details><ContactPath jobId={job.id} company={job.company} title={job.title} initial={job.contactPath}/></div>
        <div className="match-ring" style={{ "--score":`${job.score}%` } as React.CSSProperties} aria-label={`${job.score} percent match`}><span>{job.score}%</span></div>
      </article>)}
      {!filtered.length && <div className="card empty-state"><Search size={24}/><strong>No jobs match these filters</strong><span>Clear a filter or import a job URL to analyze it directly.</span></div>}
    </div>
  </>;
}
