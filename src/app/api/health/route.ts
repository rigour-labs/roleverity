import { NextResponse } from "next/server";
import { getRuntimeConfig } from "@/lib/config";

export function GET() {
  const config = getRuntimeConfig();
  return NextResponse.json({
    status: "ok",
    deployment: config.DEPLOYMENT_TARGET,
    aiProvider: config.AI_PROVIDER,
    documentStore: config.DOCUMENT_STORE,
    billableAIEnabled: config.MONTHLY_AI_BUDGET_CENTS > 0,
    timestamp: new Date().toISOString(),
  });
}
