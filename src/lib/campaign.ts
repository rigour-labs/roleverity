import type { Application, JobMatch } from "./types";
export interface NextAction { title:string; reason:string; effortMinutes:number; impact:"High"|"Medium"; href:string; }
export function chooseNextAction(jobs:JobMatch[],applications:Application[]):NextAction {
  const interview=applications.find((item)=>item.stage==="interviewing");
  if(interview)return{title:`Prepare evidence for your ${interview.company} interview`,reason:"Interview preparation is the highest-leverage action in your current funnel.",effortMinutes:35,impact:"High",href:"/copilot"};
  const best=jobs.toSorted((a,b)=>b.score-a.score)[0];
  return{title:`Review ${best.title} at ${best.company}`,reason:`${best.score}% fit and all confirmed hard constraints are satisfied.`,effortMinutes:8,impact:"High",href:"/jobs"};
}
