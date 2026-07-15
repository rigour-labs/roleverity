import { NextResponse } from "next/server";
import { z } from "zod";
import { createAIProvider } from "@/lib/providers/ai";
import { CapacityError } from "@/lib/providers/errors";
import { currentAccount } from "@/lib/repository";

export const runtime = "nodejs";

const requestSchema = z.object({
  task: z.enum(["resume_extraction", "career_evidence", "job_normalization", "match_explanation", "application_material", "interview_preparation", "campaign_planning"]),
  prompt: z.string().trim().min(12).max(30_000),
});

export async function POST(request: Request) {
  try {
    const account = await currentAccount();
    if (!account) return NextResponse.json({ error:"Authentication required." }, { status:401 });
    const requiredFeature = process.env.CLERK_AI_FEATURE_SLUG?.trim();
    if (requiredFeature && !account.identity.features.includes(requiredFeature)) {
      return NextResponse.json({
        error:"Your current Clerk plan does not include this AI feature.",
        reason:"feature_not_entitled",
        feature:requiredFeature,
      }, { status:403 });
    }
    const input = requestSchema.parse(await request.json());
    const provider = createAIProvider();
    const result = await provider.generate({
      ...input,
      system: "You are a precise job-search coach. Ground every claim in the supplied career evidence. Never invent qualifications, outcomes, or employers.",
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CapacityError) {
      return NextResponse.json(
        { error: error.message, reason: error.reason, retryAfterSeconds: error.retryAfterSeconds },
        { status: 503 },
      );
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "The request is incomplete or too large.", issues: error.issues }, { status: 400 });
    }
    console.error("ai.generate.failed", error);
    return NextResponse.json({ error: "Generation failed. Your existing work is unchanged." }, { status: 500 });
  }
}
