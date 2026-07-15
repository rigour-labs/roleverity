import { NextResponse } from "next/server";
import { z } from "zod";
import { setPlatformSetting } from "@/lib/repository";

const inputSchema = z.object({
  key: z.enum(["beta_invitations", "nonessential_ai", "broad_ingestion", "external_email"]),
  enabled: z.boolean(),
});

export async function PATCH(request: Request) {
  try {
    const input = inputSchema.parse(await request.json());
    await setPlatformSetting(input.key, input.enabled);
    return NextResponse.json({ saved: true });
  } catch (error) {
    const status = error instanceof z.ZodError ? 400 : 403;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to change this control." }, { status });
  }
}
