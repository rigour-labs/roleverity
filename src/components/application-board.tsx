"use client";
import { useState } from "react";
import { ArrowRight, CalendarClock } from "lucide-react";
import type { Application, ApplicationStage } from "@/lib/types";
import Link from "next/link";

const columns: { stage: ApplicationStage; label: string }[] = [
  { stage:"saved", label:"Saved" }, { stage:"preparing", label:"Preparing" },
  { stage:"applied", label:"Applied" }, { stage:"interviewing", label:"Interviewing" },
  { stage:"offer", label:"Offer" }, { stage:"closed", label:"Closed" },
];
const next: Partial<Record<ApplicationStage, ApplicationStage>> = { saved:"preparing", preparing:"applied", applied:"interviewing", interviewing:"offer" };

export function ApplicationBoard({ initial }: { initial: Application[] }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState("");
  async function move(item: Application) {
    const stage = next[item.stage];
    if (!stage) return;
    const previous = items;
    setItems((current) => current.map((candidate) => candidate.id === item.id ? { ...candidate, stage } : candidate));
    setError("");
    const response = await fetch(`/api/applications/${item.id}/stage`, {
      method:"PATCH", headers:{ "content-type":"application/json" }, body:JSON.stringify({ stage }),
    }).catch(() => null);
    if (!response?.ok) {
      setItems(previous);
      const body = response ? await response.json().catch(() => ({})) : {};
      setError(body.error ?? "The stage change was not saved. Your board was restored.");
    }
  }
  if (!initial.length) return <div className="card empty-state job-empty"><CalendarClock size={26}/><strong>No applications yet</strong><span>Save a real job from Opportunities. It will appear here with its next action and application stage.</span></div>;
  return <>
    {error && <div className="capacity-notice" role="alert">{error}</div>}
    <div className="pipeline">{columns.map((column) => {
      const cards = items.filter((item) => item.stage === column.stage);
      return <section className="pipeline-column" key={column.stage}><div className="pipeline-head"><span>{column.label}</span><span className="pipeline-count">{cards.length}</span></div>{cards.map((item) => <article className="application-card" key={item.id}><Link href={`/pipeline/${item.id}`}><h3>{item.title}</h3><p>{item.company}</p></Link><div className="application-bottom"><span><CalendarClock size={11} style={{ display:"inline", verticalAlign:-2, marginRight:4 }}/>{item.dueLabel}</span><span className="pill pill-green">{item.matchScore}%</span></div><div className="application-card-actions"><Link className="btn btn-ghost btn-sm" href={`/pipeline/${item.id}`}>Prepare</Link>{next[item.stage] && <button className="btn btn-ghost btn-sm" onClick={() => move(item)}>Move forward <ArrowRight size={12}/></button>}</div></article>)}{!cards.length && <div className="empty-state" style={{ padding:"30px 8px", fontSize:11 }}>Nothing here yet.</div>}</section>;
    })}</div>
  </>;
}
