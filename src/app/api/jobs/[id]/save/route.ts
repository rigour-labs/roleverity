import { NextResponse } from "next/server";
import { saveJob } from "@/lib/repository";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const application = await saveJob(id);
    return NextResponse.json({ application, alreadySaved: !application });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save this job." }, { status: 400 });
  }
}
