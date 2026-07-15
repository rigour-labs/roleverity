import { NextResponse } from "next/server";
import { z } from "zod";
import { importManualJob } from "@/lib/repository";

const inputSchema = z.object({
  url:z.string().url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol), "Use an HTTP or HTTPS URL."),
  company:z.string().trim().min(2).max(120),
  title:z.string().trim().min(2).max(180),
  location:z.string().trim().min(2).max(160),
  description:z.string().trim().min(80).max(50_000),
});

export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await request.json());
    const job = await importManualJob(input);
    return NextResponse.json({ job }, { status:201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error:"Add the URL, role details, and at least 80 characters of the job description.", issues:error.issues }, { status:400 });
    return NextResponse.json({ error:error instanceof Error ? error.message : "The job could not be imported." }, { status:400 });
  }
}
