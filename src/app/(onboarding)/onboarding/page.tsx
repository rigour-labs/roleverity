import { redirect } from "next/navigation";
import { BadgeCheck, ShieldCheck, Sparkles } from "lucide-react";
import { ResumeImporter } from "@/components/resume-importer";
import { SearchDirectionSetup } from "@/components/search-direction-setup";
import { getOnboardingState } from "@/lib/repository";

export const dynamic="force-dynamic";

export default async function OnboardingPage() {
  const state=await getOnboardingState();
  if(state.complete)redirect("/");
  return <div className="onboarding-page"><section className="onboarding-intro"><div className="eyebrow"><Sparkles/>Private career setup</div><h1>Upload your resume. Your agent handles the setup.</h1><p>It builds a career profile, infers your search direction, and starts the useful work automatically. You only answer when something important cannot be inferred safely.</p><div className="onboarding-trust"><span><ShieldCheck/>Your original file stays in this browser</span><span><BadgeCheck/>Nothing is used externally without your approval</span></div></section><section className="onboarding-work"><div className="onboarding-step-label"><span>{state.needsTargetRole?"2":"1"}</span><div><strong>{state.needsTargetRole?"One answer needed":"Start with your resume"}</strong><small>{state.needsTargetRole?"Your experience is ready. Set the outcome you want next.":"PDF or DOCX · parsed on this device"}</small></div></div>{state.needsTargetRole?<SearchDirectionSetup focused completionHref="/"/>:<ResumeImporter completionHref="/"/>}</section></div>;
}
