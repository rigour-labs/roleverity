"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export function TodayActions({ href }: { href: string }) {
  const [snoozed, setSnoozed] = useState(false);
  function snooze() {
    const evening = new Date();
    evening.setHours(18, 0, 0, 0);
    if (evening.getTime() < Date.now()) evening.setDate(evening.getDate() + 1);
    localStorage.setItem("career_agent_snoozed_until", evening.toISOString());
    setSnoozed(true);
  }
  if (snoozed) return <div className="hero-actions"><span className="pill" role="status"><CheckCircle2 size={13}/>Snoozed until 6:00 PM</span><button className="btn btn-secondary" onClick={() => setSnoozed(false)}>Undo</button></div>;
  return <div className="hero-actions"><Link href={href} className="btn btn-primary">Start preparation <ArrowRight size={15}/></Link><button className="btn btn-secondary" onClick={snooze}>Snooze until evening</button></div>;
}
