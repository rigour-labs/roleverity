import { Annotation, END, MemorySaver, START, StateGraph, type BaseCheckpointSaver } from "@langchain/langgraph";
import { agentDecisionSchema, type AgentDecision } from "@/lib/agents/contracts";

export interface CampaignSignal {
  id: string;
  kind: "interview" | "deadline" | "follow_up" | "application" | "contact" | "evidence_gap" | "discovery";
  title: string;
  reason: string;
  evidenceRefs: string[];
  dueAt?: string;
  score?: number;
  href: string;
  effortMinutes: number;
  uncertainties?: string[];
}

const CampaignState = Annotation.Root({
  objective: Annotation<string>,
  signals: Annotation<CampaignSignal[]>,
  decision: Annotation<AgentDecision | null>,
});

const priority: Record<CampaignSignal["kind"], number> = {
  interview: 700,
  deadline: 650,
  follow_up: 600,
  application: 500,
  contact: 400,
  evidence_gap: 300,
  discovery: 200,
};

function signalValue(signal: CampaignSignal, now: Date) {
  const deadlineBoost = signal.dueAt
    ? Math.max(0, 96 - Math.floor((new Date(signal.dueAt).getTime() - now.getTime()) / 3_600_000))
    : 0;
  return priority[signal.kind] + deadlineBoost + (signal.score ?? 0) - Math.min(signal.effortMinutes, 120) / 10;
}

export function decideNextAction(objective: string, signals: CampaignSignal[], now = new Date()): AgentDecision {
  const ordered = [...signals].sort((left, right) => signalValue(right, now) - signalValue(left, now));
  const first = ordered[0];
  if (!first) return agentDecisionSchema.parse({
    objective,
    evidenceRefs: [],
    proposedActions: [],
    confidence: 1,
    expectedImpact: "medium",
    uncertainties: ["No verified career evidence, active jobs, or pipeline events are available."],
    stopReason: "The user must add career evidence and define a campaign before prioritization can begin.",
  });
  const expectedImpact = first.kind === "interview" || first.kind === "deadline" ? "high" : first.kind === "discovery" ? "low" : "medium";
  return agentDecisionSchema.parse({
    objective,
    evidenceRefs: first.evidenceRefs,
    proposedActions: [{
      specialist: first.kind === "interview" ? "interview_offer" : first.kind === "contact" ? "contact_intelligence" : first.kind === "evidence_gap" ? "career_evidence" : "application_strategy",
      title: first.title,
      reason: first.reason,
      evidenceRefs: first.evidenceRefs,
      confidence: first.uncertainties?.length ? 0.68 : 0.9,
      expectedImpact,
      effortMinutes: first.effortMinutes,
      uncertainties: first.uncertainties ?? [],
      risk: "reversible",
      href: first.href,
      idempotencyKey: `campaign-action:${first.kind}:${first.id}`,
    }],
    confidence: first.uncertainties?.length ? 0.68 : 0.9,
    expectedImpact,
    uncertainties: first.uncertainties ?? [],
  });
}

export function createCampaignGraph(checkpointer: BaseCheckpointSaver = new MemorySaver()) {
  return new StateGraph(CampaignState)
    .addNode("campaign_orchestrator", (state) => ({ decision:decideNextAction(state.objective,state.signals) }))
    .addEdge(START, "campaign_orchestrator")
    .addEdge("campaign_orchestrator", END)
    .compile({ checkpointer });
}
