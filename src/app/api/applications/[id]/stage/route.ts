import { NextResponse } from "next/server";
import { z } from "zod";
import { changeApplicationStage } from "@/lib/repository";

const bodySchema = z.object({ stage: z.enum(["saved", "preparing", "applied", "interviewing", "offer", "closed"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { stage } = bodySchema.parse(await request.json());
    const application = await changeApplicationStage(id, stage);
    if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
    return NextResponse.json({ application });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid application stage." }, { status: 400 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update the application." }, { status: 400 });
  }
}
