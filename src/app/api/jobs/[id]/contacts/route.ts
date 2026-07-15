import { NextResponse } from "next/server";
import { z } from "zod";
import { addRecruiterContact } from "@/lib/repository";

const contactSchema = z.object({
  name:z.string().trim().min(2).max(120),
  role:z.string().trim().min(2).max(160),
  email:z.union([z.string().trim().email(), z.literal("")]).optional(),
  profileUrl:z.union([z.string().url(), z.literal("")]).optional(),
  sourceUrl:z.string().url().refine((value) => ["http:","https:"].includes(new URL(value).protocol)),
  sourceLabel:z.string().trim().min(3).max(120),
}).refine((value) => value.email || value.profileUrl, { message:"Add a public email or public profile URL." });

export async function POST(request:Request, context:{params:Promise<{id:string}>}) {
  try {
    const {id}=await context.params;
    const input=contactSchema.parse(await request.json());
    return NextResponse.json({contact:await addRecruiterContact(id,input)},{status:201});
  } catch(error) {
    if(error instanceof z.ZodError) return NextResponse.json({error:"Add a public email or profile URL and the page where you found it.",issues:error.issues},{status:400});
    return NextResponse.json({error:error instanceof Error?error.message:"The contact could not be saved."},{status:400});
  }
}
