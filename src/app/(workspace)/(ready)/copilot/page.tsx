import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { CopilotWorkspace } from "@/components/copilot-workspace";
import { getCareerWorkspace, listJobMatches } from "@/lib/repository";

export const dynamic = "force-dynamic";
export default async function CopilotPage(){
  const [jobs,career]=await Promise.all([listJobMatches(),getCareerWorkspace()]);
  const active=jobs[0]; const evidence=career.evidence.filter(item=>item.verified).map(item=>item.title);
  return <div className="page"><div className="page-header"><div><div className="eyebrow">Evidence-grounded preparation</div><h1>Prepare without pretending.</h1><p className="lede">Every answer is constrained by confirmed career evidence and the active opportunity.</p></div></div>{active&&evidence.length?<CopilotWorkspace company={active.company} title={active.title} evidence={evidence}/>:<section className="card empty-state job-empty"><MessagesSquare size={26}/><strong>Interview preparation needs real context</strong><span>Add an opportunity and confirm your career profile. This prevents generic or fabricated preparation.</span><div className="hero-actions" style={{justifyContent:"center",marginTop:18}}><Link href="/settings/profile" className="btn btn-primary">Review career profile</Link><Link href="/opportunities?add=1" className="btn btn-secondary">Analyze a job URL</Link></div></section>}</div>;
}
