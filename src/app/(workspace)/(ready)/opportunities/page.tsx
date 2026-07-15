import { JobExplorer } from "@/components/job-explorer";
import { JobActions } from "@/components/job-actions";
import { listJobMatches } from "@/lib/repository";
export const dynamic="force-dynamic";
export default async function OpportunitiesPage({searchParams}:{searchParams:Promise<{add?:string}>}){const [jobs,params]=await Promise.all([listJobMatches(),searchParams]);return <div className="page"><div className="page-header"><div><div className="eyebrow">Opportunity intelligence</div><h1>Fewer jobs. Better reasons.</h1><p className="lede">Hard constraints run before ranking. Every recommendation shows decisive career evidence, uncertainty, effort, and legitimate contact paths.</p></div><JobActions initialOpen={params.add==="1"}/></div><JobExplorer jobs={jobs}/></div>}
