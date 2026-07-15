import { ApplicationBoard } from "@/components/application-board";
import { listApplications } from "@/lib/repository";
export const dynamic="force-dynamic";
export default async function PipelinePage(){const applications=await listApplications();return <div className="page"><div className="page-header"><div><div className="eyebrow">Interview conversion pipeline</div><h1>Move outcomes, not counters.</h1><p className="lede">Track each next action from saved opportunity through interview, offer, and closure.</p></div></div><ApplicationBoard initial={applications}/></div>}
